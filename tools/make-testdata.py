#!/usr/bin/env python3
"""Generate deterministic test MP3s with a REAL encoder (libmp3lame inside an ffmpeg build; test-only tool).

Usage: python tools/make-testdata.py [ffmpeg-path]            -> testdata/generated (17 files, gitignored)
       python tools/make-testdata.py --fixtures [ffmpeg-path]  -> test/fixtures (tiny files committed for the unit tests)
Source audio is synthesised (seeded, deterministic): harmonic notes with envelopes, a chirp, noise,
and sharp percussive transients (which make the encoder choose short/start/stop blocks).
Output: testdata/generated/*.mp3 plus testdata/generated/MANIFEST.json (provenance + sha256).
"""
import json, hashlib, os, subprocess, sys, wave
import numpy as np

FIXTURES = '--fixtures' in sys.argv
if FIXTURES: sys.argv.remove('--fixtures')
FFMPEG = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', '.tools', 'ffmpeg.exe'))
OUT = os.path.join(os.path.dirname(__file__), '..', 'test', 'fixtures') if FIXTURES else os.path.join(os.path.dirname(__file__), '..', 'testdata', 'generated')
os.makedirs(OUT, exist_ok=True)
TMP = os.path.join(OUT, '_src')
os.makedirs(TMP, exist_ok=True)

def synth(sr, seconds, channels, seed):
    rng = np.random.default_rng(seed)
    n = int(sr * seconds)
    t = np.arange(n) / sr
    sig = np.zeros((channels, n))
    notes = [220, 277.18, 329.63, 440, 554.37, 659.25, 880, 1318.5, 2093, 3520]
    for c in range(channels):
        x = np.zeros(n)
        for i, f0 in enumerate(notes):
            on = rng.uniform(0, seconds - 1)
            dur = rng.uniform(0.4, 2.0)
            env = np.clip((t - on) / 0.02, 0, 1) * np.exp(-np.clip(t - on, 0, None) / dur) * (t >= on)
            pan = 0.5 + 0.35 * np.sin(i + c * 2.1)
            for h in (1, 2, 3, 5):
                if f0 * h < sr / 2.2:
                    x += (0.18 / h) * pan * env * np.sin(2 * np.pi * f0 * h * t + rng.uniform(0, 6.28))
        # chirp
        x += 0.08 * np.sin(2 * np.pi * (200 * t + (min(sr / 2.5, 9000) - 200) * t ** 2 / (2 * seconds)))
        # filtered noise
        nz = rng.normal(0, 1, n)
        nz = np.convolve(nz, np.ones(8) / 8, 'same')
        x += 0.02 * nz * (0.5 + 0.5 * np.sin(2 * np.pi * 0.3 * t))
        # percussive transients (clicks with decaying noise) -> short blocks
        for k in range(int(seconds * 3)):
            p = int(rng.uniform(0, n - 4000))
            burst = rng.normal(0, 1, 3000) * np.exp(-np.arange(3000) / 400)
            x[p:p + 3000] += 0.6 * burst * (0.7 + 0.3 * (c == k % channels))
        sig[c] = x
    if channels == 2:  # correlated content so joint stereo (M/S) is attractive
        common = sig.mean(axis=0)
        sig = 0.7 * common + 0.3 * sig
    peak = np.abs(sig).max()
    return (sig / peak * 0.85).T  # shape (n, channels)

def write_wav(path, sr, data):
    pcm = np.clip(np.round(data * 32767), -32768, 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(data.shape[1]); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes(pcm.tobytes())

CASES = [
  # name, sr, channels, seconds, ffmpeg encoder args, description
  ('stereo_44k_cbr128_joint',  44100, 2, 12, ['-b:a','128k'], 'stereo 44.1 kHz CBR 128 (LAME default joint stereo)'),
  ('stereo_44k_cbr192_stereo', 44100, 2, 10, ['-b:a','192k','-joint_stereo','0'], 'plain (L/R) stereo 44.1 kHz CBR 192'),
  ('stereo_44k_cbr320',        44100, 2, 8,  ['-b:a','320k'], 'stereo 44.1 kHz CBR 320 (big Huffman values / linbits)'),
  ('stereo_44k_vbr_v2',        44100, 2, 12, ['-q:a','2'], 'stereo 44.1 kHz VBR (LAME V2, Xing header with TOC)'),
  ('stereo_44k_vbr_v7',        44100, 2, 10, ['-q:a','7'], 'stereo 44.1 kHz VBR (LAME V7, low bitrate)'),
  ('mono_44k_cbr96',           44100, 1, 10, ['-b:a','96k'], 'mono 44.1 kHz CBR 96'),
  ('mono_44k_cbr32',           44100, 1, 10, ['-b:a','32k'], 'mono 44.1 kHz CBR 32 (tiny frames, deep bit reservoir use)'),
  ('stereo_48k_cbr160',        48000, 2, 10, ['-b:a','160k'], 'stereo 48 kHz CBR 160'),
  ('mono_48k_vbr_v4',          48000, 1, 10, ['-q:a','4'], 'mono 48 kHz VBR (LAME V4)'),
  ('stereo_32k_cbr96',         32000, 2, 10, ['-b:a','96k'], 'stereo 32 kHz CBR 96'),
  ('stereo_22k_cbr64',         22050, 2, 10, ['-b:a','64k'], 'MPEG-2 stereo 22.05 kHz CBR 64'),
  ('mono_24k_cbr32',           24000, 1, 10, ['-b:a','32k'], 'MPEG-2 mono 24 kHz CBR 32'),
  ('stereo_16k_cbr48',         16000, 2, 10, ['-b:a','48k'], 'MPEG-2 stereo 16 kHz CBR 48'),
  ('mono_11k_cbr16',           11025, 1, 8,  ['-b:a','16k'], 'MPEG-2.5 mono 11.025 kHz CBR 16'),
  ('mono_8k_cbr16',             8000, 1, 8,  ['-b:a','16k'], 'MPEG-2.5 mono 8 kHz CBR 16'),
  ('stereo_44k_cbr128_noxing', 44100, 2, 8,  ['-b:a','128k','-write_xing','0'], 'stereo 44.1 kHz CBR 128, no Xing/Info header (no gapless tag)'),
  ('stereo_44k_cbr128_id3',    44100, 2, 8,  ['-b:a','128k','-id3v2_version','3','-write_id3v1','1','-metadata','title=Test Tone Piece','-metadata','artist=mp3-playback fixtures'], 'stereo 44.1 kHz CBR 128 with ID3v2.3 + ID3v1 tags'),
]

if FIXTURES:
    CASES = [
      ('fx_stereo_44k_cbr128_joint', 44100, 2, 3, ['-b:a','128k'], 'stereo 44.1 kHz CBR 128 joint stereo, 3 s'),
      ('fx_stereo_44k_vbr_v2',       44100, 2, 3, ['-q:a','2'], 'stereo 44.1 kHz VBR (Xing header + TOC), 3 s'),
      ('fx_mono_44k_cbr32',          44100, 1, 3, ['-b:a','32k'], 'mono 44.1 kHz CBR 32 (deep bit reservoir), 3 s'),
      ('fx_stereo_22k_cbr64',        22050, 2, 3, ['-b:a','64k'], 'MPEG-2 stereo 22.05 kHz CBR 64, 3 s'),
      ('fx_mono_24k_cbr32',          24000, 1, 2, ['-b:a','32k'], 'MPEG-2 mono 24 kHz CBR 32, 2 s (has a committed ffmpeg reference PCM)'),
      ('fx_stereo_44k_cbr128_id3',   44100, 2, 3, ['-b:a','128k','-id3v2_version','3','-write_id3v1','1','-metadata','title=Test Tone Piece','-metadata','artist=mp3-playback fixtures'], 'ID3v2.3 + ID3v1 tags, 3 s'),
      ('fx_stereo_44k_cbr128_stereo', 44100, 2, 3, ['-b:a','128k','-joint_stereo','0'], 'plain (L/R) stereo 44.1 kHz CBR 128, channel mode 0 in every audio frame, 3 s'),
    ]

manifest = []
for name, sr, ch, secs, args, desc in CASES:
    wavp = os.path.join(TMP, name + '.wav')
    write_wav(wavp, sr, synth(sr, secs, ch, abs(hash(name)) % 1000 if False else sum(map(ord, name))))
    mp3 = os.path.join(OUT, name + '.mp3')
    cmd = [FFMPEG, '-y', '-hide_banner', '-loglevel', 'error', '-i', wavp, '-c:a', 'libmp3lame'] + args + [mp3]
    subprocess.run(cmd, check=True)
    h = hashlib.sha256(open(mp3, 'rb').read()).hexdigest()
    manifest.append({'file': name + '.mp3', 'description': desc, 'source': 'synthetic (tools/make-testdata.py), encoded with libmp3lame via ffmpeg',
                     'encoder_args': args, 'sha256': h, 'bytes': os.path.getsize(mp3)})
    os.remove(wavp)
os.rmdir(TMP)
ver = subprocess.run([FFMPEG, '-version'], capture_output=True, text=True).stdout.splitlines()[0]
json.dump({'generator': 'tools/make-testdata.py', 'encoder': ver, 'files': manifest}, open(os.path.join(OUT, 'MANIFEST.json'), 'w'), indent=1)
if FIXTURES:
    # committed reference PCM: ffmpeg's decode of fx_mono_24k_cbr32.mp3 as 16-bit little-endian mono (gapless-trimmed by ffmpeg)
    ref = os.path.join(OUT, 'fx_mono_24k_cbr32.ref.s16')
    subprocess.run([FFMPEG, '-y', '-hide_banner', '-loglevel', 'error', '-c:a', 'mp3float', '-i', os.path.join(OUT, 'fx_mono_24k_cbr32.mp3'), '-f', 's16le', '-acodec', 'pcm_s16le', ref], check=True)
    manifest.append({'file': 'fx_mono_24k_cbr32.ref.s16', 'description': 'reference PCM (ffmpeg mp3float decoder, 16-bit LE mono 24 kHz) for fx_mono_24k_cbr32.mp3', 'sha256': hashlib.sha256(open(ref, 'rb').read()).hexdigest(), 'bytes': os.path.getsize(ref)})
print('generated', len(manifest), 'files')

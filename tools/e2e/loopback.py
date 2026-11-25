#!/usr/bin/env python3
"""OS-level evidence that playback reaches the sound device: record the default render endpoint with WASAPI loopback
(pyaudiowpatch) while the app plays, then (second mode) correlate the recording with the reference decoder's PCM.

  python tools/e2e/loopback.py record  <seconds> <out.wav>      # prints READY when streaming, DONE when finished
  python tools/e2e/loopback.py analyze <recording.wav> <marks.json> <reference.mp3> <ffmpeg>

TEST-ONLY tool (not part of the product). Requires: pip install pyaudiowpatch numpy
"""
import json, subprocess, sys, time, wave
import numpy as np


def record(seconds, out):
    import pyaudiowpatch as pa
    p = pa.PyAudio()
    dev = p.get_default_wasapi_loopback()
    rate = int(dev['defaultSampleRate']); ch = dev['maxInputChannels']
    chunks = []
    stamps = []
    t0 = [None]

    def cb(data, frames, tinfo, status):
        if t0[0] is None:
            t0[0] = time.time()
        stamps.append((time.time(), frames))
        chunks.append(np.frombuffer(data, dtype=np.float32).copy())
        return (None, pa.paContinue)

    s = p.open(format=pa.paFloat32, channels=ch, rate=rate, input=True, input_device_index=dev['index'], frames_per_buffer=1024, stream_callback=cb)
    print('READY', dev['name'], rate, ch, flush=True)
    start = time.time()
    while time.time() - start < seconds:
        time.sleep(0.05)
    s.stop_stream(); s.close(); p.terminate()
    # WASAPI loopback delivers nothing while the endpoint is idle: rebuild a wall-clock timeline, filling idle gaps with zeros.
    first_cb_time = stamps[0][0] if stamps else start
    out_chunks = []; placed = 0
    for (t, frames), c in zip(stamps, chunks):
        want = int(round((t - frames / rate - first_cb_time) * rate))
        if want - placed > rate // 10:  # gap > 100 ms: idle device
            out_chunks.append(np.zeros((want - placed) * ch, dtype=np.float32)); placed = want
        out_chunks.append(c); placed += frames
    data = np.concatenate(out_chunks) if out_chunks else np.zeros(0, dtype=np.float32)
    pcm = np.clip(data, -1, 1)
    with wave.open(out, 'wb') as w:
        w.setnchannels(ch); w.setsampwidth(2); w.setframerate(rate)
        w.writeframes((pcm * 32767).astype('<i2').tobytes())
    json.dump({'rate': rate, 'channels': ch, 'frames': int(len(data) // ch), 'firstCallbackEpochMs': first_cb_time * 1000, 'wallSeconds': time.time() - start,
               'device': dev['name']}, open(out + '.json', 'w'))
    print('DONE frames', len(data) // ch, 'device', dev['name'], flush=True)


def load_wav(path):
    with wave.open(path, 'rb') as w:
        ch = w.getnchannels(); rate = w.getframerate()
        raw = np.frombuffer(w.readframes(w.getnframes()), dtype='<i2').astype(np.float32) / 32768
    return raw.reshape(-1, ch), rate


def ref_decode(mp3, ffmpeg, rate):
    r = subprocess.run([ffmpeg, '-v', 'error', '-c:a', 'mp3float', '-f', 'mp3', '-i', mp3, '-ar', str(rate), '-ac', '2', '-f', 'f32le', '-'], capture_output=True)
    return np.frombuffer(r.stdout, dtype=np.float32).reshape(-1, 2)


def best_corr(rec, ref, rate, exp_start_s, seg_len_s, search_s=1.0):
    """normalised cross-correlation of rec[0:L] against ref around exp_start_s; returns (corr, lag_ms)"""
    L = int(seg_len_s * rate)
    a = rec[:L, 0] - rec[:L, 0].mean()
    s0 = int(exp_start_s * rate); R = int(search_s * rate)
    lo = max(0, s0 - R); hi = min(len(ref) - L, s0 + R)
    best = (-1, 0)
    # FFT cross-correlation of a with ref[lo:hi+L]
    seg = ref[lo:hi + L, 0]
    n = 1
    while n < len(seg) + L: n *= 2
    fa = np.fft.rfft(a, n); fs = np.fft.rfft(seg, n)
    cc = np.fft.irfft(fs * np.conj(fa), n)[: hi - lo + 1]
    # normalise by local energy
    cs = np.cumsum(np.concatenate([[0], seg.astype(np.float64) ** 2]))
    en = cs[L:L + len(cc)] - cs[:len(cc)]
    sc = cc / (np.sqrt(en * np.sum(a.astype(np.float64) ** 2)) + 1e-12)
    k = int(np.argmax(sc))
    return float(sc[k]), (lo + k - s0) / rate * 1000.0


def analyze(rec_path, marks_path, mp3, ffmpeg):
    rec, rate = load_wav(rec_path)
    meta = json.load(open(rec_path + '.json'))
    marks = json.load(open(marks_path))
    ref = ref_decode(mp3, ffmpeg, rate)
    out = {'recording': {'rate': rate, 'frames': len(rec), 'device': meta['device'], 'recordedSeconds': len(rec) / rate, 'wallSeconds': meta['wallSeconds']}, 'segments': []}
    t_origin = meta['firstCallbackEpochMs']
    for m in marks['segments']:
        s = int((m['startMs'] - t_origin) / 1000 * rate); e = int((m['endMs'] - t_origin) / 1000 * rate)
        s = max(0, s); seg = rec[s:e]
        rms = float(np.sqrt(np.mean(seg ** 2))) if len(seg) else 0.0
        row = {'name': m['name'], 'kind': m['kind'], 'seconds': len(seg) / rate, 'rms': rms, 'peak': float(np.abs(seg).max()) if len(seg) else 0.0}
        if m['kind'] == 'audio' and len(seg) > rate:
            c, lag = best_corr(seg[int(0.3 * rate):], ref, rate, m['refStartSeconds'] + 0.3 + m.get('offsetIntoSegmentSeconds', 0), min(2.0, len(seg) / rate - 0.4), search_s=m.get('searchSeconds', 1.5))
            row.update({'corr': c, 'lagMs': lag, 'refStartSeconds': m['refStartSeconds']})
        out['segments'].append(row)
    print(json.dumps(out, indent=1))
    json.dump(out, open(rec_path + '.analysis.json', 'w'), indent=1)


if __name__ == '__main__':
    if sys.argv[1] == 'record':
        record(float(sys.argv[2]), sys.argv[3])
    else:
        analyze(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5])

#!/usr/bin/env python3
"""Deterministic synthetic 'band rehearsal' used as the promo's demo track (verse, then a distinct chorus at 0:38).
Writes out/demo/rehearsal-take3.wav then encodes MP3 with libmp3lame via ffmpeg (test-only tool) with ID3 title/artist.
Usage: python docs/demo/make-demo-audio.py <ffmpeg>"""
import sys, wave, subprocess
import numpy as np

SR = 44100
rng = np.random.default_rng(7)
import os
FF = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '.tools/ffmpeg.exe')

def pluck(freq, dur, amp=0.3):
    n = int(SR * dur); N = int(SR / freq)
    buf = rng.uniform(-1, 1, N); out = np.zeros(n)
    for i in range(n):
        out[i] = buf[i % N]
        buf[i % N] = 0.4985 * (buf[i % N] + buf[(i + 1) % N])
    env = np.exp(-np.arange(n) / (SR * dur * 0.6))
    return amp * out * env

def tone(freq, dur, amp=0.2, harm=(1, .5, .25)):
    t = np.arange(int(SR * dur)) / SR
    x = sum(a * np.sin(2 * np.pi * freq * (k + 1) * t) for k, a in enumerate(harm))
    env = np.minimum(1, t / 0.02) * np.minimum(1, (dur - t) / 0.08)
    return amp * x * env

def kick(amp=0.5):
    t = np.arange(int(SR * 0.25)) / SR
    return amp * np.sin(2 * np.pi * (110 * np.exp(-t * 18) + 40) * t) * np.exp(-t * 12)

def hat(amp=0.12):
    n = int(SR * 0.06); return amp * rng.normal(0, 1, n) * np.exp(-np.arange(n) / (SR * 0.012))

total = 100.0
L = np.zeros(int(SR * total)); R = np.zeros_like(L)
def put(x, t, pan=0.5):
    i = int(t * SR); e = min(len(L), i + len(x))
    L[i:e] += x[: e - i] * (1 - pan) * 1.4; R[i:e] += x[: e - i] * pan * 1.4

A, C, D, E, G, F = 220.00, 261.63, 293.66, 329.63, 196.00, 174.61
beat = 0.5  # 120 bpm
verse = [(A, [A * 1, C * 1.0, E * 1.0]), (G, [G, G * 1.25, G * 1.5]), (F, [F, F * 1.25, F * 1.5]), (E, [E, E * 1.25, E * 1.5])]
chorus = [(C, [C, E, G * 2]), (G, [G, G * 1.25, G * 1.5 * 1.0]), (A, [A, C * 1.0, E]), (F, [F, A, C * 2])]
t = 0.0
bar = 0
while t < total - 2:
    chorus_part = 38 <= t < 62
    prog = chorus if chorus_part else verse
    root, chord = prog[bar % 4]
    for k, f in enumerate(chord):
        put(pluck(f * (2 if chorus_part else 1), 1.9, 0.28 if not chorus_part else 0.36), t + k * 0.12, 0.35 + 0.15 * k)
    put(tone(root / 2, 1.9, 0.22), t, 0.5)
    for b in range(4):
        if chorus_part:
            put(kick(), t + b * beat, .5)
            put(hat(), t + b * beat + beat / 2, .65)
        elif b % 2 == 0:
            put(hat(0.07), t + b * beat, .4)
    if chorus_part:  # lead melody: distinct, bright
        for k, f in enumerate([E * 2, G * 2, A * 2, G * 2]):
            put(tone(f, 0.45, 0.22, (1, .6, .3, .15)), t + k * beat, .55)
    t += 2.0; bar += 1
peak = max(np.abs(L).max(), np.abs(R).max()); L, R = L / peak * 0.8, R / peak * 0.8
pcm = np.stack([L, R], 1)
with wave.open('out/demo/rehearsal-take3.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(pcm, -1, 1) * 32767).astype('<i2').tobytes())
subprocess.run([FF, '-y', '-v', 'error', '-i', 'out/demo/rehearsal-take3.wav', '-c:a', 'libmp3lame', '-b:a', '128k', '-id3v2_version', '3', '-write_id3v1', '1',
                '-metadata', 'title=Rehearsal take 3', '-metadata', 'artist=The Lanterns', 'out/demo/rehearsal-take3.mp3'], check=True)
print('ok out/demo/rehearsal-take3.mp3')

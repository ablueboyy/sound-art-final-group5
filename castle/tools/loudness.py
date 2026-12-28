#!/usr/bin/env python3
"""量每個聲音「在場館聽起來多大聲」，寫進 sound/_loudness.json，播放時自動補償（音檔本身不改）。

為什麼要：音檔之間差到 16 dB；而且場館 64 顆是小喇叭，150 Hz 以下幾乎出不來，
低頻很多的聲音（環境底噪、撞擊、腳步）現場會比檔案小聲很多，打字聲（台詞佔位）反而很刺。
量法：先把 150 Hz 以下濾掉（模擬小喇叭），取 400 ms 視窗 RMS 的第 90 百分位（不管安靜的空白）。
補償：大家都拉到同一個響度；最多 ±12 dB，而且放大後波峰不超過 −1 dBFS（不會爆音）。
換了音檔之後重新跑：npm run loudness（或 python tools/loudness.py）
"""
import os, json, wave, glob
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SND = os.path.join(ROOT, 'sound')
HP = 150          # 小喇叭的低頻下限（Hz）
MAXDB = 12

def read(path):
    w = wave.open(path); d = w.readframes(w.getnframes()); sw = w.getsampwidth()
    if sw == 2: a = np.frombuffer(d, '<i2') / 32768
    elif sw == 4: a = np.frombuffer(d, '<i4') / 2 ** 31
    elif sw == 3:
        b = np.frombuffer(d, np.uint8).reshape(-1, 3).astype(np.int32)
        a = b[:, 0] | (b[:, 1] << 8) | (b[:, 2] << 16); a = np.where(a >= 1 << 23, a - (1 << 24), a) / (1 << 23)
    else: a = (np.frombuffer(d, np.uint8).astype(float) - 128) / 128
    return a.reshape(-1, w.getnchannels()).mean(1), w.getframerate()

def measure(a, sr):
    F = np.fft.rfft(a); f = np.fft.rfftfreq(len(a), 1 / sr)
    F *= (f / HP) ** 2 / np.sqrt(1 + (f / HP) ** 4)        # 二階高通（150 Hz）
    x = np.fft.irfft(F, len(a))
    win = int(sr * .4); k = len(x) // win
    r = np.sqrt((x[:k * win].reshape(k, win) ** 2).mean(1)) if k else np.array([np.sqrt((x ** 2).mean())])
    return 20 * np.log10(np.percentile(r, 90) + 1e-9), 20 * np.log10(np.abs(a).max() + 1e-9)

m = {}
for p in sorted(glob.glob(os.path.join(SND, '*.wav'))):
    o = os.path.join(ROOT, 'sound_orig', os.path.basename(p))   # boost.py 加大過的：量原檔，自動補償才不會把加大的部分抵掉
    a, sr = read(o if os.path.exists(o) else p); m[os.path.basename(p)[:-4]] = measure(a, sr)
target = float(np.median([v[0] for v in m.values()]))
out = {k: round(float(min(MAXDB, max(-MAXDB, target - l), -1 - pk)), 1) for k, (l, pk) in m.items()}
peak = {k: round(float(pk), 1) for k, (l, pk) in m.items()}   # 原檔波峰（dBFS）：操作台拉桿再大也不會超過 −0.5 dBFS（不爆音）
json.dump({'_說明': '每個聲音播放時要加減多少 dB（tools/loudness.py 產生，不要手改）', 'target': round(target, 1), 'db': out, 'peak': peak},
          open(os.path.join(SND, '_loudness.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
big = sorted(out.items(), key=lambda kv: kv[1])
print(f'量了 {len(out)} 個聲音，目標響度 {target:.1f} dB')
print('壓最多：', '、'.join(f'{k} {v:+.1f}' for k, v in big[:5]))
print('補最多：', '、'.join(f'{k} {v:+.1f}' for k, v in big[-5:][::-1]))

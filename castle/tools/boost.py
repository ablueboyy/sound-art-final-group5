#!/usr/bin/env python3
"""讓「波峰已經頂到、拉桿推不上去」的聲音聽起來更大聲：放大 R dB 後用 limiter 把波峰壓回原本的高度。
原檔備份在 sound_orig/（不打包），每次都從原檔重做；loudness.py 也量原檔，所以自動補償不會把加大的部分抵掉。
用法：python3 tools/boost.py   （要改哪個、加多少：改下面的 BOOST）
沒換新音檔的電腦照樣能播（只是不會變大聲）。"""
import os, wave, shutil
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SND, ORIG = os.path.join(ROOT, 'sound'), os.path.join(ROOT, 'sound_orig')
# 12/27 彩排回饋：驚嚇最大聲、表決倒數、開場火焰、地窖敲磚、禮拜堂（拉桿推不上去的部分）
BOOST = {'fire_old': 6, 'steps_run': 6, 'steps_behind': 6, 'breath': 6, 'pendulum': 9, 'knock_sos': 7, 'knock_rand': 6,
         'chapel_dark': 5, 'chapel_bright': 4, 'res_chapel_out': 4, 'shriek': 3, 'bang': 6, 'scream_far': 4, 'trapped': 3}
os.makedirs(ORIG, exist_ok=True)
def limit(x, ceil, sr):
    look = int(sr * 0.003); rel = np.exp(-1 / (sr * 0.08))
    env = np.abs(x)
    # 往前看 3 ms 的最大值（波峰來之前就先壓）
    pad = np.concatenate([env, np.zeros(look)])
    from numpy.lib.stride_tricks import sliding_window_view
    peak = sliding_window_view(pad, look + 1).max(1)[:len(x)]
    want = np.minimum(1, ceil / np.maximum(peak, 1e-9))
    g = np.empty_like(want); cur = 1.0
    for i, w in enumerate(want):           # 壓：立刻；放：慢慢回來（80 ms）
        cur = w if w < cur else w + (cur - w) * rel
        g[i] = cur
    return np.clip(x * g, -ceil, ceil)
for k, r in BOOST.items():
    src = os.path.join(SND, k + '.wav'), os.path.join(ORIG, k + '.wav')
    if not os.path.exists(src[1]): shutil.copy2(src[0], src[1])
    w = wave.open(src[1]); p = w.getparams(); a = np.frombuffer(w.readframes(p.nframes), '<i2').astype(np.float64) / 32768; w.close()
    assert p.sampwidth == 2
    x = a.reshape(-1, p.nchannels); ceil = np.abs(x).max()
    y = np.stack([limit(x[:, c] * 10 ** (r / 20), ceil, p.framerate) for c in range(p.nchannels)], 1)
    o = wave.open(src[0], 'w'); o.setparams(p); o.writeframes((y * 32767).round().astype('<i2').tobytes()); o.close()
    rms = lambda v: 20 * np.log10(np.sqrt((v ** 2).mean()) + 1e-12)
    print(f'{k:15s} +{r} dB → 實際響了 {rms(y) - rms(x):+.1f} dB，波峰不變')

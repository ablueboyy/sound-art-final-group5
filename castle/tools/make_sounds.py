#!/usr/bin/env python3
"""產生佔位音檔：sound/<id>.wav（48 kHz、單聲道）。

音效和背景音樂先用 tools/sfx_v2.py（第二版，物理模型合成，需要 scipy）；那裡沒有的才用這個檔裡的第一版。

音檔清單來自 show/content.js。台詞是「像說話的雜音」，長度照字數估，
讓排練時的節奏接近真的；正式錄音做好後，用同一個檔名覆蓋就好。
已經存在、而且不是佔位檔的音檔不會被覆蓋（佔位檔的清單記在 sound/_placeholders.txt）。

用法：npm run sounds（或 python tools/make_sounds.py） [--force]
"""
import hashlib
import json, os, subprocess, sys, wave
import numpy as np
try:
    import sfx_v2                      # 第二版音效（物理模型合成），需要 scipy
except ImportError as e:
    sfx_v2 = None
    print(f'!! 沒辦法載入第二版音效（{e}）：先用第一版佔位音效。要第二版請 pip install scipy')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'sound')
SR = 48000
rng = np.random.default_rng(7)

def t(d): return np.arange(int(SR * d)) / SR
def env(n, a=0.01, r=0.1):
    e = np.ones(n); A = max(1, int(SR * a)); R = max(1, int(SR * r))
    e[:A] = np.linspace(0, 1, A); e[-R:] *= np.linspace(1, 0, R); return e
def noise(d): return rng.standard_normal(int(SR * d))
def lpf(x, a):                     # 簡單低通（移動平均），a 越小越悶
    k = int(max(1, 1 / a)); return np.convolve(x, np.ones(k) / k, mode='same')
def place(dst, src, at):
    i = int(at * SR)
    if i < 0: src = src[-i:]; i = 0            # 早於 0 秒的部分截掉
    j = min(len(dst), i + len(src))
    if j > i: dst[i:j] += src[:j - i]          # 超出長度的部分就截掉
    return dst
def tone(f, d, decay=1.0, partials=((1, 1),)):
    x = t(d); return sum(a * np.sin(2 * np.pi * f * r * x) for r, a in partials) * np.exp(-x / decay)

# ---------- 惡魔：打字聲（時間表來自 content.js 的 typeTimes，跟字幕一樣） ----------
KEYS = {   # 每個角色的「打字聲」：字錘頻率範圍、喀聲亮度、音量、空間感
    'devil':    dict(lo=150, hi=210, click=.5, gain=.9, room=.25),     # 沉、重的老打字機
    'woman':    dict(lo=320, hi=420, click=.25, gain=.55, room=.35),   # 輕、軟
    'prisoner': dict(lo=110, hi=150, click=.15, gain=.7, room=.5),     # 悶、像木頭，在牆後
    'voice':    dict(lo=120, hi=160, click=.3, gain=.7, room=.6),
    'whisper':  dict(lo=0, hi=0, click=0, gain=.5, room=.3),           # 只有氣音
    'caller':   dict(lo=520, hi=640, click=.12, gain=.6, room=0),       # 電話裡：細、扁
}
def typewriter(tt, who='devil'):
    k = KEYS.get(who, KEYS['devil'])
    y = np.zeros(int(SR * (tt['dur'] + 0.6)))
    for at, key in zip(tt['at'], tt['keys']):
        if not key: continue
        g = rng.uniform(0.6, 1.0) * k['gain']
        if who == 'whisper':
            place(y, lpf(noise(.09), .35) * np.hanning(int(SR * .09)) * g, at); continue
        click = noise(.006) * env(int(SR * .006), .0005, .005) * k['click']
        thunk = tone(rng.uniform(k['lo'], k['hi']), .06, .014, ((1, 1), (2.3, .35)))
        place(y, click * g, at); place(y, thunk * g, at + 0.004)
    if who == 'caller':                                                # 電話音質：帶一點雜訊、去掉低頻
        y = hp(y, .02) + lpf(noise(len(y) / SR), .3) * 0.025
    return reverb(lpf(y, 0.6), k['room']) * 0.9

# ---------- 人聲佔位 ----------
VOICE = {'devil': 85, 'woman': 230, 'prisoner': 140, 'voice': 70, 'whisper': 0}
def speech(text, who):
    chars = [c for c in text if c not in '，。、？！「」（）…… ']
    d = max(0.8, len(chars) * 0.21 + 0.4)
    n = int(SR * d); x = t(d); f0 = VOICE.get(who, 100)
    syl = np.zeros(n); step = d / max(1, len(chars))
    for i in range(len(chars)):
        a = int(SR * (i * step + 0.1))
        L = int(SR * step * 0.8)
        if a + L < n: syl[a:a + L] += np.hanning(L)
    if f0:
        vib = 1 + 0.03 * np.sin(2 * np.pi * 0.7 * x) - 0.15 * x / d
        ph = 2 * np.pi * np.cumsum(f0 * vib) / SR
        buzz = sum(np.sin(k * ph) / k for k in range(1, 12))
        sig = lpf(buzz, 0.15) * 0.6 + lpf(noise(d), 0.3) * 0.15
    else:
        sig = lpf(noise(d), 0.25)
    y = sig * syl
    return y / (np.abs(y).max() + 1e-9) * 0.6


def reverb(x, wet=0.3, size=1.0):    # 簡單的石頭房間殘響（幾個回授延遲疊起來）
    if wet <= 0: return x
    out = np.concatenate([x, np.zeros(int(SR * 1.2 * size))])
    tail = np.zeros(len(out))
    for d, g in ((.031, .5), (.047, .42), (.073, .35), (.109, .28), (.157, .2), (.233, .13)):
        n = int(SR * d * size); tail[n:] += out[:-n] * g
    tail = lpf(tail, .2)
    return out + tail * wet

def hp(x, a=.05): return x - lpf(x, a)          # 粗略高通

def strike(f0, amp, decay, bright=1.0):
    """硬物敲擊（模態合成）：幾個頻率比固定、衰減很快的共振，加一個極短的噪音喀聲。"""
    d = .12; x = t(d); y = np.zeros(len(x))
    for r, a, dc in ((1, 1, 1), (2.31, .7, .6), (4.07, .45 * bright, .35), (6.6, .3 * bright, .2)):
        f = f0 * r * rng.uniform(.94, 1.06)
        y += a * np.sin(2 * np.pi * f * x + rng.uniform(0, 6.28)) * np.exp(-x / (decay * dc))
    click = hp(noise(.004), .2) * np.linspace(1, 0, int(SR * .004)) * .8 * bright
    y[:len(click)] += click
    return y * amp

def footstep(g=1.0, heavy=0.5, scuff=0.4):
    """一步硬底鞋踩在石板上：腳跟「喀」＋ 60～90 毫秒後前腳掌「搭」＋一點點鞋底摩擦。
    heavy 越大鞋越重（音越低、帶一點悶的咚），scuff 越大越拖地。"""
    y = np.zeros(int(SR * .35))
    f0 = 620 - 260 * heavy + rng.uniform(-40, 40)
    place(y, strike(f0, 1.0, .022, 1.1 - .4 * heavy), 0)                               # 腳跟
    place(y, strike(f0 * 1.18, .42, .014, .9), rng.uniform(.06, .09))                  # 前腳掌
    if heavy > .3:                                                                     # 重鞋：地板悶悶的一下
        x = t(.05); place(y, np.sin(2 * np.pi * 95 * x) * np.exp(-x / .012) * .35 * heavy, 0)
    if scuff > 0:                                                                      # 拖地的「沙」
        sc = hp(noise(.09), .15); sc = lpf(sc, .5) * np.hanning(len(sc)) * .18 * scuff
        place(y, sc, .07)
    return y * g

_IR = {}
def hall_ir(rt=1.1):                  # 石頭大廳的殘響：幾個早期反射＋越來越暗、指數衰減的噪音尾巴
    if rt in _IR: return _IR[rt]
    n = int(SR * rt * 1.2); x = np.arange(n) / SR
    tail = rng.standard_normal(n) * np.exp(-6.9 * x / rt)
    tail = lpf(tail, .35) * .6 + lpf(tail, .08) * .4
    tail[:int(SR * .02)] = 0
    for d, g in ((.013, .5), (.021, .4), (.034, .32), (.047, .25)): tail[int(SR * d)] += g * 3
    _IR[rt] = tail / np.abs(tail).sum() * 25
    return _IR[rt]

def hall(x, wet=.35, rt=1.1):
    ir = hall_ir(rt); n = len(x) + len(ir)
    w = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)
    out = np.zeros(n); out[:len(x)] = x
    return out + w * wet

def walk(times, gains, heavy=.5, scuff=.4, wet=.35):
    y = np.zeros(int(SR * (times[-1] + .6)))
    for i, (at, g) in enumerate(zip(times, gains)):
        place(y, footstep(g * (1 if i % 2 else .82), heavy, scuff), at + rng.uniform(-.02, .02))   # 左右腳輕重、時間都不完全一樣
    return hall(y, wet)

# ---------- 背景音樂：小調＋七和弦，無縫循環 ----------
def hz(name):                      # 'D3'、'Bb2'、'F#4' → 頻率
    N = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
    k = N[name[0]]; rest = name[1:]
    while rest and rest[0] in '#b': k += 1 if rest[0] == '#' else -1; rest = rest[1:]
    return 440 * 2 ** ((k + 12 * (int(rest) + 1) - 69) / 12)

def voice_pad(f, d, timbre):       # 一個音：柔和的合成音色，輕微走音製造不安
    x = t(d); out = np.zeros(len(x))
    H = {'pad': ((1, 1), (2, .35), (3, .15)), 'organ': ((1, 1), (2, .6), (4, .3), (8, .1)), 'low': ((1, 1), (2, .25))}[timbre]
    for det in (-0.004, 0.004):
        vib = 1 + 0.002 * np.sin(2 * np.pi * (0.2 + abs(det) * 40) * x)
        ph = 2 * np.pi * np.cumsum(f * (1 + det) * vib) / SR
        out += sum(a * np.sin(r * ph) for r, a in H)
    return out

def chime(f, d=3.0, decay=1.2):    # 鐘琴／音樂盒的一個音
    return tone(f, d, decay, ((1, 1), (2.76, .25), (5.4, .08))) * env(int(SR * d), .003, .3)

def bgm(chords, sec, timbre, mel=None, extra=None, bright=0.5):
    """chords：每個和弦的音名；sec：每個和弦幾秒。整段長度 len(chords)*sec，尾巴疊回開頭，循環沒有接縫。"""
    L = len(chords) * sec; tail = 4.0
    y = np.zeros(int(SR * (L + tail)))
    for i, ch in enumerate(chords):
        d = sec + 2.5; e = env(int(SR * d), 1.6, 2.4)
        seg = sum(voice_pad(hz(n), d, timbre) for n in ch) / len(ch)
        place(y, seg * e * 0.5, i * sec)
    if mel:                         # 旋律：[(第幾秒, 音名, 音量)]
        for at, n, g in mel: place(y, chime(hz(n)) * g, at)
    if extra: extra(y)
    y = lpf(y, bright)
    y[:int(SR * tail)] += y[int(SR * L):int(SR * (L + tail))]      # 尾巴疊回開頭
    y = y[:int(SR * L)]
    return y / (np.abs(y).max() + 1e-9) * 0.5

def gen_bgm(kind):
    r = np.random.default_rng(sum(map(ord, kind)))
    if kind == 'bgm_gate':          # D 小調：Dm7 → B♭maj7 → Gm7 → A7♭9
        C = [['D3', 'F3', 'A3', 'C4'], ['Bb2', 'D3', 'F3', 'A3'], ['G2', 'Bb2', 'D3', 'F3'], ['A2', 'C#3', 'G3', 'Bb3']]
        mel = [(1.5, 'C6', .25), (5, 'A5', .2), (9.5, 'F5', .22), (13, 'Bb5', .25), (14.5, 'C#6', .18)]
        return bgm(C, 4, 'pad', mel, bright=0.35)
    if kind == 'bgm_hall':          # A 小調，壞掉的音樂盒圓舞曲：Am(maj7) → Am7 → Fmaj7 → E7
        C = [['A2', 'C3', 'E3', 'G#3'], ['A2', 'C3', 'E3', 'G3'], ['F2', 'A2', 'C3', 'E3'], ['E2', 'G#2', 'B2', 'D3']]
        arp = [['A4', 'C5', 'E5', 'G#5', 'E5', 'C5'], ['A4', 'C5', 'E5', 'G5', 'E5', 'C5'], ['F4', 'A4', 'C5', 'E5', 'C5', 'A4'], ['E4', 'G#4', 'B4', 'D5', 'B4', 'G#4']]
        mel = [(i * 4 + k * (4 / 6) + r.uniform(-.03, .05), n, .16 if k else .22) for i, a in enumerate(arp) for k, n in enumerate(a)]
        return bgm(C, 4, 'pad', mel, bright=0.4)
    if kind == 'bgm_cellar':        # C 小調低音：Cm7 → A°7 → Fm7 → G7♭9，心跳般的低音
        C = [['C2', 'Eb2', 'G2', 'Bb2'], ['A1', 'C2', 'Eb2', 'Gb2'], ['F1', 'Ab1', 'C2', 'Eb2'], ['G1', 'B1', 'F2', 'Ab2']]
        def beat(y):
            for k in range(20):
                for o in (0, .28): place(y, tone(hz('C2') if k % 4 != 3 else hz('G1'), .5, .12) * (.5 if o == 0 else .3), k * 0.8 + o)
        return bgm(C, 4, 'low', None, beat, bright=0.12)
    if kind == 'bgm_chapel':        # E 小調管風琴：Em7 → Cmaj7 → Am7 → B7
        C = [['E3', 'G3', 'B3', 'D4'], ['C3', 'E3', 'G3', 'B3'], ['A2', 'C3', 'E3', 'G3'], ['B2', 'D#3', 'F#3', 'A3']]
        mel = [(2, 'D5', .12), (6, 'B4', .12), (10, 'G4', .12), (14, 'A4', .12), (15.2, 'D#5', .1)]
        return bgm(C, 4, 'organ', mel, bright=0.25)
    if kind == 'bgm_tower':         # B 小調：Bm7 → Gmaj7 → C♯m7♭5 → F♯7，低沉鐘聲
        C = [['B2', 'D3', 'F#3', 'A3'], ['G2', 'B2', 'D3', 'F#3'], ['C#3', 'E3', 'G3', 'B3'], ['F#2', 'A#2', 'C#3', 'E3']]
        mel = [(3, 'A5', .12), (7, 'F#5', .1), (11, 'G5', .12), (15, 'E5', .1)]   # 不放鐘聲：鐘樓的鐘只用來計分
        return bgm(C, 4, 'pad', mel, bright=0.3)

# ---------- 音效佔位 ----------
def gen(kind):
    if kind.startswith('bgm_'): return gen_bgm(kind)
    if kind == 'wind':
        d = 8; x = noise(d); y = lpf(x, 0.02) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.15 * t(d))); return y * 2.5
    if kind == 'fire':
        d = 8; y = lpf(noise(d), 0.05) * 0.5
        for _ in range(40): place(y, noise(0.01) * 0.6 * env(480, 0.001, 0.008), rng.uniform(0, d - .1))
        for k in range(8): place(y, tone(1800, 0.04, 0.01) * 0.25, k + 0.5)
        return y
    if kind == 'drip':
        d = 8; y = lpf(noise(d), 0.01) * 0.8
        for k in range(6): place(y, tone(rng.uniform(900, 1400), 0.3, 0.05) * 0.5, rng.uniform(0, d - .4))
        return y
    if kind == 'organlow':
        d = 8; y = sum(tone(f, d, 99) for f in (55, 82.4, 110)) * 0.2 * env(int(SR * d), 1.5, 1.5); return y + lpf(noise(d), 0.02)
    if kind == 'creak':
        d = 1.6; x = t(d); f = 140 + 60 * np.sin(2 * np.pi * 1.3 * x)
        y = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * env(len(x), 0.05, 0.4); return lpf(y, 0.2) * 0.5
    if kind == 'clock12':
        y = np.zeros(int(SR * 8.5))
        for k in range(12): place(y, tone(196, 2, 0.9, ((1, 1), (2.4, .5), (3, .3))) * (0.9 - k * 0.06), k * 0.62)
        return y
    if kind == 'musicbox':
        y = np.zeros(int(SR * 3.5)); notes = [74, 77, 81, 79, 77, 76, 74, 69]
        for i, m in enumerate(notes): place(y, tone(440 * 2 ** ((m - 69) / 12), 0.8, 0.25, ((1, 1), (3, .2))) * 0.5, i * 0.38)
        return y
    if kind == 'chains':
        y = np.zeros(int(SR * 2.5))
        for _ in range(26): place(y, tone(rng.uniform(2500, 4200), 0.12, 0.03, ((1, 1), (1.5, .6))) * 0.4, rng.uniform(0, 2.2))
        return y + lpf(noise(2.5), 0.05) * 0.3
    if kind == 'organ':
        d = 3.5; y = sum(tone(f, d, 99, ((1, 1), (2, .5), (4, .25))) for f in (130.8, 155.6, 196)) * 0.18; return y * env(len(y), 0.2, 1)
    if kind == 'sob':
        y = np.zeros(int(SR * 3.6))
        for k in range(5): place(y, speech('嗚', 'woman') * 0.8, k * 0.7)
        return y
    if kind in ('laugh', 'laughs'):
        n = 8 if kind == 'laugh' else 18; y = np.zeros(int(SR * (3 if kind == 'laugh' else 5)))
        for k in range(n):
            f = 140 + (k % 3) * 25 if kind == 'laugh' else rng.uniform(110, 260)
            place(y, tone(f, 0.22, 0.12, ((1, 1), (2, .5), (3, .3))) * 0.5, (k * 0.3 if kind == 'laugh' else rng.uniform(0, 4.6)))
        return y
    if kind in ('sos', 'sosfade'):
        y = np.zeros(int(SR * (4.2 if kind == 'sos' else 6))); pat = [0, .25, .5, 1.1, 1.75, 2.4, 3.0, 3.25, 3.5]
        reps = 1 if kind == 'sos' else 2
        for r in range(reps):
            for i, p in enumerate(pat):
                g = 0.9 if kind == 'sos' else max(0.05, 0.8 - (r * 9 + i) * 0.06)
                if kind == 'sosfade' and r == 1 and i > 4: break
                place(y, lpf(noise(0.08), 0.1) * env(int(SR * .08), .001, .06) * 2.2 * g, p + r * 3.0)
        return y
    if kind == 'steps_growl':
        y = np.zeros(int(SR * 4.4)); place(y, walk([k * .45 for k in range(5)], [.3 + k * .15 for k in range(5)], heavy=.8), 0)
        place(y, lpf(noise(1.6) * (1 + np.sin(2 * np.pi * 38 * t(1.6))), 0.03) * env(int(SR * 1.6), .3, .5) * 3, 2.4)
        return y
    if kind == 'sobstop':
        y = np.zeros(int(SR * 3)); place(y, speech('嗚嗚', 'woman') * 0.7, 0); place(y, lpf(noise(1), 0.05) * env(SR, .2, .6) * 0.6, 1.6); return y
    if kind == 'crash':
        y = np.zeros(int(SR * 4.5))
        place(y, lpf(noise(1.2), 0.15) * np.exp(-t(1.2) / 0.4) * 1.5, 0)
        for k in range(10): place(y, lpf(noise(.06), .2) * env(int(SR * .06), .001, .05), rng.uniform(.2, 1.4))
        place(y, gen('chains')[:SR] * 0.8, 1.6)
        place(y, walk([k * .3 for k in range(6)], [1.0 - k * .14 for k in range(6)], heavy=.6, scuff=.3), 2.6)
        return y
    if kind == 'hiss':
        y = np.zeros(int(SR * 4.5)); place(y, noise(0.6) * env(int(SR * .6), .01, .5) * 0.3, 0)
        place(y, lpf(noise(1.2) * (1 + np.sin(2 * np.pi * 30 * t(1.2))), 0.03) * env(int(SR * 1.2), .3, .5) * 1.5, 1.0)
        place(y, walk([k * .45 for k in range(4)], [.6 - k * .12 for k in range(4)], heavy=.8), 2.4)
        return y
    if kind == 'flare':
        y = np.zeros(int(SR * 4.5)); place(y, lpf(noise(1), 0.08) * env(SR, .05, .6) * 1.2, 0)
        place(y, walk([k * .22 for k in range(6)], [.6 + k * .1 for k in range(6)], heavy=.8, scuff=.2), 0.8)
        place(y, lpf(noise(1.4) * (1 + np.sin(2 * np.pi * 34 * t(1.4))), 0.03) * env(int(SR * 1.4), .1, .5) * 3.5, 2.3)
        return y
    if kind == 'knock1': return lpf(noise(.5), .1) * np.exp(-t(.5) / .05) * 2
    if kind == 'drip1':
        y = np.zeros(int(SR * 1.5)); place(y, tone(1200, .3, .05) * .6, 0)
        for k in range(8): place(y, lpf(noise(.03), .3) * .3, .4 + k * .08)
        return y
    if kind == 'ding': return tone(2637, 1.6, 0.5, ((1, 1), (2.76, .3))) * 0.4
    if kind == 'tick': return lpf(noise(.3), .2) * np.exp(-t(.3) / .03) * 1.5 + tone(1500, .3, .04) * .3
    if kind == 'shriek':
        d = 1.4; x = t(d); f = 900 + 500 * np.sin(2 * np.pi * 6 * x) + 300 * x
        return (np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.6 + noise(d) * 0.3) * env(len(x), .01, .4)
    if kind == 'bang': return lpf(noise(1.2), 0.04) * np.exp(-t(1.2) / 0.25) * 4
    if kind == 'steps':
        return walk([k * .5 for k in range(7)], [.9] * 7)
    if kind == 'birds':
        y = gen('wind') * 0.3
        for _ in range(14):
            d = rng.uniform(.1, .25); x = t(d); f = rng.uniform(2500, 4000) + 1500 * np.sin(2 * np.pi * 12 * x)
            place(y, np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(x), .01, .05) * .25, rng.uniform(0, 7.5))
        return y
    if kind == 'montage':
        y = np.zeros(int(SR * 7))
        for k, g in enumerate(['laughs', 'sos', 'steps', 'chains']): place(y, gen(g)[:int(SR * 3)] * (0.4 + 0.15 * k), k * 1.0)
        return y * env(len(y), 2, .05)
    if kind in ('darkpass', 'darkpass_long', 'brightcome'):
        def step(g, dull=.06): return hall(footstep(g * 1.3, heavy=.6, scuff=.5), .3)
        def sniff(g): return lpf(noise(.18), .3) * np.hanning(int(SR * .18)) * g
        if kind == 'brightcome':      # 火變大 → 腳步直衝過來、越來越快 → 低吼
            y = np.zeros(int(SR * 4.6))
            place(y, lpf(noise(.7), .15) * env(int(SR * .7), .08, .5) * 0.9, 0)          # 轟
            ts = [0.9, 1.5, 2.0, 2.4, 2.7, 2.95, 3.15]
            for k, at in enumerate(ts): place(y, step(0.25 + k * 0.12), at)
            place(y, lpf(noise(1.3) * (1 + np.sin(2 * np.pi * 36 * t(1.3))), 0.03) * env(int(SR * 1.3), .1, .5) * 3.2, 3.3)
            return y
        long = kind == 'darkpass_long'
        y = np.zeros(int(SR * (7.2 if long else 4.4)))
        place(y, lpf(noise(.35), .35) * np.hanning(int(SR * .35)) * 0.8, 0)              # 呼（吹熄）
        place(y, lpf(noise(.5), .05) * env(int(SR * .5), .01, .45) * 0.25, .3)          # 嘶
        a0 = 1.3 if long else 1.0                                                                         # 安靜一下，腳步從遠走近（慢、輕）
        sp = 0.6 if long else 0.5
        for k in range(4): place(y, step(0.15 + k * 0.08, .04), a0 + k * sp)
        s0 = a0 + 4 * sp                                                                # 停下來嗅
        for k in range(4 if long else 2): place(y, sniff(0.5), s0 + k * 0.32)
        w0 = s0 + (1.9 if long else 0.9)                                                 # 走遠，越來越小
        for k in range(5 if long else 2): place(y, step(0.4 - k * 0.07, .04), w0 + k * sp)
        return y
    if kind == 'phonering':           # 老式電話：兩聲鈴
        y = np.zeros(int(SR * 4.2))
        for k in range(2):
            x = t(1.2); bell = (np.sin(2 * np.pi * 1100 * x) + .6 * np.sin(2 * np.pi * 1340 * x)) * (np.sin(2 * np.pi * 22 * x) > 0)
            place(y, bell * env(len(x), .005, .05) * .35, k * 2.0)
        return hall(y, .25)
    if kind == 'static':              # 電話雜訊，斷斷續續
        d = 3.5; x = noise(d); gate = (np.convolve(rng.random(int(d * 20)) > .35, np.ones(1), 'same')).repeat(int(SR / 20))[:int(SR * d)]
        return hp(x, .1)[:len(gate)] * gate * env(len(gate), .1, .4) * .25
    if kind == 'knockrand':           # 跟 SOS 同一種敲擊聲，但節奏亂
        y = np.zeros(int(SR * 4.2))
        times = np.sort(rng.uniform(0, 3.6, 9)); times[0] = 0
        for p in times: place(y, lpf(noise(0.08), 0.1) * env(int(SR * .08), .001, .06) * 2.2 * rng.uniform(.6, 1), p)
        return y
    if kind == 'crashempty':          # 牆倒了，後面是空的；另一面的敲擊越來越弱
        y = np.zeros(int(SR * 6.5))
        place(y, lpf(noise(1.2), 0.15) * np.exp(-t(1.2) / 0.4) * 1.5, 0)
        for k in range(8): place(y, lpf(noise(.06), .2) * env(int(SR * .06), .001, .05), rng.uniform(.2, 1.2))
        place(y, gen('sosfade') * .7, 2.2)
        return y
    if kind == 'run':                 # 快跑過來
        return walk([k * .19 for k in range(11)], [.25 + k * .08 for k in range(11)], heavy=.7, scuff=.2, wet=.25)
    if kind == 'breath':              # 吸、吐兩次，貼耳
        y = np.zeros(int(SR * 2.6))
        for k, (a, d) in enumerate([(0, .7), (.8, .9), (1.8, .7)]):
            seg = lpf(noise(d), .25 if k % 2 else .12) * np.hanning(int(SR * d)) * (0.9 if k % 2 else 0.6)
            place(y, seg, a)
        return y * 1.4
    if kind == 'stepsnear':           # 身後慢慢走近，停下
        return walk([k * .7 for k in range(6)], [.2 + k * .14 for k in range(6)], heavy=.6, scuff=.6)
    if kind == 'screamfar':           # 遠處的尖叫：悶、帶空間感
        d = 1.8; x = t(d); f = 700 + 300 * np.sin(2 * np.pi * 5 * x) - 150 * x
        y = (np.sin(2 * np.pi * np.cumsum(f) / SR) * .5 + noise(d) * .2) * env(len(x), .05, .8)
        y = lpf(y, .08); wet = np.zeros(len(y) + SR)
        for k, g in enumerate((1, .5, .3, .2, .12)): place(wet, y * g, k * 0.11)
        return wet * 0.8
    if kind == 'stairs':              # 一群人爬石階：好幾組腳步錯開，帶迴音
        y = np.zeros(int(SR * 5))
        for p in range(4):
            off = rng.uniform(0, .3); place(y, walk([off + k * .55 for k in range(8)], [.5 - p * .08] * 8, heavy=.5, scuff=.5, wet=.5), 0)
        return y * env(len(y), .5, 1)
    if kind == 'wallclock':            # 掛鐘報時：短、亮、帶彈簧聲，和鐘樓的大鐘分得開
        x = t(1.2); y = sum(a * np.sin(2 * np.pi * f * x) * np.exp(-x / dc) for f, a, dc in ((880, 1, .35), (1320, .5, .2), (2210, .25, .1)))
        y[:int(SR * .02)] += noise(.02) * .5
        return y * 0.35 * env(len(x), .002, .2)
    if kind in ('bellgood', 'bellbad', 'bellodd'):
        f0 = 196; d = 5 if kind != 'bellodd' else 1.6
        P = [(.5, .5, 4), (1, 1, 3), (1.19, .5, 2), (1.5, .4, 1.6), (2, .45, 1.2), (2.5, .25, .9), (3, .2, .6)]
        x = t(d); y = np.zeros(len(x))
        for r, a, dec in P:
            if kind == 'bellbad': r *= 1 + rng.uniform(-.04, .04); drift = 1 - 0.03 * x / d
            else: drift = 1
            y += a * np.sin(2 * np.pi * np.cumsum(f0 * r * np.ones(len(x)) * drift) / SR) * np.exp(-x / dec)
        if kind == 'bellbad': y += lpf(noise(d), .3) * np.exp(-x / .4) * .4
        return y * 0.3 * env(len(x), .003, .3)
    raise ValueError('不認得的 kind ' + kind)

def write(path, y):
    y = np.asarray(y, dtype=float); m = np.abs(y).max()
    if m > 0.95: y = y / m * 0.95
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((y * 32767).astype('<i2').tobytes())

def sha(path):
    with open(path, 'rb') as f: return hashlib.sha1(f.read()).hexdigest()[:16]

def main():
    # _placeholders.txt 每行「id 雜湊」：檔案內容還跟當初產生的一樣，才算佔位檔。
    # 組員用正式錄音覆蓋之後雜湊就不同，這支程式就不會再碰它（也不會刪它）。
    lst = json.loads(subprocess.check_output(['node', '-e', "console.log(JSON.stringify(require('./show/content').soundList()))"], cwd=ROOT))
    os.makedirs(OUT, exist_ok=True)
    marker = os.path.join(OUT, '_placeholders.txt')
    ph = {}
    if os.path.exists(marker):
        for ln in open(marker, encoding='utf-8'):
            a = ln.split()
            if len(a) == 2: ph[a[0]] = a[1]
    def is_placeholder(i):
        f = os.path.join(OUT, i + '.wav')
        return i in ph and os.path.exists(f) and sha(f) == ph[i]
    # --only id1,id2：只重做這幾個（例如改了台詞文字，打字聲要跟著變長變短）；正式錄音照樣不碰
    only = next((a.split('=', 1)[1] if '=' in a else sys.argv[sys.argv.index(a) + 1] for a in sys.argv[1:] if a.startswith('--only')), None)
    if only:
        only = set(only.split(','))
        bad = only - {s['id'] for s in lst}
        if bad: raise SystemExit('沒有這些聲音：' + '、'.join(sorted(bad)))
        if not sfx_v2 and any(s['type'] != 'line' for s in lst if s['id'] in only): raise SystemExit('音效要第二版（scipy）才能重做；台詞的打字聲不用')
        lst = [s for s in lst if s['id'] in only]
    made = 0; real = []
    for s in lst:
        p = os.path.join(OUT, s['id'] + '.wav')
        if os.path.exists(p) and not is_placeholder(s['id']):
            real.append(s['id']); ph.pop(s['id'], None)
            try:
                with wave.open(p) as w:
                    if w.getframerate() != SR or w.getnchannels() != 1:
                        print(f'!! {s["id"]}.wav 是 {w.getframerate()} Hz、{w.getnchannels()} 聲道：請轉成 {SR} Hz 單聲道（PD 的 readsf~ 不會轉換，音高會跑掉）')
            except Exception as e:
                print(f'!! {s["id"]}.wav 讀不了（{e}）：請存成 16 或 24 bit 的 WAV')
            continue                                   # 正式音檔，不覆蓋
        if s['type'] == 'line': y = typewriter(s['type_'], s['who'])
        else:
            y = sfx_v2.make(s['id']) if sfx_v2 else None     # 第二版有這個音效就用第二版
            if y is None: y = gen(s['kind'])
        write(p, y); ph[s['id']] = sha(p); made += 1
        open(marker, 'w', encoding='utf-8', newline='\n').write(''.join(f'{k} {v}\n' for k, v in sorted(ph.items())))   # 每做一個就記一次，中途當掉也不會把佔位檔當成正式錄音
    if only: return print(f'重做 {made} 個：' + '、'.join(sorted(only)))
    ids = {x['id'] for x in lst}
    for old in sorted(set(ph) - ids):                  # 內容裡拿掉的佔位檔一起刪掉（正式錄音不刪）
        if is_placeholder(old): os.remove(os.path.join(OUT, old + '.wav')); print('刪除不再使用的佔位檔', old)
        ph.pop(old, None)
    open(marker, 'w', encoding='utf-8', newline='\n').write(''.join(f'{k} {v}\n' for k, v in sorted(ph.items())))
    print(f'產生 {made} 個佔位音檔；正式錄音 {len(real)} 個；共 {len(lst)} 個聲音。')

if __name__ == '__main__':
    main()

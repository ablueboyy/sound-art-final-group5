#!/usr/bin/env python3
"""午夜鬼堡：音效第二版（物理模型合成）。

第一版的佔位音效大多是正弦波、方波加移動平均濾波，聽起來像電子音。
這一版照每個聲音「真的是怎麼發出來的」去合成：
  - 門軸、長椅的吱嘎：黏滑摩擦（stick-slip），一連串滑動脈衝打進木頭和鉸鏈的共振
  - 鐵鏈、磚塊、腳步、敲牆：噪音撞擊打進物體的共振模態（modal synthesis）
  - 尖叫、笑、哭、喘氣、低吼：聲帶脈衝＋口腔共振峰（formant），加上抖動、粗糙度和氣音
  - 火、電話雜訊、風：有顏色的噪音，用隨機事件和慢速調變做出紋理
  - 背景音樂：用環狀緩衝區合成，頭尾天生接得起來，可以無縫循環

用法：make_sounds.py 會先問這裡（依音檔 id），這裡沒有的才用第一版。
每個聲音用自己 id 當亂數種子，改一個不會影響其他的。
"""
import zlib
import numpy as np
from scipy import signal as ss
from scipy.ndimage import maximum_filter1d

SR = 48000


# =====================================================================
# 基本工具
# =====================================================================
class R:
    """每個聲音自己的亂數產生器。"""
    def __init__(self, name):
        self.g = np.random.default_rng(zlib.crc32(name.encode()))
    def u(self, a=0.0, b=1.0, n=None): return self.g.uniform(a, b, n)
    def n(self, size): return self.g.standard_normal(int(size))
    def choice(self, a): return a[self.g.integers(len(a))]


def ns(d): return int(round(SR * d))
def T(d): return np.arange(ns(d)) / SR
def z(d): return np.zeros(ns(d))


def place(dst, src, at, gain=1.0):
    i = int(round(at * SR))
    if i < 0: src = src[-i:]; i = 0
    j = min(len(dst), i + len(src))
    if j > i: dst[i:j] += src[:j - i] * gain
    return dst


def place_wrap(dst, src, at, gain=1.0):
    """環狀放置：超出結尾的部分繞回開頭（無縫循環用）。"""
    L = len(dst); i = int(round(at * SR)) % L
    k = 0
    while k < len(src):
        m = min(L - i, len(src) - k)
        dst[i:i + m] += src[k:k + m] * gain
        k += m; i = 0
    return dst


def _sos(kind, f, order=2):
    nyq = SR / 2
    if kind in ('low', 'high'): f = min(max(f, 5), nyq * 0.95)
    else: f = [max(f[0], 5), min(f[1], nyq * 0.95)]
    return ss.butter(order, f, kind, fs=SR, output='sos')


def lp(x, f, order=2): return ss.sosfilt(_sos('low', f, order), x)
def hp(x, f, order=2): return ss.sosfilt(_sos('high', f, order), x)
def bp(x, f1, f2, order=2): return ss.sosfilt(_sos('band', (f1, f2), order), x)


def lp_var(x, fc, block=256):
    """截止頻率隨時間變的一階低通（fc 是每個樣本的陣列）。用來做「越來越近／越來越悶」。"""
    y = np.empty_like(x); s = 0.0
    fc = np.broadcast_to(fc, x.shape)
    for i in range(0, len(x), block):
        a = np.exp(-2 * np.pi * float(fc[i]) / SR)
        seg, zi = ss.lfilter([1 - a], [1, -a], x[i:i + block], zi=[s])
        y[i:i + block] = seg; s = zi[0]
    return y


def muffle(x, fc):
    """隔著門、牆：二階、隨時間變的低通。"""
    return lp_var(lp_var(x, fc), fc)


def curve(points, d, smooth=0.0):
    """折線包絡：points=[(秒, 值), ...]，可選平滑（秒）。"""
    tt = T(d); p = np.array(points, dtype=float)
    y = np.interp(tt, p[:, 0], p[:, 1])
    if smooth > 0: y = ss.filtfilt(*ss.butter(1, 1 / smooth, fs=SR), y)
    return y


def adsr(n, a=0.005, r=0.05):
    e = np.ones(n); A = min(n, max(1, ns(a))); Rr = min(n, max(1, ns(r)))
    e[:A] *= np.linspace(0, 1, A); e[-Rr:] *= np.linspace(1, 0, Rr) ** 1.5
    return e


def expdec(d, tau, a=0.0005):
    x = T(d); e = np.exp(-x / tau); A = max(1, ns(a)); e[:A] *= np.linspace(0, 1, A); return e


def slow_noise(r, d, rate, lo=0.0, hi=1.0):
    """很慢的隨機曲線（每秒大約變 rate 次），值在 lo～hi。"""
    k = max(4, int(d * rate) + 4)
    pts = r.u(0, 1, k)
    xs = np.linspace(0, d, k)
    y = np.interp(T(d), xs, pts)
    y = ss.filtfilt(*ss.butter(1, max(rate, .05), fs=SR), y)
    y = (y - y.min()) / (np.ptp(y) + 1e-9)
    return lo + (hi - lo) * y


def pink(r, d):
    """粉紅噪音（-3 dB/八度），用頻域塑形。"""
    n = ns(d); X = np.fft.rfft(r.n(n)); f = np.fft.rfftfreq(n, 1 / SR); f[0] = f[1]
    return _unit(np.fft.irfft(X / np.sqrt(f), n))


def brown(r, d):
    n = ns(d); X = np.fft.rfft(r.n(n)); f = np.fft.rfftfreq(n, 1 / SR); f[0] = f[1]
    return _unit(np.fft.irfft(X / f, n))


def colored_loop(r, n, shape):
    """長度剛好 n 的「環狀」有色噪音：頭尾天生相接。shape(f) 給頻率響應。"""
    X = np.fft.rfft(r.n(n)); f = np.fft.rfftfreq(n, 1 / SR); f[0] = f[1]
    return _unit(np.fft.irfft(X * shape(f), n))


def _unit(x): return x / (np.sqrt(np.mean(x ** 2)) + 1e-12)


def modal_ir(r, modes, d, spread=0.0):
    """模態脈衝響應：modes=[(頻率, 衰減時間常數秒, 振幅), ...]；spread＝每次頻率隨機偏移比例。"""
    x = T(d); y = np.zeros(len(x))
    for f, tau, a in modes:
        f = f * (1 + r.u(-spread, spread)) if spread else f
        if f >= SR * 0.45: continue
        y += a * np.sin(2 * np.pi * f * x + r.u(0, 6.283)) * np.exp(-x / tau)
    return y


def conv(x, h): return ss.fftconvolve(x, h)[:len(x) + len(h) - 1]


def resonators(x, modes):
    """把任意激發（例如一串摩擦脈衝）送進一組共振器。modes=[(頻率, 時間常數, 振幅)]。"""
    y = np.zeros(len(x))
    for f, tau, a in modes:
        if f >= SR * 0.45: continue
        rr = np.exp(-1 / (tau * SR)); w = 2 * np.pi * f / SR
        y += a * ss.lfilter([np.sin(w)], [1, -2 * rr * np.cos(w), rr * rr], x)
    return y


def burst(r, d, tau=None, color=None):
    """撞擊用的噪音短脈衝。"""
    e = r.n(ns(d)) * (expdec(d, tau or d / 4))
    if color: e = bp(e, *color) if isinstance(color, tuple) else lp(e, color)
    return e


def fade(y, a=0.003, rel=0.02):
    return y * adsr(len(y), a, rel)


# ---------- 響度：讓每個音效的大聲程度一致 ----------
def st_max_db(y, win=0.4):
    k = ns(win)
    if len(y) <= k: return 20 * np.log10(np.sqrt(np.mean(y ** 2)) + 1e-12)
    c = np.concatenate([[0.0], np.cumsum(y ** 2)])
    p = (c[k:] - c[:-k]) / k                       # 滑動平均（用累加和，長檔案也很快）
    return 10 * np.log10(max(p.max(), 0) + 1e-12)


def limit(y, thr=0.89, look=0.002, rel=0.06):
    """簡單的前瞻限幅：峰值不超過 thr，不會硬切（避免破音）。"""
    a = np.abs(y)
    if a.max() <= thr: return y
    env = maximum_filter1d(a, size=ns(look) * 2 + 1)
    g = np.minimum(1.0, thr / (env + 1e-12))
    # 平滑增益：快速下壓、慢慢回來
    k = ns(rel); c = np.concatenate([[0.0], np.cumsum(np.pad(g, (k // 2, k - k // 2), mode='edge'))])
    sm = (c[k:] - c[:-k])[:len(g)] / k
    g = np.minimum(g, sm)
    g = maximum_filter1d(-g, size=ns(look) * 2 + 1) * -1
    return y * g


def loud(y, db):
    """把「最大 0.4 秒平均響度」調到 db（dBFS），再限幅到 -1 dBFS。
    響度只算 100 Hz 以上（耳機、筆電喇叭聽得到的部分），太低的超低頻不會把整體音量「騙」小。"""
    y = np.asarray(y, float)
    y = hp(y, 35, 2)
    y = y * 10 ** ((db - st_max_db(hp(y, 100, 2))) / 20)
    y = limit(y, 0.89)
    return np.clip(y, -0.95, 0.95)


def trim(y, thr_db=-60, tail=0.05):
    """去掉頭尾過長的空白（清單要求頭尾不要留太多空白）。"""
    a = np.abs(y); thr = a.max() * 10 ** (thr_db / 20)
    idx = np.where(a > thr)[0]
    if not len(idx): return y
    s = max(0, idx[0] - ns(0.002)); e = min(len(y), idx[-1] + ns(tail))
    out = y[s:e].copy(); out[-ns(min(tail, 0.02)):] *= np.linspace(1, 0, ns(min(tail, 0.02)))
    return out


def room(r, x, size=1.0, wet=0.25, rt=0.5, damp=4000):
    """小房間的殘響（只在清單要求「有迴音」「遠處」時用）。"""
    n = ns(rt * 1.4 + 0.05); xs = np.arange(n) / SR
    ir = r.n(n) * np.exp(-6.9 * xs / rt)
    ir = lp(ir, damp)
    for d, g in ((.011, .6), (.017, .5), (.023, .45), (.031, .35), (.043, .3), (.059, .22)):
        i = ns(d * size)
        if i < n: ir[i] += g * 4 * (1 if r.u() > .5 else -1)
    ir[:ns(0.006 * size)] = 0
    ir = ir / (np.sqrt(np.sum(ir ** 2)) + 1e-9)
    w = conv(x, ir)
    out = np.zeros(len(w)); out[:len(x)] = x
    return out * (1 - wet * 0.3) + w * wet


# =====================================================================
# 摩擦：黏滑（門軸、長椅、地板）
# =====================================================================
def stickslip(r, rate, amp, jitter=0.04, jit_bw=15.0, avar=0.15):
    """rate、amp：每個樣本的滑動頻率（Hz）和力道。回傳一串滑動脈衝。
    jitter 小，音高才聽得出來（吱——呀——）；jitter 大就變成一顆顆的「嘎嘎嘎」。"""
    n = len(rate)
    j = lp(r.n(n), jit_bw) ; j = j / (np.std(j) + 1e-9)
    ph = np.cumsum(np.maximum(rate, 0) * (1 + jitter * j)) / SR
    k = np.floor(ph)
    idx = np.where(np.diff(k) > 0)[0] + 1
    p = np.zeros(n)
    p[idx] = amp[idx] * (1 - avar + avar * r.u(0, 1, len(idx)))
    return p


# =====================================================================
# 人聲：聲帶脈衝 ＋ 共振峰
# =====================================================================
VOWEL = {   # (F1..F5), (B1..B5)
    'a_f':  ((950, 1500, 2850, 3900, 4900), (110, 130, 180, 260, 320)),   # 女聲「啊」（尖叫）
    'ae_f': ((1050, 1750, 2900, 3950, 4950), (130, 150, 200, 280, 340)),
    'u_f':  ((480, 1050, 2650, 3700, 4700), (80, 100, 160, 240, 300)),    # 女聲「嗚」（哭）
    'cry_f': ((620, 1150, 2750, 3800, 4800), (110, 140, 200, 280, 340)),  # 女聲哭到嘴半開的「嗚啊」，帶一點鼻音
    'e_m':  ((520, 1450, 2450, 3400, 4300), (70, 90, 130, 190, 230)),     # 男聲「呃／嘿」（笑）
    'a_m':  ((700, 1200, 2500, 3400, 4300), (80, 100, 140, 200, 240)),
    'm_m':  ((270, 1050, 2300, 3200, 4100), (60, 200, 200, 250, 280)),    # 閉嘴「嗯」
    'o_m':  ((500, 850, 2400, 3300, 4200), (70, 90, 140, 200, 240)),
    'ae_m': ((660, 1720, 2410, 3400, 4300), (80, 100, 140, 200, 240)),   # 男聲「欸／嘿」（笑到嘴角咧開）
    'breath': ((600, 1300, 2500, 3500, 4500), (200, 250, 300, 350, 400)),
    'beast': ((260, 620, 1250, 2100, 2900), (90, 120, 180, 240, 300)),    # 大型動物：聲道比人長很多
}


def formant_filter(x, F, B, block=240):
    """串聯共振峰濾波；F、B 可以是固定值或每個樣本的陣列（會隨時間改變）。"""
    n = len(x)
    F = [np.broadcast_to(np.asarray(f, float), (n,)) for f in F]
    B = [np.broadcast_to(np.asarray(b, float), (n,)) for b in B]
    y = x.copy()
    for f, b in zip(F, B):
        out = np.empty(n); zi = np.zeros(2)
        for i in range(0, n, block):
            fi = min(float(f[i]), SR * 0.45); bi = float(b[i])
            rr = np.exp(-np.pi * bi / SR); w = 2 * np.pi * fi / SR
            a = [1, -2 * rr * np.cos(w), rr * rr]; g = a[0] + a[1] + a[2]
            seg, zi = ss.lfilter([g], a, y[i:i + block], zi=zi)
            out[i:i + block] = seg
        y = out
    return y


def glottal(r, f0, amp, oq=0.6, jitter=0.01, shimmer=0.05, breath=0.15,
            rough=0.0, rough_hz=70.0, sub=0.0, tilt=0.0):
    """聲帶：f0、amp 是每個樣本的陣列。
    jitter／shimmer：音高、音量的微小抖動；rough：粗糙度（尖叫的關鍵）；sub：次諧波（破音、低吼）；
    breath：氣音比例；tilt：越大越暗。"""
    n = len(f0)
    jit = lp(r.n(n), 30); jit /= (np.std(jit) + 1e-9)
    f = f0 * (1 + jitter * jit)
    ph = np.cumsum(f) / SR
    p = ph % 1.0
    Tp = oq * 0.68; Tn = oq * 0.32
    g = np.where(p < Tp, 0.5 * (1 - np.cos(np.pi * p / Tp)),
                 np.where(p < Tp + Tn, np.cos(np.pi * (p - Tp) / (2 * Tn)), 0.0))
    d = np.diff(g, prepend=0) * SR / (f + 1)          # 聲門流的微分（嘴唇輻射）
    sh = lp(r.n(n), 25); sh /= (np.std(sh) + 1e-9)
    a = amp * (1 + shimmer * sh)
    if sub:                                           # 次諧波：每隔一個週期大小聲不同
        a = a * (1 + sub * np.where(np.floor(ph) % 2 == 0, 1, -1))
    if rough:
        a = a * (1 + rough * np.sin(2 * np.pi * np.cumsum(rough_hz * (1 + 0.2 * jit)) / SR))
    v = d * a
    asp = hp(r.n(n), 700) * (0.35 + g) * amp * breath * 6
    y = v + asp
    if tilt: y = lp(y, 5000 / (1 + tilt), 1) * 0.7 + y * 0.3
    return y


def voice(r, d, f0_pts, amp_pts, vowel, breath=0.15, jitter=0.012, shimmer=0.06,
          rough=0.0, rough_hz=70, sub=0.0, oq=0.6, fscale=1.0, fmove=None, bw_scale=1.0, tilt=0.0):
    f0 = curve(f0_pts, d); amp = curve(amp_pts, d)
    src = glottal(r, f0, amp, oq, jitter, shimmer, breath, rough, rough_hz, sub, tilt)
    F, B = VOWEL[vowel]
    F = [np.full(len(src), f * fscale) for f in F]
    if fmove is not None: F = [f * fmove for f in F]
    B = [b * bw_scale for b in B]
    return formant_filter(src, F, B)


def breath_noise(r, d, amp_pts, vowel='breath', inhale=False, rasp=0.0, f0=100.0, fscale=1.0):
    """呼吸：噪音經過口腔共振峰。吸氣比較高、比較細；rasp 是喉嚨的沙啞（夾一點聲帶震動）。"""
    n = ns(d); amp = curve(amp_pts, d)
    src = r.n(n) * amp
    src = hp(src, 1100 if inhale else 350)
    if rasp:
        src = src + glottal(r, np.full(n, f0), amp * rasp, 0.5, 0.08, 0.3, 0.6, sub=0.4) * 0.6
    F, B = VOWEL[vowel]
    y = formant_filter(src, [f * fscale * (1.25 if inhale else 1) for f in F], [b * 1.6 for b in B])
    turb = bp(src, 1800, 7500) * (0.5 if inhale else 0.3)          # 氣流擦過牙齒、嘴唇的高頻嘶聲
    return y + turb


# =====================================================================
# 撞擊類：腳步、敲牆、鐵鏈、磚塊、木頭
# =====================================================================
# 第一版的撞擊是「幾個正弦模態」：聽起來空心、像木魚，重量又都在聽不到的超低頻。
# 現在改成：密實的噪音本體（80～500 Hz，耳機聽得到的重量）＋往下掉音高的「轟」＋中頻的碎裂＋輕微飽和，
# 所以聽起來是實心、有份量的東西撞上去。
def pk(x): return x / (np.abs(x).max() + 1e-12)


def sat(x, drive=2.0):
    """柔和飽和：讓低頻長出聽得到的泛音，聲音更密、更實。"""
    m = np.abs(x).max() + 1e-12
    return np.tanh(x / m * drive) / np.tanh(drive) * m


def boom(r, f0=60.0, drop=2.0, d=0.6, tau=0.18, bend=0.03):
    """「轟／咚」：音高往下掉的低頻（像大鼓被重擊），給撞擊重量。"""
    x = T(d); f = f0 * (1 + (drop - 1) * np.exp(-x / bend))
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x / tau)
    a = ns(0.0015); y[:a] *= np.linspace(0, 1, a)
    return y


def body(r, d, lo, hi, tau, order=2):
    """撞擊的本體：衰減的噪音經過帶通。很多頻率一起響，所以是實心的，不會像木魚一樣空。"""
    x = r.n(ns(d)) * expdec(d, tau, 0.0006)
    return bp(x, lo, hi, order)


def impact(r, weight=1.0, f0=60, drop=2.2, tau_sub=0.2, tau_low=0.12, tau_mid=0.04, low=(70, 450),
           mid=(350, 2500), mid_g=0.6, crack=0.35, d=1.0, drive=2.5):
    """一記重擊＝轟（往下掉的低頻）＋低頻本體＋中頻碎裂＋瞬間的喀。weight 越大越重。"""
    y = z(d)
    place(y, pk(boom(r, f0, drop, d, tau_sub)) * 0.7 * weight, 0)
    place(y, pk(body(r, d, low[0], low[1], tau_low)) * 1.0 * weight, 0)
    place(y, pk(body(r, min(d, 0.6), mid[0], mid[1], tau_mid)) * mid_g, 0.0008)
    place(y, pk(hp(burst(r, 0.004, 0.0008), 1500)) * crack, 0)
    return sat(y, drive) * adsr(len(y), 0.0001, d * 0.3)         # 結尾淡出，不會在緩衝區尾巴「喀」一聲

def step_stone(r, g=1.0, heavy=0.5, scuff=0.3, toe=True, shoe='hard'):
    """一步硬底鞋踩在石板上：鞋跟「咚喀」（體重的悶響＋鞋跟的硬聲）→ 70～100 毫秒後前腳掌輕一點的一下 → 一點點鞋底摩擦。"""
    y = z(0.45)
    bright = 1.0 if shoe == 'hard' else 0.35
    def strike(gain, sharp):
        d = 0.16
        h = pk(body(r, d, 60, 650, 0.014 + 0.014 * heavy)) * 1.0
        h += pk(boom(r, 100 - 30 * heavy, 1.5, d, 0.02 + 0.015 * heavy)) * 0.75 * (0.4 + heavy)
        c = pk(bp(r.n(ns(0.012)) * expdec(0.012, 0.0025), 1300, 6000)) * 0.9 * sharp     # 鞋跟敲到石頭的「喀」
        c += pk(body(r, 0.012, 700, 1800, 0.004)) * 0.5 * sharp                             # 石板的「搭」
        h[:len(c)] += c
        return sat(h, 1.5) * adsr(len(h), 0.0001, d * 0.3) * gain
    place(y, strike(1.0, bright), 0)
    if toe: place(y, strike(0.4, bright * 0.6), r.u(0.075, 0.105))
    if scuff > 0:
        sc = pk(bp(r.n(ns(0.09)), 1200, 6000)) * np.hanning(ns(0.09)) * 0.12 * scuff
        place(y, sc, r.u(0.04, 0.08))
    return y * g


def step_beast(r, g=1.0, claws=True):
    """門外那東西的一步：很重、肉墊落地的悶響＋爪子刮到石頭。"""
    y = z(0.35)
    th = conv(lp(burst(r, 0.03, 0.008), 700), modal_ir(r, [(55, 0.06, 1), (110, 0.04, .7), (240, 0.02, .4)], 0.25))
    place(y, th, 0)
    place(y, lp(burst(r, 0.02, 0.006), 1800) * 0.5, 0.004)
    if claws:
        for k in range(r.g.integers(2, 4)):
            c = hp(burst(r, 0.0025, 0.0006), 3000) * r.u(.15, .3)
            place(y, c, 0.01 + k * r.u(0.012, 0.03))
        place(y, bp(r.n(ns(0.06)), 2500, 8000) * np.hanning(ns(0.06)) * 0.06, 0.03)
    return y * g


def knock_wall(r, g=1.0, heavy=0.5):
    """拳頭隔著厚磚牆捶：只剩低沉、實心的「咚」（高頻都被牆吃掉了），重的那幾下更低、更長。"""
    d = 0.4
    y = pk(boom(r, r.u(68, 80) + (1 - heavy) * 18, 1.8, d, 0.05 + 0.05 * heavy)) * 1.0
    y = y + pk(body(r, d, 50, 420, 0.035 + 0.035 * heavy)) * 1.0
    place(y, pk(body(r, 0.1, 300, 1000, 0.012)) * 0.22 * (1.3 - heavy), 0)   # 拳頭的硬度，大部分被牆吸掉
    y = lp(sat(y, 2.2), 1100, 2) * adsr(len(y), 0.0001, d * 0.35)
    return y * g


def iron_modes(r, n=26, lo=300.0, hi=5200.0, tau_lo=0.14, tau_hi=0.018, size=1.0):
    """粗鐵件的共振：很多個不成比例的頻率擠在一起（所以是「鏗」的金屬聲，不是空心的單音）。低的響比較久。"""
    f = np.exp(r.u(np.log(lo / size), np.log(hi / size), n))
    w = (np.log(f) - np.log(lo / size)) / (np.log(hi / size) - np.log(lo / size))
    tau = tau_lo * (tau_hi / tau_lo) ** w * r.u(0.7, 1.3, n)
    a = r.u(0.4, 1.0, n) / (1 + 0.6 * w)
    return list(zip(f, tau, a))


def link_clink(r, g=1.0, size=1.0):
    """一節粗重的鐵鏈撞到別的鏈節或地面：實心、沉的「喀鏘」。
    鐵鏈的鏈節互相咬著，一碰就被壓住，所以金屬聲很短、不會一直「嗡」（一直響的那種才會像空心的管子）；
    一次碰撞其實是兩三個接觸點連在一起，再加上鐵很重砸下去的悶響。"""
    y = z(0.16)
    for c in range(int(r.g.integers(2, 4))):
        at = 0.0 if c == 0 else c * r.u(0.004, 0.016)
        ring = pk(conv(burst(r, 0.0015, 0.0004), modal_ir(r, iron_modes(r, 30, 500, 7000, 0.035, 0.008, size), 0.1)))
        hit = pk(body(r, 0.06, 250, 4500, 0.007))             # 金屬撞金屬的密實本體
        mass = pk(body(r, 0.09, 70, 600, 0.016))              # 鐵的重量
        e = ring * 0.6; place(e, hit * 0.6, 0); place(e, mass * 0.8, 0)
        place(y, e * (1.0 if c == 0 else r.u(0.3, 0.6)), at)
    y = sat(y, 2.4) * adsr(len(y), 0.0001, 0.04)
    return y * g


CHAIN_STYLE = {   # 鐵鏈的幾種做法。CHAIN 是現在用的那一種（地窖的代表聲音和「砸開左牆」的鐵鏈落地都用它）
    'A': dict(lo=420, hi=4500, tau=0.07, thud=0.4, rate=11, chatter=(1, 3), grind=0.5),   # 粗重的鐵鏈：實心的「鏗噹」
    'B': dict(lo=320, hi=3200, tau=0.05, thud=0.6, rate=8, chatter=(1, 2), grind=0.8),   # 更悶更重：像船錨的鐵鏈
    'C': dict(lo=550, hi=6000, tau=0.1, thud=0.3, rate=15, chatter=(2, 4), grind=0.4),    # 金屬味更重：亮一點、響久一點
    'D': dict(lo=170, hi=1600, tau=0.03, thud=1.1, rate=6, chatter=(1, 2), grind=1.0, f0=70, lp=1600, scr=0.45),  # 比 B 悶很多、重很多
    'E': dict(lo=130, hi=1100, tau=0.025, thud=1.4, rate=5, chatter=(1, 2), grind=1.2, f0=58, lp=1000, scr=0.3),  # 再更悶更重：幾乎只剩鐵的重量
}
# G：碰撞和 B 一模一樣（所以「砸開左牆」的鐵鏈落地不變），只是拖法不同——兩次又慢又長的拖行，碰撞更少、更重，刮地聲更大更長
CHAIN_STYLE['G'] = dict(CHAIN_STYLE['B'], rate=3.5, grind=1.0, slow=True, scrape=1.25)
CHAIN = 'G'


def heavy_clank(r, g=1.0, style='A', size=1.0):
    """一大節實心鐵鏈撞上另一節或石頭地：先是鐵的重量砸下去的「咚」，同時一聲短而實的金屬「鏗」，
    再跟著一兩下鏈節彈跳的「噹啦」。金屬聲響幾十毫秒就被壓住，所以是實心的，不像空管子。"""
    st = CHAIN_STYLE[style]
    y = z(0.3)
    modes = iron_modes(r, 14, st['lo'] / size, st['hi'] / size, st['tau'], st['tau'] * 0.2)
    n_hits = int(r.g.integers(st['chatter'][0], st['chatter'][1] + 1))
    for c in range(n_hits):
        at = 0.0 if c == 0 else c * r.u(0.012, 0.03)
        gc = 1.0 if c == 0 else r.u(0.25, 0.5)
        ring = pk(conv(burst(r, 0.002, 0.0005), modal_ir(r, [(f * r.u(.98, 1.02), t, a) for f, t, a in modes], 0.25)))
        crunch = pk(body(r, 0.03, 900, 6000, 0.004))
        e = ring * 1.0; place(e, crunch * 0.3, 0)
        place(y, e * gc, at)
    thud = impact(r, 1.0, f0=st.get('f0', 95) / size, drop=1.7, tau_sub=0.05, tau_low=0.045, tau_mid=0.015, low=(70, 600),
                  mid=(500, 2500), mid_g=0.3, crack=0.15, d=0.3, drive=2.0)
    place(y, thud * st['thud'], 0)
    y = sat(y, 1.8) * adsr(len(y), 0.0001, 0.08)
    if st.get('lp'): y = lp(y, st['lp'], 2)                       # 悶：高頻被吃掉
    return y * g



def scrape_stone(r, vel, bright=1.0, heavy=0.0, band=1.0, grind_band=None):
    """金屬在石頭上刮：表面一直卡住、滑開，每一下都讓鐵件「吱」地共振，所以聽得到刺耳的金屬刮地聲；
    再加上石頭被刮的沙沙聲。heavy：鐵很重時，底下還有低沉的磨地聲。vel 是每個樣本的速度（0～1）。"""
    n = len(vel)
    grains = np.zeros(n)
    rate = (2200 if heavy else 900) * vel
    ph = np.cumsum(rate * (1 + 0.3 * lp(r.n(n), 40) / 0.1)) / SR
    idx = np.where(np.diff(np.floor(ph)) > 0)[0]
    amp = np.minimum(r.g.pareto(2.5, len(idx)), 6) * vel[idx]          # 偶爾卡得特別大力
    grains[idx] = amp
    if heavy:
        metal = resonators(grains, iron_modes(r, 22, 900 * band, 7500 * band, 0.025, 0.006))   # 鐵被刮得「嘰」：很短，不會一直嗡
        grit = bp(grains + r.n(n) * 0.05 * vel, 2000 * band, 9000 * band)                       # 石頭的沙沙
        grind = (bp(brown(r, n / SR), *grind_band) if grind_band else lp(brown(r, n / SR), 300)) * vel   # 很重的東西磨過地面
        return pk(metal) * 1.0 + pk(grit) * 0.4 + pk(grind) * 0.6 * heavy
    f = 1.0
    g = resonators(grains, [(r.u(1800, 2400) * f, 0.004, 1), (r.u(3200, 3900) * f, 0.003, .8),
                            (r.u(5200, 6500) * f, 0.002, .5 * bright)])
    hiss = bp(r.n(n), 1500 * f, 7000 * f) * vel * 0.25
    return g + hiss


def brick_hit(r, g=1.0, size=1.0):
    """一塊磚砸在石頭地上：實心的「碰」（低頻本體）＋磚塊碎裂的中頻＋一點碎屑。"""
    d = 0.22
    y = pk(body(r, d, 60, 1300 / size, 0.024 * size)) * 1.0
    y += pk(boom(r, r.u(85, 130) / size, 1.6, d, 0.03 * size)) * 0.6
    c = pk(bp(burst(r, 0.004, 0.0009), 1200, 5000)) * 0.3
    y[:len(c)] += c
    return sat(y, 1.6) * adsr(len(y), 0.0001, d * 0.3) * g


def wood_knock(r, g=1.0, f=(180, 420, 760, 1300), taus=(0.04, 0.025, 0.015, 0.008), hollow=1.0):
    """實心的木頭撞擊：重擊的做法（低頻本體＋中頻）為主，再加一點點木頭的共振當個性。"""
    y = impact(r, 1.0, f0=f[0] * 0.6, drop=1.5, tau_sub=taus[0], tau_low=taus[0] * 0.9, tau_mid=taus[1],
               low=(60, f[1] * 1.6), mid=(f[1], f[3] * 2), mid_g=0.55, crack=0.25, d=0.35, drive=1.8)
    ex = lp(burst(r, 0.004, 0.001), 5000)
    wood = conv(ex, modal_ir(r, [(fi * r.u(.95, 1.05), t * hollow, a) for fi, t, a in zip(f, taus, (1, .8, .55, .35))], 0.2))
    place(y, pk(wood) * 0.25, 0)
    return y * g


# =====================================================================
# 共用的大聲音
# =====================================================================
def growl(r, d, base=58, swell=((0, 0), (0.25, 1), (0.8, 1), (1, 0)), snarl=0.5, close=1.0):
    """大型野獸的低吼：很低的聲帶、大量抖動和次諧波，聲道很長（共振峰很低），加上鼻息的噪音。"""
    pts = [(p * d, a) for p, a in swell]
    f0 = [(0, base * 0.9), (d * 0.3, base * 1.15), (d * 0.7, base * 1.05), (d, base * 0.85)]
    y = voice(r, d, f0, pts, 'beast', breath=0.6, jitter=0.12, shimmer=0.35, rough=0.6,
              rough_hz=27, sub=0.5, oq=0.75)
    noise = formant_filter(hp(r.n(ns(d)), 200) * curve(pts, d), *[[f * 1.1 for f in VOWEL['beast'][0]], [b * 2 for b in VOWEL['beast'][1]]])
    y = y + noise * snarl * 0.35
    y = lp(y, 2500 + 3000 * close)
    return y


def scream(r, d, peak_f0=980, start_f0=520, vowel='a_f', rough=0.45, crack_at=None, end_fall=0.35, breath=0.25):
    """女人的尖叫：起音快速往上衝，持續段帶顫抖和粗糙度，結尾破掉往下滑。"""
    f0 = [(0, start_f0), (0.12 * d, peak_f0 * 0.92), (0.35 * d, peak_f0), (0.7 * d, peak_f0 * 0.97),
          ((1 - end_fall * 0.5) * d, peak_f0 * 0.9), (d, peak_f0 * (0.55 if end_fall else 0.85))]
    amp = [(0, 0), (0.04 * d, 0.7), (0.15 * d, 1), (0.75 * d, 0.95), ((1 - end_fall * 0.4) * d, 0.7), (d, 0)]
    wander = lp(r.n(ns(d)), 7); wander /= (np.std(wander) + 1e-9)
    vib = 1 + 0.03 * wander * curve([(0, 0.3), (0.3 * d, 1), (d, 1)], d)
    f0c = curve(f0, d) * vib
    if crack_at is not None:                      # 破音：音高突然掉下去又拉回來
        c = curve([(0, 1), (crack_at * d - 0.02, 1), (crack_at * d, 0.72), (crack_at * d + 0.09, 0.75), (crack_at * d + 0.13, 1), (d, 1)], d)
        f0c = f0c * c
    ampc = curve(amp, d)
    src = glottal(r, f0c, ampc, oq=0.45, jitter=0.03, shimmer=0.15, breath=breath, rough=rough, rough_hz=r.u(55, 85), sub=0.15)
    F, B = VOWEL[vowel]
    # F1 跟著基頻往上（尖叫時嘴巴張很大），整體共振峰也跟著亮起來
    F1 = np.maximum(F[0], f0c * 1.05)
    Fs = [F1] + [np.full(len(src), f) * curve([(0, .95), (0.3 * d, 1.05), (d, 1.0)], d) for f in F[1:]]
    y = formant_filter(src, Fs, [b * 1.5 for b in B])
    y = y + hp(y, 2200) * 1.2                     # 尖叫很亮：高頻多一點
    ampw = lp(r.n(ns(d)), 4); ampw /= (np.std(ampw) + 1e-9)
    return y * (1 + 0.15 * ampw)


# =====================================================================
# 各個音效
# =====================================================================
SFX = {}
def sfx(name):
    def deco(fn): SFX[name] = fn; return fn
    return deco


# ---------- 優先：組長點名 ----------
@sfx('door_creak')
def door_creak(r):
    """老木門打開：先是門閂「喀」一聲，然後門軸黏滑摩擦，吱——呀——，音高跟著開門的速度走。"""
    d = 1.95
    y = z(d)
    # 門閂：金屬喀啦＋木頭一下
    latch = conv(burst(r, 0.002, 0.0005), modal_ir(r, [(2350, 0.02, 1), (3720, 0.014, .7), (5300, 0.009, .4), (310, 0.02, .5)], 0.1))
    place(y, latch * 0.5, 0.0)
    place(y, latch * 0.25, 0.07)
    # 開門速度 → 滑動頻率（Hz）；慢的時候是一顆顆的「喀喀」，快的時候連成吱——
    rate = curve([(0, 0), (0.12, 0), (0.2, 18), (0.35, 45), (0.55, 140), (0.75, 310), (0.95, 380),
                  (1.1, 260), (1.25, 420), (1.45, 330), (1.62, 150), (1.75, 40), (1.85, 0), (d, 0)], d, 0.03)
    wob = 1 + 0.08 * np.sin(2 * np.pi * np.cumsum(curve([(0, 3), (d, 7)], d)) / SR)
    amp = curve([(0, 0), (0.15, 0), (0.25, .5), (0.6, .8), (0.9, 1), (1.3, .95), (1.6, .7), (1.8, .2), (d, 0)], d, 0.02)
    p = stickslip(r, rate * wob, amp, jitter=0.035, jit_bw=12, avar=0.12)
    # 慢速段（一顆顆的喀）抖動大一點
    p2 = stickslip(r, np.where(rate < 60, rate, 0), amp, jitter=0.25, jit_bw=30, avar=0.5)
    p = np.where(rate < 60, p2, p)
    wood = [(185, .009, .6), (340, .008, .8), (560, .007, 1), (830, .006, 1), (1180, .005, .8),
            (1650, .004, .55), (2400, .003, .35)]
    hinge = [(1380, .012, .45), (2760, .009, .3), (4150, .006, .15)]
    y += resonators(p, wood) + resonators(p, hinge)
    y = hp(y, 110)
    # 門很重：底下一點點空氣和木頭的低鳴
    y += lp(r.n(ns(d)), 180) * amp * 0.02
    return loud(trim(y), -16)


@sfx('ev_chapel')
def pew_creak(r):
    """有人在舊木長椅上挪動：木頭對木頭的低沉吱嘎（滑動慢，聽起來是一顆顆的「嘎嘎嘎」），最後輕輕一聲木頭碰撞。"""
    d = 1.7
    y = z(d)
    rate = curve([(0, 0), (0.05, 22), (0.2, 55), (0.42, 95), (0.6, 70), (0.72, 25), (0.8, 0),
                  (0.95, 0), (1.0, 30), (1.15, 120), (1.3, 80), (1.42, 0), (d, 0)], d, 0.025)
    amp = curve([(0, 0), (0.06, .6), (0.4, 1), (0.7, .7), (0.8, 0), (0.98, 0), (1.05, .5), (1.2, .7), (1.42, 0), (d, 0)], d, 0.02)
    p = stickslip(r, rate, amp, jitter=0.12, jit_bw=20, avar=0.35)
    plank = [(118, .02, .8), (205, .016, 1), (330, .012, .9), (490, .009, .7), (720, .007, .5),
             (1050, .005, .35), (1600, .004, .2)]
    y += resonators(p, plank)
    place(y, wood_knock(r, 0.18, (150, 330, 610, 1100), (0.05, 0.03, 0.02, 0.01)), 1.44)
    y = hp(y, 70)
    return loud(trim(y), -18)


def chain_drag_style(r, style='A'):
    """一條又粗又重的鐵鏈在石頭地上被慢慢拖（一般三下；slow 的做法是兩次又慢又長的拖行）。每拉一下，整串先被扯直「鏗噹」一聲（最大聲、最清楚），
    接著一節一節實心的金屬碰撞（不是一堆細碎的喀喀），底下是鐵刮過石頭和低沉的磨地聲；停下來時鏈子重重落回地面。"""
    st = CHAIN_STYLE[style]
    slow = st.get('slow', False)
    d = 3.5 if slow else 3.4
    y = z(d)
    tt = np.arange(ns(d)) / SR
    if slow:     # 兩次又慢又長的拖行：被扯直之後一路拖過去，中間會卡一下、頓一下
        vel = curve([(0, 0), (0.12, .5), (0.5, .7), (0.9, .55), (1.25, .65), (1.55, .2), (1.7, 0), (1.85, 0),
                     (1.98, .55), (2.4, .75), (2.8, .5), (3.15, .6), (3.38, .08), (d, 0)], d, 0.06)
        taut, stops = (0.0, 1.86), (1.66, 3.36)
    else:
        vel = curve([(0, 0), (0.1, .8), (0.6, .55), (0.95, .05), (1.15, 0), (1.25, .9), (1.75, .6),
                     (2.1, .05), (2.25, 0), (2.35, 1), (2.9, .7), (3.25, .1), (d, 0)], d, 0.04)
        taut, stops = (0.0, 1.22, 2.32), (1.02, 2.15, 3.28)
    scr = scrape_stone(r, vel, heavy=st['grind'], band=st.get('scr', 1.0), grind_band=(150, 700) if slow else None)
    if slow:     # 鐵鏈被拖的頓挫：一下卡住、一下滑開
        scr = scr * (0.55 + 0.45 * slow_noise(r, d, 6))
    y += scr * st.get('scrape', 0.35)
    for at in taut:                                               # 扯直：最重的一下，兩三節一起撞
        place(y, heavy_clank(r, 1.0, style, r.u(1.0, 1.15)), at)
        place(y, heavy_clank(r, 0.6, style, r.u(1.0, 1.2)), at + r.u(0.03, 0.06))
    t = 0.12
    while t < d - 0.2:                                            # 拖的時候：一節一節撞過去，速度越快撞越多
        v = np.interp(t, tt, vel)
        t += r.g.exponential(1 / (1.5 + st['rate'] * v))
        if t >= d - 0.15: break
        v = np.interp(t, tt, vel)
        if v > 0.08: place(y, heavy_clank(r, (0.25 + 0.6 * v) * r.u(0.6, 1.0), style, r.u(0.95, 1.25)), t)
    for at in stops:                                              # 停下：鏈子重重落回地面
        place(y, heavy_clank(r, 0.7, style, 1.1), at)
    if st.get('lp'): y = lp(y, st['lp'] * 1.3, 2)
    y = room(r, y, size=1.2, wet=0.18, rt=0.8, damp=2500)
    y = y[:ns(d)] * adsr(ns(d), 0.001, 0.15)
    return loud(y, -13)


@sfx('rep_cellar')
def chain_drag(r):
    """走進地窖的代表聲音：沉重鐵鏈被拖（做法見 CHAIN_STYLE，現在用 CHAIN）。"""
    return chain_drag_style(r, CHAIN)


def chain_drop(r, d=1.1, style=None):
    """一段鐵鏈掉到地上：先一聲重重的「噹啷」，一串鏈節擠著砸下去，然後幾聲零星的落定。"""
    style = style or CHAIN
    y = z(d)
    place(y, heavy_clank(r, 1.0, style, 1.05), 0)
    t = 0.03
    while t < 0.45:
        g = np.exp(-t / 0.18)
        place(y, heavy_clank(r, r.u(.35, .8) * (0.3 + g), style, r.u(1.0, 1.3)), t)
        t += r.g.exponential(1 / (35 * g + 6))
    for at in (0.55, 0.72, 0.93):
        place(y, heavy_clank(r, r.u(.15, .3), style, 1.2), at + r.u(-.03, .03))
    place(y, scrape_stone(r, curve([(0, .6), (0.4, 0.2), (0.6, 0)], d), heavy=0.5) * 0.15, 0)
    return y


def wall_collapse(r, d, big=1.0):
    """砸開磚牆：先一記很重的「轟」，牆整面垮下來的低頻隆隆聲，磚塊一塊塊實心地砸在地上，最後碎石和灰塵。"""
    y = z(d)
    place(y, impact(r, 1.0 * big, f0=60, drop=2.5, tau_sub=.3, tau_low=.28, tau_mid=.06, low=(60, 500),
                    mid=(250, 2800), mid_g=.8, crack=.5, d=1.2, drive=2.6), 0)
    rd = 1.8
    env = curve([(0, 0), (0.08, .6), (0.35, 1), (0.9, .55), (rd, 0)], rd)
    rum = pk(hp(lp(brown(r, rd), 260), 40)) * env                 # 整面牆垮下來的隆隆聲
    place(y, rum * 0.9 * big, 0.05)
    crunch = bp(r.n(ns(rd)), 250, 2500) * env * slow_noise(r, rd, 25, .3, 1)
    place(y, pk(crunch) * 0.4 * big, 0.05)
    t = 0.08
    while t < 0.08 + 1.4 * big:                                  # 磚塊：先密後疏
        g = np.exp(-(t - 0.08) / (0.5 * big))
        place(y, brick_hit(r, r.u(.35, 1.0) * (0.3 + g) * 0.7, r.u(.8, 1.5)), t)
        t += r.g.exponential(1 / (80 * g + 10))
    grav = z(1.8); t = 0
    while t < 1.7:                                               # 碎石
        g = np.exp(-t / 0.5)
        place(grav, bp(burst(r, 0.002, 0.0005), 800, 5000) * r.u(0, 1) * g, t)
        t += r.g.exponential(1 / (700 * g + 30))
    place(y, pk(grav) * 0.18 * big, 0.15)
    dust = bp(r.n(ns(1.8)), 2500, 8000) * curve([(0, 0), (0.2, 1), (1.8, 0)], 1.8)
    place(y, pk(dust) * 0.03 * big, 0.2)
    return sat(y, 1.5)


def gasp_breaths(r, starts, f0=170, fscale=1.0, voiced=0.25, amp=1.0):
    """大口喘氣：吸（高、細、帶一點聲音）→ 吐（低、粗）。"""
    total = starts[-1] + 0.8
    y = z(total)
    for k, at in enumerate(starts):
        din = r.u(0.32, 0.42); dout = r.u(0.3, 0.4)
        a_in = [(0, 0), (0.05, 1), (din * 0.7, .9), (din, 0)]
        inh = breath_noise(r, din, a_in, 'a_m', inhale=True, rasp=voiced, f0=f0 * 1.5, fscale=fscale)
        a_out = [(0, 0), (0.03, 1), (dout * 0.5, .6), (dout, 0)]
        exh = breath_noise(r, dout, a_out, 'a_m', inhale=False, rasp=voiced * 1.4, f0=f0, fscale=fscale)
        place(y, inh * 0.8 * amp, at)
        place(y, exh * amp, at + din + 0.03)
    return y


@sfx('res_cellar_A')
def res_cellar_A(r):
    """地窖選對：砸開左牆 → 轟一聲整面崩落 → 牆後的人大口喘氣 → 鎖著他的鐵鏈掉到地上。全長 4.1 秒（4.2 秒接「謝謝……」）。"""
    d = 4.1
    y = z(d)
    place(y, wall_collapse(r, 2.2, 1.0), 0)
    place(y, gasp_breaths(r, [1.55, 2.4, 3.15], f0=150, fscale=1.0, voiced=0.35) * 0.35, 0)
    place(y, chain_drop(r) * 0.6, 2.2)
    y = room(r, y, size=1.3, wet=0.2, rt=0.9, damp=1600)          # 地窖的空間：讓崩塌有份量
    y = y[:ns(d)] * adsr(ns(d), 0.001, 0.15)
    return loud(y, -11)


@sfx('trapped')
def trapped(r):
    """壞結局最後的聲音：一聲長長的尖叫，中間破音，最後被掐斷成喘氣。（會繞觀眾轉一圈）"""
    d = 4.6
    y = z(d)
    s1 = scream(r, 3.3, peak_f0=1020, start_f0=480, rough=0.5, crack_at=0.62, end_fall=0.5)
    place(y, s1, 0.0)
    # 尖叫斷掉後，倒吸一口氣、再短短叫一聲
    inh = breath_noise(r, 0.35, [(0, 0), (0.05, 1), (0.35, 0)], 'a_m', inhale=True, rasp=0.5, f0=420, fscale=1.15)
    place(y, inh * 0.5, 3.35)
    place(y, scream(r, 0.9, peak_f0=880, start_f0=700, rough=0.6, end_fall=0.8) * 0.7, 3.7)
    y = hp(y, 150)
    return loud(trim(y), -13)


# ---------- 開場短片 ----------
def fire_texture(r, d, crackle=1.0, roar=1.0, hiss=1.0):
    """木頭燃燒：低頻的火焰翻騰＋高頻嘶嘶＋一顆顆的爆裂（大小不一，成群出現）。"""
    y = z(d)
    lap = lp(pink(r, d), 420) * slow_noise(r, d, 3, 0.35, 1.0)
    lap += lp(brown(r, d), 160) * slow_noise(r, d, 1.5, 0.3, 1.0) * 0.8
    y += lap * 0.12 * roar
    y += bp(r.n(ns(d)), 2500, 9000) * slow_noise(r, d, 6, 0.1, 1.0) * 0.012 * hiss
    t = 0.0; burst_rate = slow_noise(r, d, 1.2, 0.2, 1.0)
    while t < d - 0.05:
        k = int(t * SR)
        rate = 4 + 45 * burst_rate[k] ** 2
        t += r.g.exponential(1 / rate)
        if t >= d - 0.05: break
        size = r.g.exponential(1.0)
        f1 = r.u(900, 5000) / (1 + 0.4 * size)
        c = bp(burst(r, 0.003 + 0.004 * min(size, 3), 0.0008 + 0.001 * min(size, 3)), f1 * 0.6, min(f1 * 2.2, 20000))
        place(y, c * min(size, 4) * 0.35 * crackle, t)
        if size > 2.6:                      # 偶爾一根木頭裂開：大一點、低一點的「啪」
            place(y, conv(burst(r, 0.004, 0.001), modal_ir(r, [(r.u(300, 600), .02, 1), (r.u(900, 1500), .01, .6)], 0.08)) * 0.4 * crackle, t)
    return y


@sfx('fire_old')
def fire_old(r):
    """回憶裡的火：真的木頭燃燒聲，但像從很舊的錄音裡傳出來——頻寬窄、微微走音（老唱片的轉速不穩）、底下有唱針的沙沙聲。
    壞結局「窗外又燒起來」也用這個：過去的那場火又回來了。"""
    d = 8.0
    fire = fire_texture(r, d + 0.3, crackle=0.8, roar=2.6)
    # 老錄音：轉速不穩（wow），用可變延遲做
    n = len(fire); tt = np.arange(n)
    wow = 0.0035 * SR * (np.sin(2 * np.pi * 0.55 * tt / SR) + 0.4 * np.sin(2 * np.pi * 1.3 * tt / SR + 1))
    idx = np.clip(tt - 200 - wow, 0, n - 1)
    fire = np.interp(idx, tt, fire)
    fire = bp(fire, 110, 3400, 2)
    # 唱針沙沙聲＋偶爾一聲「啵」
    vinyl = lp(hp(r.n(n), 1500), 5000) * 0.004
    for _ in range(int(d * 3)):
        place(vinyl, hp(burst(r, 0.0015, 0.0004), 1500) * r.u(.03, .12), r.u(0, d))
    y = fire + vinyl
    y = y[ns(0.3):ns(0.3) + ns(d)]
    y = y * adsr(len(y), 1.2, 1.8)
    return loud(y, -19)


@sfx('phone_ring')
def phone_ring(r):
    """1920 年代的老電話：電鈴的小錘子每秒敲 20 下，在兩個金屬鈴碗之間來回，響兩聲。"""
    d = 5.0
    y = z(d)
    gongA = [(1180, .35, 1), (2960, .2, .5), (4870, .12, .3), (6900, .08, .15)]
    gongB = [(1395, .32, 1), (3410, .18, .45), (5600, .1, .25), (7700, .07, .12)]
    for start in (0.0, 2.6):
        dur = 1.55
        k = 0; t = start
        while t < start + dur:
            env = min(1, (t - start) / 0.05) * (1 if t < start + dur - 0.1 else 0.6)
            gm = gongA if k % 2 == 0 else gongB
            hit = conv(burst(r, 0.0015, 0.0004), modal_ir(r, gm, 0.6, spread=0.003)) * env * r.u(.85, 1)
            place(y, hit, t)
            # 鈴錘本身的機械「嗒嗒」聲
            place(y, hp(burst(r, 0.002, 0.0005), 2000) * 0.08, t)
            t += 1 / 20.0 * r.u(.97, 1.03); k += 1
        # 鈴錘機構的嗡嗡聲
        bz = lp(np.sign(np.sin(2 * np.pi * 20 * T(dur))) * 1.0, 900) * 0.03
        place(y, bz * adsr(len(bz), 0.03, 0.05), start)
    y = hp(y, 200)
    return loud(trim(y), -16)


@sfx('phone_static')
def phone_static(r):
    """老電話線的雜訊：窄頻（像話筒）、斷斷續續、偶爾爆一聲，底下有很小的交流電嗡聲。"""
    d = 3.6
    n = ns(d)
    base = bp(pink(r, d), 300, 3400, 3) * 0.25
    hiss = bp(r.n(n), 1800, 3400) * 0.12
    gate = slow_noise(r, d, 7, 0, 1) ** 2
    gate = np.where(gate > 0.15, gate, gate * 0.15)
    crack = z(d)
    t = 0
    while t < d:
        t += r.g.exponential(1 / 9)
        if t >= d: break
        place(crack, bp(burst(r, r.u(0.004, 0.03), 0.004), 400, 3400) * r.u(.3, 1.2), t)
    hum = sum(np.sin(2 * np.pi * 60 * k * T(d)) / k for k in (1, 2, 3, 5)) * 0.015
    y = (base + hiss) * (0.25 + gate) + crack * 0.5 + hum
    y = bp(y, 250, 3500, 2)
    y *= adsr(n, 0.15, 0.4)
    return loud(y, -22)


@sfx('slam')
def slam(r):
    """厚重的木頭大門被用力摔上：門甩過來的風 →「磅！」門板撞上門框（很低、很實）→ 門閂鐵件喀啦 → 門在框裡震兩下。
    留一點點房間的迴響，讓門聽起來是又大又重的。"""
    d = 1.6
    y = z(d)
    air = lp(r.n(ns(0.15)), 500) * np.linspace(0, 1, ns(0.15)) ** 3
    place(y, pk(air) * 0.12, 0)
    t0 = 0.15
    place(y, impact(r, 1.0, f0=62, drop=2.2, tau_sub=.18, tau_low=.17, tau_mid=.05, low=(55, 500),
                    mid=(250, 2200), mid_g=.6, crack=.35, d=1.2, drive=2.8), t0)
    latch = pk(conv(burst(r, 0.002, 0.0005), modal_ir(r, [(1850, .05, 1), (2970, .04, .7), (4400, .025, .4), (6100, .015, .2)], 0.2)))
    place(y, latch * 0.15, t0 + 0.008)
    for dt, g in ((0.11, .25), (0.19, .12)):                     # 門在框裡彈兩下
        place(y, impact(r, 1.0, f0=70, drop=1.5, tau_sub=.05, tau_low=.04, tau_mid=.02, low=(60, 600), mid=(300, 2000), mid_g=.4, crack=.1, d=.3, drive=1.8) * g, t0 + dt)
        place(y, latch * g * 0.4, t0 + dt + 0.003)
    y = room(r, y, size=1.6, wet=0.2, rt=0.9, damp=1400)
    return loud(trim(y), -10)


# ---------- 走路、房間 ----------
def crowd_steps(r, d, n_people=4, period=(0.52, 0.6), heavy=(0.45, 0.8), lead_in=0.0, gain_curve=None, scuff=0.35):
    """幾個人一起走：第一個人最清楚（帶頭的），其他人小聲一點、步伐錯開，聽得出是「一群人在走路」而不是一團雜音。"""
    y = z(d + 0.5)
    for p in range(n_people):
        per = r.u(*period); t = lead_in + (0.0 if p == 0 else r.u(0.1, per - 0.1))
        g = 1.0 if p == 0 else r.u(0.4, 0.65); hv = r.u(*heavy)
        k = 0
        while t < d:
            gc = np.interp(t, *zip(*gain_curve)) if gain_curve else 1.0
            place(y, step_stone(r, g * gc * (1 if k % 2 else .85), hv, scuff, True, 'hard'), t + r.u(-.01, .01))
            t += per * r.u(0.97, 1.03); k += 1
    return y[:ns(d + 0.3)]


@sfx('walk')
def walk(r):
    """一群人（四個）在石頭地上往下一個房間走：硬底鞋「咚喀、咚喀」，帶頭的人最清楚，其他人錯開跟在後面。"""
    d = 4.6
    y = crowd_steps(r, d, 4, (0.52, 0.6), (0.45, 0.8), gain_curve=[(0, .6), (0.6, 1), (3.8, 1), (4.6, .6)])
    return loud(trim(y), -16)


@sfx('stairs')
def stairs(r):
    """一群人爬鐘塔的石頭樓梯：步伐比平地慢、比較重，鞋尖會踢到台階邊緣，窄窄的塔裡有迴音。"""
    d = 4.6
    y = z(d + 0.5)
    for p in range(5):
        per = r.u(0.62, 0.74); t = r.u(0, per); g = r.u(0.5, 1.0)
        k = 0
        while t < d:
            s = step_stone(r, g * (1 if k % 2 else .85), r.u(.55, .8), 0.15, True, 'hard')
            place(y, s, t)
            if r.u() < 0.35:                                     # 鞋尖碰到上一階的邊緣
                place(y, step_stone(r, g * 0.25, 0.3, 0.0, False, 'hard'), t - 0.09)
            t += per * r.u(0.95, 1.05); k += 1
    y = y * curve([(0, .5), (1, 1), (d + .5, .9)], d + 0.5)
    y = room(r, y, size=0.7, wet=0.55, rt=1.3, damp=3500)          # 清單要求「有迴音」
    y = trim(y)[:ns(5.0)]; y = y * adsr(len(y), 0.001, 0.6)
    return loud(y, -17)


@sfx('steps_run')
def steps_run(r):
    """有人從背後衝過來：重重的跑步聲，一開始遠、悶，越跑越近、越亮、越大聲，最後一步煞在你後面。"""
    d = 2.8
    y = z(d + 0.4)
    t = 0.0; times = []
    while t < 2.45:
        times.append(t); t += 0.205 - 0.03 * (t / 2.45)
    for k, at in enumerate(times):
        g = 0.15 + 0.85 * (k / len(times)) ** 1.6
        place(y, step_stone(r, g * (1 if k % 2 else .85), 0.9, 0.5, False, 'hard'), at)
    place(y, step_stone(r, 1.15, 1.0, 1.2, False, 'hard'), times[-1] + 0.2)   # 煞車：重重一步＋鞋底磨地
    y = lp_var(y, curve([(0, 700), (1.6, 2500), (2.4, 12000), (d + .4, 12000)], d + 0.4))
    cloth = bp(r.n(len(y)), 300, 2500) * curve([(0, 0), (1.5, .3), (2.5, 1), (2.7, 0), (d + .4, 0)], d + 0.4)
    y = y + pk(cloth) * 0.03
    return loud(trim(y), -15)


@sfx('steps_behind')
def steps_behind(r):
    """背後有腳步慢慢靠近：「咚喀……咚喀……」一步一步，最後一步踩到一塊會響的木板，然後停住不動。"""
    d = 5.0
    y = z(d + 0.4)
    times = [0.0, 0.82, 1.66, 2.52, 3.42]
    for k, at in enumerate(times):
        g = 0.25 + 0.75 * (k / (len(times) - 1)) ** 1.4
        place(y, step_stone(r, g, 0.8, 0.5, True, 'hard'), at + r.u(-.03, .03))
    rate = curve([(0, 0), (0.05, 60), (0.25, 140), (0.4, 0)], 0.45, 0.02)
    p = stickslip(r, rate, curve([(0, 0), (0.05, 1), (0.4, 0)], 0.45), 0.2)
    place(y, pk(resonators(p, [(160, .05, .8), (310, .035, 1), (520, .02, .8), (900, .012, .5)])) * 0.3, 3.5)
    y = lp_var(y, curve([(0, 1500), (3.5, 9000), (d + .4, 9000)], d + 0.4))
    return loud(trim(y), -16)


# ---------- 代表聲音、隨機事件 ----------
def tine(r, f, d=2.2, g=1.0, flat=0.0):
    """音樂盒的一根簧片：懸臂梁的泛音（1、6.27、17.5 倍）＋撥動的喀聲＋兩根簧片微微走音造成的拍頻。"""
    f = f * 2 ** (flat / 12)
    x = T(d)
    y = (np.sin(2 * np.pi * f * x) * np.exp(-x / (0.9 * (440 / f) ** 0.3))
         + 0.45 * np.sin(2 * np.pi * f * 1.0035 * x + 1) * np.exp(-x / 0.8)
         + 0.25 * np.sin(2 * np.pi * f * 6.27 * x) * np.exp(-x / 0.08)
         + 0.06 * np.sin(2 * np.pi * f * 17.55 * x) * np.exp(-x / 0.02))
    pluck = hp(burst(r, 0.002, 0.0004), 3000) * 0.4
    y[:len(pluck)] += pluck
    return y * adsr(len(y), 0.0005, 0.3) * g


def music_box(r, notes, d, box=True):
    """notes=[(秒, 音名或頻率, 音量, 走音半音)]；共鳴盒讓低音飽滿一點。"""
    y = z(d)
    for at, n, g, fl in notes:
        f = hz(n) if isinstance(n, str) else n
        place(y, tine(r, f, 2.2, g, fl), at)
    if box: y = y + resonators(y * 0.02, [(260, .02, 1), (520, .015, .6)])
    return y


def hz(name):
    N = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
    k = N[name[0]]; rest = name[1:]
    while rest and rest[0] in '#b': k += 1 if rest[0] == '#' else -1; rest = rest[1:]
    return 440 * 2 ** ((k + 12 * (int(rest) + 1) - 69) / 12)


@sfx('rep_hall')
def rep_hall(r):
    """大廳的代表聲音：八音盒的一小段，發條快沒了——越來越慢，最後一個音有點走音。"""
    mel = ['E5', 'A5', 'C6', 'B5', 'A5', 'G#5', 'A5', 'E5']
    gaps = [0.30, 0.31, 0.33, 0.36, 0.40, 0.46, 0.58]
    notes = []; t = 0.02
    for i, n in enumerate(mel):
        notes.append((t, n, 0.9 if i in (0, 6) else 0.7, -0.35 if i == len(mel) - 1 else r.u(-.06, .06)))
        if i < len(gaps): t += gaps[i]
    y = music_box(r, notes, 3.5)
    # 低音伴奏兩下
    place(y, tine(r, hz('A3'), 2.2, 0.45), 0.02); place(y, tine(r, hz('E3'), 2.0, 0.35, -0.2), 1.73)
    # 發條齒輪的細碎機械聲
    gear = z(3.5)
    for k in range(int(3.5 * 18 * 0.7)):
        place(gear, hp(burst(r, 0.0008, 0.0002), 4000) * 0.03, k / 18 * (1 + k / 120))
    y = y + gear * curve([(0, 1), (3.5, .3)], 3.5)
    return loud(trim(y), -17)


def organ_pipe(r, f, d, g=1.0, stop='diapason', chiff=0.6):
    """一根管風琴的音管：諧波＋起音時的氣流「嘶」聲（chiff）＋音管裡的氣流噪音。"""
    H = {'diapason': [(1, 1), (2, .55), (3, .32), (4, .2), (5, .12), (6, .08), (8, .04)],
         'flute': [(1, 1), (2, .2), (3, .08), (4, .03)],
         'string': [(k, 0.8 / k ** 0.7) for k in range(1, 12)]}[stop]
    x = T(d); y = np.zeros(len(x))
    vib = 1 + 0.0012 * np.sin(2 * np.pi * r.u(4.5, 5.5) * x)
    ph = 2 * np.pi * np.cumsum(f * vib) / SR
    for k, a in H:
        if f * k < 16000: y += a * np.sin(k * ph + r.u(0, 6.28))
    att = min(0.09, 0.05 + 30 / f)
    y *= adsr(len(x), att, 0.25)
    ch = bp(r.n(len(x)), f * 1.5, min(f * 6, 16000)) * expdec(d, 0.05) * chiff * 0.5
    wind = bp(r.n(len(x)), f * 0.8, min(f * 3, 16000)) * 0.03 * adsr(len(x), att, 0.25)
    return (y / sum(a for _, a in H) + ch + wind) * g


@sfx('rep_chapel')
def rep_chapel(r):
    """禮拜堂的代表聲音：管風琴按下一個 E 小調和弦（加了屬音的低音），氣流聲先出來，音管再慢慢響滿，放開後在石頭禮拜堂裡散掉。"""
    d = 3.4
    y = z(d + 1)
    for n, g, st in (('E2', .7, 'diapason'), ('B2', .45, 'diapason'), ('E3', .6, 'diapason'), ('G3', .45, 'flute'),
                     ('B3', .45, 'flute'), ('E4', .35, 'diapason'), ('G4', .2, 'flute')):
        place(y, organ_pipe(r, hz(n), 2.5, g, st), r.u(0, 0.035))
    y = room(r, y, size=2.0, wet=0.6, rt=2.2, damp=3000)   # 管風琴離不開空間：留一點自然尾音
    y = y[:ns(d)] * adsr(ns(d), 0.001, 0.6)
    return loud(y, -17)


@sfx('ev_hall')
def ev_hall(r):
    """大廳的隨機事件：沉甸甸的畫框晃了一下撞到牆，「碰」、「碰碰」彈兩下，掛畫的鐵絲擦過釘子。"""
    d = 0.85
    y = z(d)
    hit = lambda: impact(r, 1.0, f0=95, drop=1.6, tau_sub=.05, tau_low=.045, tau_mid=.025, low=(70, 700),
                         mid=(300, 2500), mid_g=.6, crack=.3, d=.4, drive=2.0)
    place(y, hit(), 0.0); place(y, hit() * 0.45, 0.16); place(y, hit() * 0.2, 0.26)
    wire = resonators(stickslip(r, curve([(0, 0), (0.02, 180), (0.12, 90), (0.18, 0)], 0.2), curve([(0, 0), (0.02, 1), (0.18, 0)], 0.2), 0.3),
                      [(2600, .01, 1), (4100, .008, .6)])
    place(y, pk(wire) * 0.08, 0.03)
    return loud(trim(y), -16)


def drip(r, g=1.0, f0=None):
    """一滴水落進水窪：氣泡共振，音高往上滑（物理上氣泡被壓扁時頻率升高）。"""
    f0 = f0 or r.u(900, 1400)
    d = 0.12; x = T(d)
    f = f0 * (1 + 1.4 * (1 - np.exp(-x / 0.03)))
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x / 0.025)
    y[:ns(0.003)] *= np.linspace(0, 1, ns(0.003))
    return y * g


@sfx('ev_cellar')
def ev_cellar(r):
    """地窖的隨機事件：老鼠爪子在石頭上一陣快跑（細碎的喀喀聲）、吱一聲，接著一滴水「咚」落進水窪。"""
    d = 1.7
    y = z(d)
    t = 0.0
    while t < 0.75:
        v = np.sin(np.pi * t / 0.75)
        place(y, hp(burst(r, 0.0012, 0.0003), 3500) * r.u(.2, 1) * v, t)
        if r.u() < .3: place(y, bp(burst(r, 0.006, 0.002), 1500, 6000) * 0.15 * v, t)   # 身體擦過
        t += r.g.exponential(1 / 55)
    for at, f in ((0.82, 4300), (0.95, 4700)):                   # 吱吱
        dd = 0.07; x = T(dd); fr = f * (1 + 0.25 * np.sin(np.pi * x / dd))
        place(y, np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.hanning(ns(dd)) * 0.18, at)
    place(y, drip(r, 0.7, 1050), 1.32)
    place(y, drip(r, 0.15, 1600), 1.5)
    y = hp(y, 200)
    return loud(trim(y), -20)


@sfx('pendulum')
def pendulum(r):
    """老鐘的擒縱機構「答」一聲：鋼的喀＋木頭鐘箱的共鳴。"""
    d = 0.35
    tick = conv(burst(r, 0.0015, 0.0003), modal_ir(r, [(3150, .012, 1), (5200, .008, .6), (7900, .005, .3)], 0.1))
    case = conv(lp(burst(r, 0.003, 0.001), 3000), modal_ir(r, [(420, .03, 1), (880, .02, .7), (1450, .012, .4)], 0.3))
    y = z(d); place(y, tick * 0.6, 0); place(y, case * 0.8, 0.001)
    return loud(trim(y), -18)


@sfx('clock_odd')
def clock_odd(r):
    """把戲：牆上掛鐘的報時「噹」——細長的鐘條（不是鐘塔那口大鐘），音比較高、比較薄，有一點酸，很快就散掉。"""
    d = 1.0
    f0 = 523 * r.u(0.985, 1.0)
    rod = [(f0, .45, 1), (f0 * 2.02, .3, .5), (f0 * 3.07, .2, .35), (f0 * 4.18, .12, .25), (f0 * 6.27, .06, .2), (f0 * 8.9, .03, .1)]
    y = conv(burst(r, 0.002, 0.0005), modal_ir(r, rod, d))
    y += np.pad(conv(burst(r, 0.002, 0.0005), modal_ir(r, [(1900, .01, 1), (3300, .006, .5)], 0.05)) * 0.3, (0, len(y)))[:len(y)]  # 小錘子
    y = y[:ns(d)] * adsr(ns(d), 0.0005, 0.25)
    return loud(y, -17)


# ---------- 三個房間的選項 ----------
def cry_voice(r, segs, d, breath=0.55, fscale=1.12):
    """哭聲：一段段的聲音接在同一副聲帶上。每段 segs 給 t（開始）、dur（長度）、f0（[(0～1 的位置, Hz), ...]，可以突然跳＝破音）、
    amp、v（母音），可選 att／rel（起音、收尾比例）、catch（哭到一半哽住、突然斷掉）。
    整體加上哭的顫抖（每秒 5～7 下，音高和音量一起抖）、很重的氣音、不規則的音高。"""
    n = ns(d)
    amp = np.zeros(n); f0 = np.full(n, np.nan); hen = np.zeros(n); vpts = []
    for sg in segs:
        t0, dur = sg['t'], sg['dur']; i0, i1 = ns(t0), min(n, ns(t0 + dur))
        u = np.linspace(0, 1, i1 - i0)
        att, rel = sg.get('att', 0.12), sg.get('rel', 0.35)
        env = np.minimum(1, u / att) * (np.ones_like(u) if sg.get('catch') else np.minimum(1, (1 - u) / rel) ** 0.8)
        if sg.get('catch'): env[-ns(0.004):] *= np.linspace(1, 0, ns(0.004))           # 哽住：突然斷掉
        amp[i0:i1] = np.maximum(amp[i0:i1], env * sg['amp'] * r.u(0.92, 1.08))
        f0[i0:i1] = np.interp(u, [q for q, _ in sg['f0']], [h * r.u(.98, 1.02) for _, h in sg['f0']])
        j0 = max(0, ns(t0 - 0.03))
        hen[j0:i0] = np.maximum(hen[j0:i0], np.linspace(0, 1, i0 - j0) * sg['amp'] * 0.5)
        vpts.append((t0 - 0.03, sg['v']))
    idx = np.where(~np.isnan(f0))[0]
    f0 = np.interp(np.arange(n), idx, f0[idx])
    rate = 6.0 + 1.5 * slow_noise(r, d, 1.5, -1, 1)                                    # 顫抖的快慢也在變
    tr = np.sin(2 * np.pi * np.cumsum(rate) / SR)
    f0 = f0 * (1 + 0.035 * tr); amp = amp * (1 + 0.25 * tr)
    src = glottal(r, f0, amp, oq=0.68, jitter=0.03, shimmer=0.15, breath=breath, rough=0.05, rough_hz=40, sub=0.05)
    src = src + hp(r.n(n), 500) * hen * 0.4
    F = []
    for i in range(5):
        pts = [(0.0, VOWEL[vpts[0][1]][0][i] * fscale)] + [(max(0.0, tv), VOWEL[v][0][i] * fscale) for tv, v in vpts] + [(d, VOWEL[vpts[-1][1]][0][i] * fscale)]
        F.append(curve(sorted(pts), d, 0.03))
    return formant_filter(src, F, [b * 1.3 for b in VOWEL['cry_f'][1]])


def hitch(r, g=1.0, f0=480):
    """哭的時候那種一抽一抽的吸氣：很短、帶一點被吸進去的尖細聲音。"""
    dl = r.u(0.07, 0.1)
    return breath_noise(r, dl, [(0, 0), (dl * 0.3, 1), (dl, 0)], 'u_f', inhale=True, rasp=0.45, f0=f0 * r.u(.95, 1.08), fscale=1.15) * g


def sniffle(r, g=1.0):
    """吸鼻子：鼻腔裡濕濕的氣流聲。"""
    dl = 0.2
    sn = bp(r.n(ns(dl)), 1500, 7000) * curve([(0, 0), (0.03, 1), (0.12, .6), (dl, 0)], dl)
    sn = resonators(sn, [(r.u(2200, 2700), .006, 1), (r.u(4000, 4600), .004, .6)]) + sn * 0.6
    sn *= 1 + 0.5 * np.sin(2 * np.pi * 35 * T(dl))                                     # 鼻涕的顫動
    return pk(sn) * g



def sob_cycle(r, base=310):
    """一次抽泣：急促的吸氣（帶一點聲音的「嗝」）→ 兩三聲顫抖的「嗚」。"""
    y = z(1.8)
    inh = breath_noise(r, 0.22, [(0, 0), (0.03, 1), (0.22, 0)], 'u_f', inhale=True, rasp=0.5, f0=base * 1.4, fscale=1.15)
    place(y, inh * 0.6, 0)
    hic = voice(r, 0.09, [(0, base * 1.5), (0.09, base * 1.2)], [(0, 0), (0.02, 1), (0.09, 0)], 'u_f', breath=0.5, fscale=1.15)
    place(y, hic * 0.4, 0.2)
    t = 0.38
    for k in range(r.g.integers(2, 4)):
        dd = r.u(0.24, 0.38)
        f = base * r.u(0.95, 1.08) * (1 - 0.06 * k)
        v = voice(r, dd, [(0, f * 1.12), (dd * 0.3, f), (dd, f * 0.85)], [(0, 0), (0.03, 1), (dd * .6, .7), (dd, 0)],
                  'u_f', breath=0.55, jitter=0.03, shimmer=0.25, rough=0.15, rough_hz=9, fscale=1.12)
        place(y, v * (1 - 0.15 * k), t)
        t += dd + r.u(0.05, 0.12)
    return y[:ns(min(1.8, t + 0.1))]


@sfx('w_sob')
def w_sob(r):
    """大廳 A：畫裡的女人在哭。一抽一抽地吸三口氣 → 大哭一聲「嗚——啊——」，中間破音翻上去 → 兩聲哽住的抽噎「呃、呃」
    → 吸鼻子 → 再抽兩口氣 → 第二聲哭，比較小、比較低，斷成兩截慢慢收掉。整段聲音一直在發抖、帶很多氣音。"""
    d = 3.95
    segs = [
        dict(t=0.42, dur=1.05, f0=[(0, 330), (0.15, 370), (0.33, 385), (0.35, 480), (0.5, 455), (0.52, 360), (0.8, 300), (1, 250)],
             amp=1.0, v='cry_f', att=0.1, rel=0.3),
        dict(t=1.62, dur=0.13, f0=[(0, 360), (1, 300)], amp=0.65, v='u_f', att=0.15, catch=True),
        dict(t=1.86, dur=0.15, f0=[(0, 340), (1, 280)], amp=0.55, v='u_f', att=0.15, catch=True),
        dict(t=2.98, dur=0.45, f0=[(0, 300), (0.4, 325), (1, 270)], amp=0.6, v='u_f'),
        dict(t=3.47, dur=0.42, f0=[(0, 285), (1, 215)], amp=0.4, v='cry_f', rel=0.6),
    ]
    y = cry_voice(r, segs, d)
    pkv = np.abs(y).max()
    for at, g in ((0.0, .35), (0.12, .45), (0.24, .6)): place(y, pk(hitch(r)) * g * pkv * 0.5, at)
    place(y, sniffle(r, pkv * 0.3), 2.15)
    for at, g in ((2.55, .4), (2.68, .45), (2.8, .35)): place(y, pk(hitch(r, f0=440)) * g * pkv * 0.45, at)
    y = hp(y, 120)
    return loud(trim(y, -50, 0.04), -17)


def chuckle(r, d=3.9, base=110, n=9, fscale=1.0, gain=1.0, rate=3.3, hum=True, swell=False, cut=False):
    """男人低低的笑：「哈——哈——哈——」一口氣連著笑（聲音不斷掉，所以不會像喘不過氣），
    每一聲拉長一點，越笑越低、越慢、越小聲，最後閉著嘴「嗯——」慢慢收掉。"""
    times = []; t = 0.05
    for k in range(n):                                             # 漸強時越笑越急；一般的笑越笑越慢
        times.append(t); t += (1 / rate) * ((1 - 0.025 * k) if swell else (1 + 0.06 * k)) * r.u(0.95, 1.05)
    t_hum = t
    x = T(d); amp = np.zeros(len(x)); f0p = [(0, base * 1.05)]
    for k, t0 in enumerate(times):
        dur = (1 / rate) * ((1 - 0.025 * k) if swell else (1 + 0.06 * k)) * 0.82
        if swell:                                                  # 漸強：一聲比一聲大，一直到最後一聲
            fade = 0.15 + 0.85 * (k / (n - 1)) ** 1.4
        else:
            fade = 0.9 ** k                                        # 漸弱
        i0, i1 = ns(t0), min(len(x), ns(t0 + dur))
        if i1 <= i0: break
        u = np.linspace(0, 1, i1 - i0)
        amp[i0:i1] = np.maximum(amp[i0:i1], np.sin(np.pi * u) ** 0.6 * fade)
        lift = (0.12 * fade) if swell else 0.0                      # 越大聲，音高也被推高一點
        f0p += [(t0, base * (1.1 - 0.025 * k + lift)), (t0 + dur * 0.9, base * (1.0 - 0.025 * k + lift))]
    amp = np.maximum(amp, 0.06 * (x < t_hum))                       # 笑聲之間不完全斷掉，帶一點氣
    f0p.append((d, base * 0.8))
    f0p = sorted(f0p)
    src = glottal(r, curve(f0p, d), amp, oq=0.6, jitter=0.015, shimmer=0.08, breath=0.18, sub=0.05)
    F, B = VOWEL['a_m']
    y = formant_filter(src, [f * 0.95 * fscale for f in F], B)
    for k, t0 in enumerate(times):                                  # 每一聲開頭很輕的「h」
        if ns(t0) < len(y):
            hk = 0.9 ** k if not swell else amp[min(len(amp) - 1, ns(t0 + 0.05))]
            place(y, breath_noise(r, 0.04, [(0, 0), (0.01, 1), (0.04, 0)], 'a_m', fscale=fscale) * 0.12 * hk * np.abs(y).max(), t0 - 0.02)
    if cut:                                                        # 戛然而止：最後一聲笑到一半、最大聲的時候突然切斷
        last = times[-1]; dur = (1 / rate) * (1 - 0.025 * (n - 1)) * 0.82
        stop = ns(last + dur * 0.55)
        y = y[:stop].copy(); k = ns(0.006); y[-k:] *= np.linspace(1, 0, k)
        return y * gain
    if hum and t_hum < d - 0.3:                                    # 閉嘴的「嗯——」，慢慢收掉
        dm = min(0.9, d - t_hum - 0.05)
        m = voice(r, dm, [(0, base * 0.92), (dm, base * 0.72)], [(0, 0), (0.08, .6), (dm * .5, .35), (dm, 0)], 'm_m',
                  breath=0.15, jitter=0.02, sub=0.15, fscale=fscale, oq=0.5)
        place(y, pk(m) * np.abs(y).max() * (0.3 if swell else 0.5 * (0.9 ** n)), t_hum)
    return y * gain


def evil_laugh(r, base=84.0, fscale=0.9, craze=1.0, gain=1.0, closed=True):
    """邪惡的笑，照真人笑的樣子分三段：
    1. 閉著嘴、從鼻子悶笑「哼、哼、哼、哼」（很低、很小聲）
    2. 吸一口氣，張開嘴低低地「哈、哈、哈……」，一聲比一聲大
    3. 再急吸一口氣，失控地「哈哈哈哈哈」：越來越快、越來越高，最後一聲最大、笑完就停
    聲帶帶沙啞的顆粒（次諧波＋粗糙度）；每一聲的音高、母音、長短都不一樣，「h」的氣音和吸氣聲讓它像真人。"""
    syl = []                                # (開始, 長度, 起音高, 尾音高, 音量, 母音)
    inhales = []                            # (時間, 長度, 音量)
    t = 0.04
    if closed:
        for k in range(4):
            dur = r.u(0.10, 0.13)
            syl.append((t, dur, base * 1.06 * r.u(.97, 1.03), base * 0.95, 0.22 + 0.04 * k, 'm_m'))
            t += r.u(0.19, 0.24)
        inhales.append((t - 0.02, 0.22, 0.18)); t += 0.26
    for k in range(5):
        dur = r.u(0.15, 0.19)
        f = base * (1.08 + 0.05 * k) * r.u(.96, 1.04)
        syl.append((t, dur, f * 1.08, f * 0.9, 0.5 + 0.07 * k, 'a_m' if k % 3 else 'ae_m'))
        t += (0.27 - 0.012 * k) * r.u(0.94, 1.06)
    inhales.append((t - 0.04, 0.15, 0.35)); t += 0.15
    n3 = 8
    for k in range(n3):
        u = k / (n3 - 1)
        last = k == n3 - 1
        dur = 0.27 if last else (0.13 - 0.03 * u) * r.u(.9, 1.1)
        f = base * (1.45 + 0.9 * u * craze) * r.u(.96, 1.04)
        syl.append((t, dur, f * (1.12 if last else 1.08), f * (0.8 if last else 0.9), 0.72 + 0.28 * u, r.choice(['a_m', 'ae_m'])))
        if not last: t += (0.19 - 0.06 * u * craze) * r.u(0.88, 1.12)
    d = syl[-1][0] + syl[-1][1] + 0.06
    n = ns(d); x = np.arange(n) / SR
    amp = np.zeros(n); hen = np.zeros(n)
    fpts = [(0.0, syl[0][2])]; vpts = []
    for t0, dur, fa, fb, a, v in syl:
        i0, i1 = ns(t0), min(n, ns(t0 + dur))
        u = np.linspace(0, 1, i1 - i0)
        env = np.minimum(1, u / 0.08) * (1 - u) ** 0.7               # 起音快、收得慢
        amp[i0:i1] = np.maximum(amp[i0:i1], env * a * r.u(0.9, 1.1))
        j0 = max(0, ns(t0 - 0.045))                                   # 每一聲前面的「h」氣音
        hen[j0:i0] = np.maximum(hen[j0:i0], np.linspace(0, 1, i0 - j0) * a * 0.5)
        fpts += [(t0, fa), (t0 + dur * 0.25, fa * 1.04), (t0 + dur, fb)]
        vpts.append((t0 - 0.05, v))
    fpts.append((d, syl[-1][3]))
    f0 = curve(sorted(fpts), d)
    src = glottal(r, f0, amp, oq=0.55, jitter=0.022, shimmer=0.1, breath=0.28, rough=0.14, rough_hz=33, sub=0.2)
    src = src + hp(r.n(n), 400) * hen * 0.35                          # 「h」走同一個口腔，所以聽起來是「哈」不是「嘶」
    F = []
    for i in range(5):                                                # 母音跟著每一聲變（哼→哈→嘿），中間平滑過渡
        pts = [(0.0, VOWEL[vpts[0][1]][0][i] * fscale)] + [(max(0.0, tv), VOWEL[v][0][i] * fscale) for tv, v in vpts] + [(d, VOWEL[vpts[-1][1]][0][i] * fscale)]
        F.append(curve(sorted(pts), d, 0.02))
    Bw = [b * 1.15 for b in VOWEL['a_m'][1]]
    y = formant_filter(src, F, Bw)
    for ti, dl, a in inhales:                                         # 笑到一半急吸一口氣
        g = breath_noise(r, dl, [(0, 0), (dl * 0.25, 1), (dl, 0)], 'a_m', inhale=True, rasp=0.35, f0=base * 1.6, fscale=fscale)
        place(y, pk(g) * a * np.abs(y).max() * 0.55, ti)
    return y * gain



@sfx('m_laugh')
def m_laugh(r):
    """大廳 B：畫裡的男人在笑。先閉著嘴低低地悶笑，吸一口氣張嘴「哈、哈、哈」，再越笑越快、越高、越失控，
    最後一聲最大、笑完就停。聲音低沉沙啞。"""
    y = evil_laugh(r, base=84, fscale=0.9, craze=1.0)
    y = hp(y, 70)
    return loud(trim(y, -50, 0.03), -16)


def knock_pattern(r, times, heavy, gains):
    y = z(times[-1] + 0.6)
    for t, h, g in zip(times, heavy, gains):
        place(y, knock_wall(r, g, h), t)
    return y


SOS = [0, 0.22, 0.44, 1.0, 1.66, 2.32, 2.95, 3.17, 3.39]
SOS_HEAVY = [.35, .35, .35, .9, .9, .9, .35, .35, .35]


@sfx('knock_sos')
def knock_sos(r):
    """地窖 A（真的）：有人在左牆裡面用拳頭敲，三短、三長、三短。長的那三下又慢又重。"""
    y = knock_pattern(r, SOS, SOS_HEAVY, [.8, .75, .8, 1, 1, 1, .8, .78, .8])
    return loud(trim(y), -16)


@sfx('knock_rand')
def knock_rand(r):
    """地窖 B（屋主假扮）：同一種敲牆聲、差不多次數，可是節奏亂七八糟，輕重也沒有規律。"""
    times = [0, 0.37, 0.52, 1.21, 1.43, 2.08, 2.61, 2.74, 3.46]
    heavy = [r.u(.3, .9) for _ in times]
    y = knock_pattern(r, times, heavy, [r.u(.7, 1) for _ in times])
    return loud(trim(y), -16)


def blow_out(r):
    """「呼」一口氣把蠟燭吹熄：嘴唇的氣流噪音，最後燭芯「噗」一下。"""
    d = 0.5
    y = breath_noise(r, 0.38, [(0, 0), (0.04, 1), (0.25, .8), (0.38, 0)], 'u_f', fscale=1.3) * 0.8
    y = np.pad(y, (0, ns(d) - len(y)))
    pf = lp(burst(r, 0.05, 0.015), 600) * 0.4
    place(y, pf, 0.3)
    return y


def flame_whoosh(r, d=0.8, big=1.0):
    """火焰「轟」地變大：低頻氣流往上衝，同時一陣劈啪。"""
    x = r.n(ns(d)); env = curve([(0, 0), (0.12, 1), (0.35, .8), (d, 0)], d)
    y = muffle(x, curve([(0, 150), (0.15, 900), (d, 300)], d)) * env * 1.2 * big
    y += lp(brown(r, d), 150) * env * 0.6 * big
    place(y, lp(fire_texture(r, d, crackle=1.5, roar=0.4)[:ns(d)], 5000) * env * 0.4, 0)
    return y


def sniffs(r, n=3, gap=0.13, g=1.0):
    """野獸在門外嗅：幾下又短又急的鼻子吸氣，最後一下噴氣。"""
    y = z(n * gap + 0.4)
    for k in range(n):
        dd = r.u(0.07, 0.1)
        s = bp(r.n(ns(dd)), 900, 5000) * curve([(0, 0), (dd * .2, 1), (dd, 0)], dd)
        s = resonators(s, [(1100, .004, 1), (2600, .003, .6)]) + s * 0.5
        place(y, s * g * r.u(.7, 1), k * gap)
    snort = lp(r.n(ns(0.14)), 1200) * curve([(0, 0), (0.02, 1), (0.14, 0)], 0.14)
    place(y, snort * 0.6 * g, n * gap + 0.06)
    return y


@sfx('chapel_bright')
def chapel_bright(r):
    """禮拜堂 A（蠟燭留著）：燭火「轟」一下變大 → 門外的腳步直直往這裡衝、越來越快 → 門口一聲低吼。"""
    d = 4.4
    y = z(d)
    place(y, flame_whoosh(r, 0.8, 0.8), 0)
    times = [0.85, 1.42, 1.9, 2.3, 2.62, 2.88, 3.08]
    for k, at in enumerate(times):
        g = 0.25 + 0.75 * (k / len(times)) ** 1.3
        place(y, step_beast(r, g), at)
    gr = growl(r, 1.2, 62, snarl=0.6, close=0.4)
    place(y, gr * 0.9, 3.2)
    door = curve([(0, 20000), (0.8, 20000), (0.85, 1200), (3.0, 2500), (d, 3500)], d)   # 隔著門
    y = muffle(y, door)
    return loud(trim(y), -16)


@sfx('chapel_dark')
def chapel_dark(r):
    """禮拜堂 B（蠟燭吹掉）：「呼」吹熄 → 一片安靜 → 門外的腳步慢慢經過、停下來嗅一嗅 → 又走遠了。"""
    d = 4.4
    y = z(d)
    place(y, blow_out(r), 0)
    steps = [(0.95, .35), (1.45, .5), (1.95, .55)]
    for at, g in steps: place(y, step_beast(r, g, claws=True), at)
    place(y, sniffs(r, 3, 0.12, 0.5), 2.4)
    for at, g in ((3.35, .45), (3.85, .28), (4.3, .15)):
        place(y, step_beast(r, g), at)
    door = curve([(0, 20000), (0.6, 20000), (0.7, 1100), (d, 900)], d)
    y = muffle(y, door)
    return loud(trim(y), -18)


# ---------- 揭曉 ----------
@sfx('res_hall_A')
def res_hall_A(r):
    """大廳選對：女人的哭慢慢停下來——最後一聲小小的哭、一下哽住、抽兩口氣，然後深深吸一口氣，
    長長地、鬆了一口氣地嘆出來。和「女人啜泣」是同一個聲音。"""
    d = 3.0
    segs = [
        dict(t=0.05, dur=0.7, f0=[(0, 300), (0.3, 325), (0.32, 400), (0.42, 380), (0.45, 300), (1, 245)], amp=0.75, v='cry_f', rel=0.4),
        dict(t=0.86, dur=0.12, f0=[(0, 320), (1, 280)], amp=0.45, v='u_f', att=0.15, catch=True),
    ]
    y = cry_voice(r, segs, d)
    pkv = np.abs(y).max()
    for at, g in ((1.08, .35), (1.2, .28)): place(y, pk(hitch(r, f0=430)) * g * pkv * 0.45, at)
    inh = breath_noise(r, 0.4, [(0, 0), (0.15, .8), (0.4, 0)], 'u_f', inhale=True, fscale=1.15)
    place(y, pk(inh) * pkv * 0.18, 1.35)
    ds = 1.2
    sigh = voice(r, ds, [(0, 320), (ds * .25, 290), (ds, 200)], [(0, 0), (0.06, 1), (ds * .5, .5), (ds, 0)], 'a_f',
                 breath=1.6, jitter=0.02, shimmer=0.1, fscale=0.95, oq=0.7)
    place(y, pk(sigh) * pkv * 0.6, 1.78)
    y = hp(y, 120)
    return loud(trim(y, -50, 0.04), -18)


@sfx('res_hall_B')
def res_hall_B(r):
    """大廳選錯：同一個男人的笑越笑越大聲，然後分裂成好多個——每一個都是他，只是高低、快慢不一樣，從各處一起失控地笑。"""
    d = 5.0
    y = z(d)
    place(y, evil_laugh(r, base=84, fscale=0.9, craze=0.8, gain=0.75), 0)
    for k in range(9):
        at = 1.0 + k * 0.33 + r.u(0, 0.15)
        c = evil_laugh(r, base=r.u(72, 130), fscale=r.u(0.82, 1.1), craze=r.u(0.6, 1.3), gain=r.u(.4, .8), closed=False)
        place(y, c, at)
    y = hp(y, 70) * curve([(0, .6), (1.2, .7), (4.0, 1), (d, .8)], d)
    y = y * adsr(len(y), 0.001, 0.35)
    return loud(y, -14)


@sfx('res_cellar_B')
def res_cellar_B(r):
    """地窖選錯：轟一聲右牆整面崩落——後面是空的，只有空洞的回聲和一陣冷風。接著左牆裡的捶牆越來越弱、越來越慢，敲到一半就停了。"""
    d = 6.3
    y = z(d)
    place(y, wall_collapse(r, 1.9, 0.95), 0)
    hollow = room(r, wall_collapse(r, 0.6, 0.4)[:ns(0.6)], size=3.0, wet=1.0, rt=1.8, damp=1800)   # 空洞的回聲
    place(y, hollow * 0.35, 0.05)
    air = lp(pink(r, 2.5), 500) * curve([(0, 0), (0.6, 1), (2.5, 0)], 2.5)
    place(y, pk(air) * 0.05, 0.6)
    times = [2.3, 2.58, 2.9, 3.75, 4.85]                           # 三短、兩長，越來越慢……然後沒了
    gains = [.45, .38, .32, .26, .14]
    for t, g, h in zip(times, gains, [.35, .35, .35, .8, .8]):
        place(y, knock_wall(r, g, h), t)
    y = room(r, y, size=1.3, wet=0.18, rt=0.9, damp=1600)
    y = y[:ns(d)]
    return loud(trim(y), -11)


@sfx('res_chapel_lit')
def res_chapel_lit(r):
    """禮拜堂選錯：火焰轟地燒起來 → 腳步衝過來 → 就在耳邊的低吼，和沉重的呼吸。"""
    d = 4.5
    y = z(d)
    place(y, flame_whoosh(r, 1.0, 1.0), 0)
    times = [0.55, 0.92, 1.24, 1.5, 1.72, 1.9]
    for k, at in enumerate(times):
        place(y, step_beast(r, 0.4 + 0.6 * k / len(times)), at)
    place(y, growl(r, 1.4, 55, snarl=0.8, close=1.0) * 1.1, 2.0)
    br = lp(breath_noise(r, 0.6, [(0, 0), (0.05, 1), (0.6, 0)], 'beast', rasp=0.8, f0=48, fscale=0.9), 1800)
    place(y, br * 0.8, 3.55)
    return loud(trim(y), -14)


@sfx('res_chapel_out')
def res_chapel_out(r):
    """禮拜堂選對：「呼」吹熄 → 全暗裡，腳步在門外停下、嗅了很久 → 低低哼一聲，慢慢走遠。"""
    d = 7.0
    y = z(d)
    place(y, blow_out(r), 0)
    for at, g in ((1.1, .3), (1.65, .45), (2.2, .55)):
        place(y, step_beast(r, g), at)
    place(y, sniffs(r, 3, 0.13, 0.55), 2.75)
    place(y, sniffs(r, 4, 0.11, 0.45), 3.55)
    place(y, growl(r, 0.7, 50, swell=((0, 0), (0.3, .6), (1, 0)), snarl=0.2, close=0.2) * 0.4, 4.4)
    for k, at in enumerate((5.0, 5.55, 6.1, 6.6)):
        place(y, step_beast(r, 0.45 * (0.7 ** k)), at)
    door = curve([(0, 20000), (0.6, 20000), (0.7, 1000), (d, 800)], d)
    y = muffle(y, door)
    return loud(trim(y), -17)


# ---------- 驚嚇、氣氛 ----------
@sfx('shriek')
def shriek(r):
    """驚嚇：一聲又短又尖的尖叫。"""
    y = scream(r, 1.3, peak_f0=1150, start_f0=700, rough=0.55, end_fall=0.6, breath=0.3)
    y = hp(y, 200)
    return loud(trim(y), -11)


@sfx('scream_far')
def scream_far(r):
    """遠處某個房間傳來的尖叫：隔著好幾道牆，只剩中低頻，混在走廊的回聲裡。"""
    s = scream(r, 1.8, peak_f0=900, start_f0=500, rough=0.4, end_fall=0.6)
    s = lp(s, 1600, 2)
    y = room(r, np.pad(s, (0, ns(1.0))), size=2.5, wet=0.9, rt=1.6, damp=1800)
    return loud(trim(y), -20)


@sfx('bang')
def bang(r):
    """驚嚇：很重的一聲撞擊——像有什麼巨大的東西撞上牆。很深的「轟」、木頭和石頭一起碎裂、碎屑掉下來，房間跟著震。"""
    d = 1.4
    y = z(d)
    place(y, impact(r, 1.0, f0=55, drop=2.8, tau_sub=.3, tau_low=.25, tau_mid=.07, low=(50, 550),
                    mid=(250, 3000), mid_g=.75, crack=.5, d=1.3, drive=3.0), 0)
    deb = z(0.9)
    for _ in range(30):
        t = r.u(0.05, 0.8)
        place(deb, bp(burst(r, 0.002, 0.0005), 700, 5000) * r.u(0, 1) * np.exp(-t / 0.3), t)
    place(y, pk(deb) * 0.12, 0)
    y = room(r, y, size=1.8, wet=0.25, rt=1.1, damp=1500)
    y = trim(y)[:ns(1.4)]; y = y * adsr(len(y), 0.001, 0.35)
    return loud(y, -8)


@sfx('breath')
def breath(r):
    """耳邊有人在呼吸：很近、很重，吸氣、吐氣帶一點喉嚨的沙啞。"""
    d = 2.8
    y = z(d)
    i1 = breath_noise(r, 0.62, [(0, 0), (0.15, 1), (0.5, .8), (0.62, 0)], 'a_m', inhale=True, rasp=0.15, f0=95)
    o1 = breath_noise(r, 0.8, [(0, 0), (0.06, 1), (0.4, .7), (0.8, 0)], 'o_m', rasp=0.35, f0=85)
    i2 = breath_noise(r, 0.55, [(0, 0), (0.12, 1), (0.45, .8), (0.55, 0)], 'a_m', inhale=True, rasp=0.15, f0=95)
    o2 = breath_noise(r, 0.6, [(0, 0), (0.05, 1), (0.3, .6), (0.6, 0)], 'o_m', rasp=0.3, f0=85)
    place(y, i1 * 0.7, 0); place(y, o1, 0.66); place(y, i2 * 0.7, 1.55); place(y, o2, 2.13)
    # 貼耳：近距離效應，低頻多一點
    y = y + lp(y, 250) * 1.5
    return loud(trim(y), -16)


# ---------- 結局 ----------
def bird_phrase(r, kind):
    if kind == 'whistle':             # 畫眉／黑鶇那種清亮的笛音片段
        notes = []; t = 0
        for k in range(r.g.integers(4, 7)):
            dd = r.u(0.07, 0.18); f1 = r.u(1800, 3200); f2 = f1 * r.u(0.8, 1.35)
            notes.append((t, dd, f1, f2)); t += dd + r.u(0.02, 0.06)
    elif kind == 'chirp':             # 麻雀「啾啾」
        notes = []; t = 0
        for k in range(r.g.integers(2, 5)):
            dd = r.u(0.04, 0.07); f1 = r.u(3800, 4600); notes.append((t, dd, f1, f1 * r.u(.75, .9))); t += dd + r.u(0.07, 0.14)
    else:                             # 顫音
        notes = []; t = 0; f = r.u(4200, 5200)
        for k in range(r.g.integers(10, 18)):
            dd = 0.025; notes.append((t, dd, f, f * 0.82)); t += 0.04
    y = z(t + 0.2)
    for at, dd, f1, f2 in notes:
        x = T(dd); fr = np.interp(x, [0, dd * .4, dd], [f1, f2 * 1.05, f2]) * (1 + 0.02 * np.sin(2 * np.pi * 70 * x))
        tone = np.sin(2 * np.pi * np.cumsum(fr) / SR) + 0.12 * np.sin(4 * np.pi * np.cumsum(fr) / SR)
        place(y, tone * np.hanning(ns(dd)) ** 0.7, at)
    return y


@sfx('dawn')
def dawn(r):
    """好結局：天亮了。清晨的微風吹進來，近的一隻鳥唱著清亮的短句，遠處有麻雀和顫音的小鳥在回應。"""
    d = 8.0
    y = z(d)
    wind = lp(pink(r, d), 900) * slow_noise(r, d, 0.6, 0.3, 1.0) * 0.06
    y += hp(wind, 80) * curve([(0, 0), (1.5, 1), (d, 1)], d)
    plan = [(0.8, 'whistle', .9, 0), (2.2, 'chirp', .3, 1), (3.0, 'whistle', .8, 0), (3.6, 'trill', .25, 1),
            (4.6, 'chirp', .35, 1), (5.4, 'whistle', .7, 0), (6.3, 'chirp', .25, 1), (6.8, 'trill', .2, 1), (7.1, 'whistle', .4, 1)]
    for at, k, g, far in plan:
        b = bird_phrase(r, k)
        if far: b = lp(b, 3500) * 0.7
        place(y, b * g * 0.25, at + r.u(-.1, .1))
    y *= adsr(len(y), 1.0, 1.0)
    return loud(y, -19)


# =====================================================================
# 背景音樂：32 秒無縫循環
# 做法：所有事件都放進「環狀」緩衝區（超出結尾就繞回開頭），噪音直接生成剛好一圈長的，
# 濾波器跑兩圈取第二圈、殘響用環狀摺積——所以頭尾天生接得起來，不用交叉淡入。
# =====================================================================
LOOP = 32.0


def loop_filter(x, fn):
    y = fn(np.concatenate([x, x])); return y[len(x):]


def circ_reverb(r, x, rt=2.0, wet=0.35, damp=3500, pre=0.025):
    n = len(x); m = min(ns(rt * 1.6), n - 1); xs = np.arange(m) / SR
    ir = r.n(m) * np.exp(-6.9 * xs / rt); ir = lp(ir, damp); ir[:ns(pre)] = 0
    ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
    w = np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(ir, n), n)
    return x * (1 - wet * 0.4) + w * wet


def lfo(d, cycles, phase=0.0):
    """一圈剛好 cycles 次的慢速正弦（0～1），保證循環接得起來。"""
    return 0.5 + 0.5 * np.sin(2 * np.pi * cycles * T(d) / d + phase)


def string_note(r, f, d, g=1.0, att=1.2, rel=1.6):
    """弦樂鋪底的一個音：三把微微走音的鋸齒波，各自有顫音。"""
    x = T(d); y = np.zeros(len(x)); K = max(2, min(18, int(3500 / f)))
    for det in (-0.006, 0.0, 0.0055):
        vib = 1 + 0.0025 * np.sin(2 * np.pi * r.u(4.2, 5.8) * x + r.u(0, 6.28))
        ph = 2 * np.pi * np.cumsum(f * (1 + det) * vib) / SR + r.u(0, 6.28)
        for k in range(1, K + 1): y += np.sin(k * ph) / k
    return y * adsr(len(x), att, rel) * g / 3


def choir_src(r, f, d, g=1.0, att=1.5, rel=1.8):
    """合唱「嗚——」的一個聲部（只有聲帶，共振峰之後一起加）。"""
    vib = 1 + 0.004 * np.sin(2 * np.pi * r.u(4.5, 5.5) * T(d) + r.u(0, 6.28))
    return glottal(r, f * vib, adsr(ns(d), att, rel) * g, oq=0.7, jitter=0.004, shimmer=0.03, breath=0.25)


def chord_layer(r, chords, sec, d, kind, oct_shift=0, g=1.0, overlap=2.2, voices=None):
    """chords：每個和弦的音名；一圈 len(chords)*sec 秒，可以重複 d/(len*sec) 次。"""
    y = z(d); reps = int(round(d / (len(chords) * sec)))
    for rep in range(reps):
        for i, ch in enumerate(chords):
            at = (rep * len(chords) + i) * sec
            for n in (voices(ch) if voices else ch):
                f = hz(n) * 2 ** oct_shift
                if kind == 'string': note = string_note(r, f, sec + overlap, g / len(ch))
                elif kind == 'choir': note = choir_src(r, f, sec + overlap, g / len(ch))
                elif kind == 'organ': note = organ_pipe(r, f, sec + overlap, g / len(ch), 'flute', chiff=0.25) * adsr(ns(sec + overlap), 0.6, 1.2)
                place_wrap(y, note, at - overlap * 0.4)
    return y


def wind_loop(r, d, lo=150, hi=1400, gusts=3, g=1.0, whistle=0.0):
    n = ns(d)
    w = colored_loop(r, n, lambda f: (f > lo) * (f < hi) / np.sqrt(f))
    env = 0.35 + 0.65 * lfo(d, gusts, r.u(0, 6)) * lfo(d, gusts * 2 + 1, r.u(0, 6))
    y = w * env
    if whistle:                                       # 風吹過縫隙的口哨聲：窄頻、音高跟著風勢飄
        fc = 700 + 500 * lfo(d, gusts, 1.0)
        wh = loop_filter(colored_loop(r, n, lambda f: (f > 300) * (f < 2000) * 1.0), lambda x: lp_var(x, np.tile(fc, 2)))
        wh = loop_filter(wh, lambda x: bp(x, 600, 1300, 2))
        y = y + wh * whistle * env ** 2
    return y * g


def mix(*layers):
    """layers：(訊號, dB)。每一層先調到「最大 0.4 秒響度」＝ dB，再相加（稀疏的事件也能照聽感排大小）。"""
    out = 0
    for x, db in layers:
        out = out + x * 10 ** ((db - st_max_db(x)) / 20)
    return out


def finish_loop(y, rms_db=-19.0):
    y = y * 10 ** ((rms_db - 20 * np.log10(np.sqrt(np.mean(y ** 2)) + 1e-12)) / 20)
    pk = np.abs(y).max()
    if pk > 0.89: y = np.tanh(y / 0.89 * 0.9) * 0.89 / np.tanh(0.9)
    return y


@sfx('amb_gate')
def amb_gate(r):
    """莊園大門外：D 小調（Dm7 → B♭maj7 → Gm7 → A7♭9）。低沉的弦樂、很遠的合唱「嗚——」，零星幾聲鐘琴，夜風吹過鐵門。"""
    d = LOOP
    C = [['D3', 'F3', 'A3', 'C4'], ['Bb2', 'D3', 'F3', 'A3'], ['G2', 'Bb2', 'D3', 'F3'], ['A2', 'C#3', 'G3', 'Bb3']]
    strings = loop_filter(chord_layer(r, C, 4, d, 'string', g=0.9), lambda x: lp(x, 900, 2))
    bass = z(d)
    for k, n in enumerate(['D2', 'Bb1', 'G1', 'A1'] * 2): place_wrap(bass, string_note(r, hz(n), 6.2, 0.5), k * 4 - 0.9)
    bass = loop_filter(bass, lambda x: lp(x, 300, 2))
    ch = chord_layer(r, C, 4, d, 'choir', oct_shift=1, g=0.6, voices=lambda c: c[1:3])
    F, B = VOWEL['u_f']
    choir = loop_filter(ch, lambda x: formant_filter(x, F, B))
    cel = z(d)
    for at, n, g in ((1.5, 'C6', .5), (5.2, 'A5', .4), (9.6, 'F5', .45), (13.1, 'Bb5', .5), (14.6, 'C#6', .35),
                     (18.4, 'D6', .4), (22.9, 'A5', .35), (26.3, 'G5', .4), (29.8, 'E5', .45), (30.6, 'C#6', .3)):
        place_wrap(cel, tine(r, hz(n), 3.0, g), at)
    wind = wind_loop(r, d, 120, 1600, 3, 1.0, whistle=0.25)
    y = mix((strings, 0), (bass, -5), (choir, -9), (cel, -9), (wind, -17))
    return finish_loop(circ_reverb(r, y, 2.6, 0.45, 3000))


WALTZ_A = [  # (小節, 拍, 音, 拍數) 3/4 拍，一小節 2 秒
    (0, 0, 'A4', 1), (0, 1, 'C5', 1), (0, 2, 'E5', 1), (1, 0, 'G#5', 3),
    (2, 0, 'G5', 1), (2, 1, 'E5', 1), (2, 2, 'C5', 1), (3, 0, 'A4', 3),
    (4, 0, 'A5', 1), (4, 1, 'G5', 1), (4, 2, 'F5', 1), (5, 0, 'E5', 2), (5, 2, 'C5', 1),
    (6, 0, 'B4', 1), (6, 1, 'D5', 1), (6, 2, 'G#5', 1), (7, 0, 'B5', 2),
    (8, 0, 'E5', 1), (8, 1, 'A5', 1), (8, 2, 'C6', 1), (9, 0, 'B5', 3),
    (10, 0, 'A5', 1), (10, 1, 'G5', 1), (10, 2, 'E5', 1), (11, 0, 'C6', 2), (11, 2, 'A5', 1),
    (12, 0, 'F5', 1), (12, 1, 'A5', 1), (12, 2, 'C6', 1), (13, 0, 'E6', 2), (13, 2, 'D6', 1),
    (14, 0, 'D6', 1), (14, 1, 'B5', 1), (14, 2, 'G#5', 1), (15, 0, 'E5', 2),
]
WALTZ_CH = [('A3', ['C4', 'E4', 'G#4']), ('A3', ['C4', 'E4', 'G4']), ('F3', ['A3', 'C4', 'E4']), ('E3', ['G#3', 'B3', 'D4'])]


@sfx('amb_hall')
def amb_hall(r):
    """大廳：壞掉的八音盒慢圓舞曲（A 小調：Am(maj7) → Am7 → Fmaj7 → E7）。
    壞在哪：C6 那根簧片永遠低了快半音、D5 那根斷了只剩「喀」一聲、節奏有一點拖，偶爾漏一個音。底下有很淡的弦樂。"""
    d = LOOP; beat = 2.0 / 3
    BROKEN_FLAT = {'C6': -0.42, 'G#5': -0.15}; DEAD = {'D5'}
    mb = z(d)
    def note(at, n, g):
        if r.u() < 0.03: return                      # 偶爾漏一個音
        if n in DEAD:
            place_wrap(mb, hp(burst(r, 0.003, 0.0006), 2000) * 0.25 * g, at); return
        place_wrap(mb, tine(r, hz(n), 2.4, g, BROKEN_FLAT.get(n, 0) + r.u(-.03, .03)), at)
    for bar, b, n, length in WALTZ_A:
        at = bar * 2.0 + b * beat + r.u(-0.012, 0.03) + (0.06 if b == 2 else 0)   # 第三拍總是晚一點：發條在拖
        note(at, n, 0.75 if b == 0 else 0.6)
    for bar in range(16):
        bass, chord = WALTZ_CH[(bar // 2) % 4]
        note(bar * 2.0 + r.u(0, .02), bass, 0.5)
        for b in (1, 2):
            for cn in chord[(b - 1):(b + 1)]:
                note(bar * 2.0 + b * beat + r.u(0, .025) + (0.06 if b == 2 else 0), cn, 0.22)
    gear = z(d)                                       # 發條齒輪：很小聲、一直在
    for k in range(int(d * 14)):
        place_wrap(gear, hp(burst(r, 0.0008, 0.0002), 4000) * 0.018 * r.u(.5, 1), k / 14)
    pad = loop_filter(chord_layer(r, [[c[0]] + c[1][:2] for c in WALTZ_CH], 4, d, 'string', -1, 0.5), lambda x: lp(x, 600, 2))
    y = mix((mb, 0), (gear, -32), (pad, -15))
    return finish_loop(circ_reverb(r, y, 2.2, 0.4, 4500))


def heartbeat(r, g=1.0):
    y = z(0.7)
    for at, f, gg, tau in ((0, 52, 1.0, 0.07), (0.27, 64, 0.7, 0.05)):
        x = T(0.3)
        th = np.sin(2 * np.pi * np.cumsum(f * (1 + 0.4 * np.exp(-x / 0.02))) / SR) * expdec(0.3, tau, 0.006)
        place(th, lp(burst(r, 0.06, 0.02), 250) * 0.6, 0.002)     # 讓小喇叭也聽得到的「咚」
        place(y, th * gg, at)
    return y * g


@sfx('amb_cellar')
def amb_cellar(r):
    """地窖：C 小調低音（Cm7 → A°7 → Fm7 → G7♭9），底下是心跳——一分鐘 60 下，「咚—咚」。
    遠處偶爾一滴水、水管低低地鳴一聲；石頭房間短而密的殘響。"""
    d = LOOP
    C = [['C3', 'Eb3', 'G3', 'Bb3'], ['A2', 'C3', 'Eb3', 'Gb3'], ['F2', 'Ab2', 'C3', 'Eb3'], ['G2', 'B2', 'F3', 'Ab3']]
    pad = loop_filter(chord_layer(r, C, 4, d, 'string', -1, 0.9), lambda x: lp(x, 420, 2))
    hb = z(d)
    for k in range(32): place_wrap(hb, heartbeat(r, 1.0 if k % 4 else 1.15), k * 1.0)
    rum = colored_loop(r, ns(d), lambda f: (f > 25) * (f < 120) / f) * 0.15 * (0.6 + 0.4 * lfo(d, 2))
    ev = z(d)
    for at, f in ((3.3, 1100), (11.8, 1350), (19.1, 950), (27.4, 1250)):
        place_wrap(ev, drip(r, 0.12, f), at)
    groan = string_note(r, 46.2, 5.0, 0.25, 1.5, 2.5) * (1 + 0.3 * np.sin(2 * np.pi * 3 * T(5.0)))
    gr = z(d); place_wrap(gr, lp(groan, 300), 21.0)
    pad = pad + gr * 10 ** ((st_max_db(pad) - 8 - st_max_db(gr)) / 20)
    drips = z(d); place_wrap(drips, ev, 0)
    y = mix((pad, -3), (hb, 0), (rum, -12), (drips, -17))
    return finish_loop(circ_reverb(r, y, 0.9, 0.3, 2500), -19.5)


@sfx('amb_chapel')
def amb_chapel(r):
    """禮拜堂：很輕的管風琴（E 小調：Em7 → Cmaj7 → Am7 → B7），長笛音栓，像有人在很遠的地方慢慢按著和弦；
    破掉的彩繪玻璃窗有風吹過；石頭禮拜堂的殘響很長。"""
    d = LOOP
    C = [['E3', 'G3', 'B3', 'D4'], ['C3', 'E3', 'G3', 'B3'], ['A2', 'C3', 'E3', 'G3'], ['B2', 'D#3', 'F#3', 'A3']]
    org = chord_layer(r, C, 4, d, 'organ', g=1.0)
    ped = z(d)
    for k, n in enumerate(['E2', 'C2', 'A1', 'B1'] * 2):
        place_wrap(ped, organ_pipe(r, hz(n), 5.6, 0.5, 'diapason', 0.2) * adsr(ns(5.6), 0.8, 1.3), k * 4 - 0.8)
    mel = z(d)
    for at, n in ((2.0, 'D5'), (6.0, 'B4'), (10.0, 'G4'), (14.0, 'A4'), (15.3, 'D#5'), (18.0, 'E5'), (22.0, 'C5'), (26.0, 'E5'), (29.5, 'F#5')):
        place_wrap(mel, organ_pipe(r, hz(n), 2.6, 0.18, 'flute', 0.4) * adsr(ns(2.6), 0.3, 1.0), at)
    y = mix((org, 0), (ped, -4), (mel, -7))
    y = loop_filter(y, lambda x: lp(x, 2500, 2))
    y = mix((y, 0), (wind_loop(r, d, 300, 2500, 2, 1.0, whistle=0.4), -20))
    return finish_loop(circ_reverb(r, y, 4.2, 0.55, 2800))


def bowed_bell(r, f, d, g=1.0):
    """被拉弓拉響的鐘：鐘的泛音結構（hum、prime、小三度、五度、八度），但沒有敲擊，慢慢浮出來又沉下去。"""
    x = T(d); y = np.zeros(len(x))
    for ratio, a in ((0.5, 0.8), (1.0, 1.0), (1.19, 0.45), (1.5, 0.35), (2.0, 0.5), (2.66, 0.2), (3.0, 0.15)):
        y += a * np.sin(2 * np.pi * f * ratio * x * (1 + r.u(-.0015, .0015)) + r.u(0, 6.28)) * (0.6 + 0.4 * np.sin(2 * np.pi * r.u(.1, .3) * x + r.u(0, 6)))
    return y * adsr(len(x), d * 0.4, d * 0.45) * g


@sfx('amb_tower')
def amb_tower(r):
    """鐘塔：B 小調（Bm7 → Gmaj7 → C♯m7♭5 → F♯7）。低沉的弦樂，上面浮著「被拉響的鐘」——有鐘的泛音、沒有敲擊
    （鐘塔真正敲的鐘只用來計分，所以這裡不敲）。高處的風很大，鐘繩偶爾吱一聲。"""
    d = LOOP
    C = [['B2', 'D3', 'F#3', 'A3'], ['G2', 'B2', 'D3', 'F#3'], ['C#3', 'E3', 'G3', 'B3'], ['F#2', 'A#2', 'C#3', 'E3']]
    pad = loop_filter(chord_layer(r, C, 4, d, 'string', -1, 0.8), lambda x: lp(x, 700, 2))
    bells = z(d)
    for k, n in enumerate(['B3', 'G3', 'C#4', 'F#3', 'D4', 'B3', 'E4', 'A#3']):
        place_wrap(bells, bowed_bell(r, hz(n), 7.0, 0.35), k * 4 - 1.5)
    rope = z(d)
    for at in (7.3, 23.8):
        rate = curve([(0, 0), (0.1, 25), (0.5, 70), (0.9, 30), (1.1, 0)], 1.2, 0.03)
        p = stickslip(r, rate, curve([(0, 0), (0.1, 1), (1.0, .6), (1.2, 0)], 1.2), 0.15, 20, 0.3)
        place_wrap(rope, resonators(p, [(210, .02, 1), (380, .015, .8), (640, .01, .5)]) * 0.25, at)
    y = mix((pad, 0), (bells, -2), (rope, -15), (wind_loop(r, d, 250, 3500, 3, 1.0, whistle=0.5), -15))
    return finish_loop(circ_reverb(r, y, 3.0, 0.45, 3000))


def make(sid):
    """給 make_sounds.py 用：這裡有這個 id 就回傳波形（48 kHz 單聲道 float），沒有就回傳 None。"""
    fn = SFX.get(sid)
    if fn is None: return None
    return fn(R(sid))

#!/usr/bin/env python3
"""產生動畫 clip（要 ffmpeg）：

牆面（art/arena/，H.264 mp4，1920×1080）
  gateOpen.mp4   大門打開＋慢慢往門推近到 1.45 倍（8 秒），之後停在最後一格（總長 33 秒，Arena 預設會循環，留長一點不會重播）
  gateEnter.mp4  從打開的門 zoom 進去、門裡的光蓋滿、收黑（3.4 秒），之後全黑（總長 24 秒）
地板（art/floor/，HAP Alpha mov，2048×2048，透明背景；Arena 原生支援）
  arrow_on.mov   往前的箭頭：從腳下往前長出來
  arrowL_on.mov  往前再左轉的彎箭頭
  arrowR_on.mov  往前再右轉的彎箭頭
  （2.2 秒一輪，Arena 循環播放；dim／gold／red 還是靜態 png）
模擬器（web/img/）：門的兩段用靜態圖，箭頭用動態 webp。

來源：../美術素材/art169/01-莊園外觀/（4K 原檔，zoom 進去才清楚）
重跑：npm run motion（或 python tools/make_motion.py）
"""
import os, math, subprocess
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GATE = os.path.join(os.path.dirname(ROOT), '美術素材', 'art169', '01-莊園外觀')
OUT_A, OUT_F, OUT_W = (os.path.join(ROOT, *p) for p in (('art', 'arena'), ('art', 'floor'), ('web', 'img')))
FPS, W, H, N = 30, 1920, 1080, 2048

def ease_out(x): return 1 - (1 - x) ** 3
def ease_in(x): return x ** 2.4
def clamp(x): return max(0.0, min(1.0, x))

def encode(frames, out, args, hold=0, size=(W, H), alpha=False):
    pix = 'rgba' if alpha else 'rgb24'
    vf = f'tpad=stop_mode=clone:stop_duration={hold}' if hold else 'null'
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', pix, '-s', f'{size[0]}x{size[1]}', '-r', str(FPS), '-i', '-',
                          '-vf', vf, *args, out], stdin=subprocess.PIPE)
    for im in frames: p.stdin.write(im.convert('RGBA' if alpha else 'RGB').tobytes())
    p.stdin.close()
    if p.wait(): raise SystemExit('ffmpeg 失敗：' + out)
    print('  ', os.path.relpath(out, ROOT), f'{os.path.getsize(out) / 1e6:.1f} MB')
H264 = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-pix_fmt', 'yuv420p', '-g', '15', '-movflags', '+faststart']

# ---------------- 大門 ----------------
def gate():
    bg = Image.open(os.path.join(GATE, '莊園外觀-背景.png')).convert('RGBA')
    door = Image.open(os.path.join(GATE, '物件', '莊園外觀-半開大門.png')).convert('RGBA')
    glow = Image.open(os.path.join(GATE, '物件', '莊園外觀-門縫光.png')).convert('RGBA')
    SW, SH = bg.size
    bx = door.getchannel('A').getbbox(); dc = ((bx[0] + bx[2]) / 2 / SW, (bx[1] + bx[3]) / 2 / SH)   # 門的中心（比例）
    opened = bg.copy(); opened.alpha_composite(door); opened.alpha_composite(glow)
    opened = opened.convert('RGB'); closed = bg.convert('RGB')

    def view(src, z, toward=1.0):                     # z 倍放大，中心從畫面中央往門移（toward＝0～1）
        cx = .5 + (dc[0] - .5) * toward; cy = .5 + (dc[1] - .5) * toward
        w, h = SW / z, SH / z
        x0 = min(max(cx * SW - w / 2, 0), SW - w); y0 = min(max(cy * SH - h / 2, 0), SH - h)
        return src.resize((W, H), Image.BICUBIC, box=(x0, y0, x0 + w, y0 + h))

    # gateOpen：門在 1.5 秒內打開（光從門縫亮起來），8 秒內慢慢推近到 1.25 倍
    fr = []
    for i in range(8 * FPS):
        t = i / FPS; z = 1 + .45 * ease_out(clamp(t / 8)); k = clamp(t / 1.5)
        fr.append(Image.blend(view(closed, z, .8 * ease_out(clamp(t / 8))), view(opened, z, .8 * ease_out(clamp(t / 8))), k * k * (3 - 2 * k)))
    encode(fr, os.path.join(OUT_A, 'gateOpen.mp4'), H264, hold=25)
    fr[-1].resize((1024, 576)).save(os.path.join(OUT_W, 'gateOpen.webp'), quality=80)

    # gateEnter：3 秒 zoom 到 6 倍（往門中心），2.2 秒起門裡的暖光蓋滿，2.7–3.4 秒收黑
    warm = Image.new('RGB', (W, H), (255, 214, 140)); black = Image.new('RGB', (W, H), (0, 0, 0))
    fr = []
    for i in range(int(3.4 * FPS)):
        t = i / FPS; e = ease_in(clamp(t / 3)); im = view(opened, 1 + 5 * e, clamp(t / 1.2))
        im = Image.blend(im, warm, clamp((t - 2.2) / .6) * .85)
        fr.append(Image.blend(im, black, clamp((t - 2.7) / .7)))
    fr.append(black)
    encode(fr, os.path.join(OUT_A, 'gateEnter.mp4'), H264, hold=20)
    view(opened, 1.6, .7).resize((1024, 576)).save(os.path.join(OUT_W, 'gateEnter.webp'), quality=80)

# ---------------- 地板箭頭 ----------------
ON = (255, 226, 150)
def path_pts(kind):                                 # 圖的上緣＝前方（牆面）。從腳下往前，左／右轉的轉一個圓角
    cx = N / 2
    if kind == 'f': return [(cx, N * .62 - N * .54 * s / 40) for s in range(41)]
    r = N * .22; y1 = N * .40; pts = [(cx, N * .62 - (N * .62 - y1) * s / 16) for s in range(17)]
    sg = -1 if kind == 'l' else 1
    for s in range(1, 25):                          # 四分之一圓
        a = math.pi / 2 * s / 24; pts.append((cx + sg * (r - r * math.cos(a)), y1 - r * math.sin(a)))
    ex = cx + sg * r; ey = y1 - r; end = N * .07 if sg < 0 else N * .93
    pts += [(ex + (end - ex) * s / 12, ey) for s in range(1, 13)]
    return pts
def cut(pts, frac):                                 # 沿路徑取前 frac 的長度
    seg = [math.dist(a, b) for a, b in zip(pts, pts[1:])]; L = sum(seg) * frac; out = [pts[0]]
    for (a, b), d in zip(zip(pts, pts[1:]), seg):
        if L <= 0: break
        if d <= L: out.append(b); L -= d
        else: out.append((a[0] + (b[0] - a[0]) * L / d, a[1] + (b[1] - a[1]) * L / d)); L = 0
    return out
def arrow_frame(kind, t):
    grow = ease_out(clamp(t / 1.1)); fade = 1 - clamp((t - 1.8) / .4)
    pulse = .85 + .15 * math.sin(2 * math.pi * clamp((t - 1.1) / .7)) if t > 1.1 else .85
    pts = cut(path_pts(kind), max(grow, .02))
    a = Image.new('L', (N, N), 0); d = ImageDraw.Draw(a)
    d.line(pts, fill=255, width=96, joint='curve')
    (x1, y1), (x0, y0) = pts[-1], pts[-2] if len(pts) > 1 else (pts[-1][0], pts[-1][1] + 1)
    ang = math.atan2(y1 - y0, x1 - x0); L, Wd = 190, 150   # 箭頭頭
    tip = (x1 + math.cos(ang) * L * .55, y1 + math.sin(ang) * L * .55)
    back = (x1 - math.cos(ang) * L * .45, y1 - math.sin(ang) * L * .45)
    d.polygon([tip, (back[0] - math.sin(ang) * Wd, back[1] + math.cos(ang) * Wd), (back[0] + math.sin(ang) * Wd, back[1] - math.cos(ang) * Wd)], fill=255)
    halo = a.filter(ImageFilter.GaussianBlur(40)).point(lambda v: int(v * .55))
    al = Image.composite(a, halo, a).point(lambda v: int(v * .92 * pulse * fade))
    return Image.merge('RGBA', (*Image.new('RGB', (N, N), ON).split(), al))
def arrows():
    HAP = ['-c:v', 'hap', '-format', 'hap_alpha', '-compressor', 'snappy']
    for kind, name in (('f', 'arrow_on'), ('l', 'arrowL_on'), ('r', 'arrowR_on')):
        fr = [arrow_frame(kind, i / FPS) for i in range(int(2.2 * FPS))]
        encode(fr, os.path.join(OUT_F, name + '.mov'), HAP, size=(N, N), alpha=True)
        small = [im.resize((512, 512)) for im in fr[::2]]
        small[0].save(os.path.join(OUT_W, 'floor_' + name + '.webp'), save_all=True, append_images=small[1:], duration=int(2000 / FPS), loop=0, quality=70)

if __name__ == '__main__':
    print('大門動畫…'); gate()
    print('地板箭頭動畫…'); arrows()

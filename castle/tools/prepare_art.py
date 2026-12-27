#!/usr/bin/env python3
"""把美術組的分層圖整理成 Arena 和模擬器用的圖層。

來源：../美術素材/art169/（雲端的 16:9 版原檔，不改它；沒有就用舊的正方形 ../美術素材/art/）
輸出：art/arena/<clip>.png   1920×1080（16:9），給 wall 的 Arena（檔名＝docs/Arena圖層表.md 裡的 clip 名稱）
      art/floor/<clip>.png    2048×2048，給 floor 的 Arena（目前是我們做的佔位圖）
      web/img/<clip>.webp    1024×576，給網頁模擬器
      轉場影片 art/arena/trans1.mp4、trans2.mp4 是 ffmpeg 從 ../美術素材/影片原檔/ 轉成 1080p 的（見 README）

處理：地窖右牆＝左牆左右翻轉；鐘塔背景的洋紅窗戶去背（窗外景墊在下面）；
      鐘塔三個符號各做三種狀態（對＝金、錯＝紅、未揭曉＝暗）；禮拜堂的祭壇暖光＋地面反光合成一層。
美術更新後重新跑一次：npm run art（或 python tools/prepare_art.py）
"""
import os, sys
from PIL import Image, ImageEnhance, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(os.path.dirname(ROOT), '美術素材', 'art169')
if not os.path.isdir(SRC): SRC = os.path.join(os.path.dirname(ROOT), '美術素材', 'art')
OUT_A = os.path.join(ROOT, 'art', 'arena')
OUT_W = os.path.join(ROOT, 'web', 'img')
N = 2048                  # 地板（正方形）
WS = (1920, 1080)         # 牆面（場館投影是 16:9）
SQ = os.path.basename(SRC) == 'art'   # 舊的正方形原檔
if SQ: WS = (N, N)

def load(rel):
    im = Image.open(os.path.join(SRC, rel)).convert('RGBA')
    return im if im.size == WS else im.resize(WS, Image.LANCZOS)
def flip(im): return im.transpose(Image.FLIP_LEFT_RIGHT)
def over(*ims):
    out = ims[0].copy()
    for im in ims[1:]: out.alpha_composite(im)
    return out
def key_magenta(im):                 # 洋紅（約 255,0,255）→ 透明，邊緣柔一點
    px = im.load(); w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            m = min(r, b) - g        # 越洋紅越大
            if m > 60: px[x, y] = (r, g, b, 0 if m > 120 else int(a * (120 - m) / 60))
    return im
def tint(im, rgb, amount, glow=False, alpha=1.0):
    r, g, b, a = im.split()
    base = Image.merge('RGB', (r, g, b))
    col = Image.new('RGB', im.size, rgb)
    mixed = Image.blend(base, col, amount)
    out = Image.merge('RGBA', (*mixed.split(), a.point(lambda v: int(v * alpha))))
    if glow:                         # 外光暈
        halo = Image.new('RGBA', im.size, rgb + (0,))
        halo.putalpha(a.filter(ImageFilter.GaussianBlur(18)).point(lambda v: int(v * .7)))
        out = over(halo, out)
    return out

ANIM_FLOOR = {'arrow_on', 'arrowL_on', 'arrowR_on'}   # 這三個在模擬器用動畫 webp（tools/make_motion.py 做）
def floor_webp(k, im):                               # 模擬器的地板：web/img/floor_<clip>.webp（600×600）
    if k not in ANIM_FLOOR: im.resize((600, 600), Image.LANCZOS).save(os.path.join(OUT_W, 'floor_' + k + '.webp'), quality=80, method=4)

P = {'gate': '01-莊園外觀/', 'hall': '02-大廳/', 'cellar': '03-地窖/', 'chapel': '04-禮拜堂/', 'tower': '05-鐘塔/'}
def o(scene, name): return load(P[scene] + '物件/' + name + '.png')

def build():
    c = {}
    c['gate'] = load(P['gate'] + '莊園外觀-背景.png')
    c['gateDoor'] = o('gate', '莊園外觀-半開大門'); c['gateGlow'] = o('gate', '莊園外觀-門縫光')
    c['hall'] = load(P['hall'] + '大廳-背景.png')
    for k, n in [('woman', '大廳-女人畫像-哭泣'), ('womanRest', '大廳-女人畫像-安息'), ('man', '大廳-男人畫像-微笑'),
                 ('manGrin', '大廳-男人畫像-咧笑'), ('crack', '大廳-畫像玻璃裂痕'), ('boxC', '大廳-八音盒-闔上'), ('boxO', '大廳-八音盒-打開')]:
        c[k] = o('hall', n)
    c['cellar'] = load(P['cellar'] + '地窖-背景.png')
    wall, broken, bricks = o('cellar', '地窖-完整封磚'), o('cellar', '地窖-破牆'), o('cellar', '地窖-碎磚')
    c.update(wallL=wall, wallR=flip(wall), brokenL=broken, brokenR=flip(broken), bricksL=bricks, bricksR=flip(bricks))
    # 玻璃裂痕原檔幾乎全透明（平均不透明度 3/255），投影看不到：加粗、提亮、不透明度放大（大廳的線索）
    cr = o('hall', '大廳-畫像玻璃裂痕'); a = cr.getchannel('A').point(lambda v: min(170, v * 5)).filter(ImageFilter.MaxFilter(3 if SQ else 5)).filter(ImageFilter.GaussianBlur(1.2))
    c['crack'] = Image.merge('RGBA', (*Image.new('RGB', cr.size, (205, 212, 196)).split(), a))
    c['chain'] = o('cellar', '地窖-斷鐵鏈'); c['scratch'] = o('cellar', '地窖-求救刮痕')
    c['chapel'] = load(P['chapel'] + '禮拜堂-背景.png')
    c['candle'] = o('chapel', '禮拜堂-主蠟燭與燭芯'); c['flameS'] = o('chapel', '禮拜堂-弱火苗'); c['flameB'] = o('chapel', '禮拜堂-旺火苗')
    c['warmGlow'] = over(o('chapel', '禮拜堂-祭壇暖光'), o('chapel', '禮拜堂-地面反光'))
    c['doorShadow'] = o('chapel', '禮拜堂-門下雙腳影'); c['beast'] = o('chapel', '禮拜堂-野獸投影')
    print('鐘塔背景去背（比較久）…', flush=True)
    c['tower'] = key_magenta(load(P['tower'] + '鐘塔-背景.png'))
    c['night'] = o('tower', '鐘塔-原本背景'); c['dawnSky'] = o('tower', '鐘塔-好結局黎明窗景'); c['fireSky'] = o('tower', '鐘塔-壞結局失火窗景')
    c['bell'] = o('tower', '鐘塔-古鐘與鐘舌'); c['bellCrack'] = o('tower', '鐘塔-鐘面裂紋')
    for i, n in enumerate(['鐘塔-揭曉符號-磚塊', '鐘塔-揭曉符號-畫框', '鐘塔-揭曉符號-蠟燭']):   # 0 地窖、1 大廳、2 禮拜堂（同 content.js 的 sym）
        s = o('tower', n)
        c[f'symG{i}'] = tint(s, (255, 205, 90), .35, glow=True)
        c[f'symR{i}'] = tint(s, (200, 30, 40), .6, glow=True)
        c[f'symD{i}'] = tint(ImageEnhance.Brightness(s).enhance(.45), (20, 24, 20), .3, alpha=.6)
    return c

# ---------- 我們自己做的圖層（不是美術組的）：純色疊層、驚嚇閃光、地板佔位 ----------
from PIL import ImageDraw, ImageChops, ImageEnhance, ImageFilter
import random
def solid(rgb, a=255, size=None): return Image.new('RGBA', size or (N, N), rgb + (a,))

def own_wall():
    return {k: solid(rgb, size=WS) for k, rgb in {'dimBlack': (0, 0, 0), 'redTint': (106, 0, 16), 'moonLight': (36, 64, 106),
            'brightTint': (255, 241, 204), 'black': (0, 0, 0), 'redFlash': (163, 0, 15)}.items()}

def own_floor():
    """地板佔位：石板、只亮中央一條路（上方＝前方，接牆面）。美術組做了正式地板就換掉 floor.png。"""
    rnd = random.Random(5); f = {}
    im = Image.new('RGBA', (N, N), (12, 14, 11, 255)); d = ImageDraw.Draw(im)
    for y in range(0, N, 128):                       # 石板
        off = 64 if (y // 128) % 2 else 0
        for x in range(-off, N, 160):
            v = rnd.randint(34, 52); d.rectangle([x + 4, y + 4, x + 156, y + 124], fill=(v, v + 3, v - 4, 255))
    mask = Image.new('L', (N, N), 0); md = ImageDraw.Draw(mask)
    for x in range(N):                               # 中央亮、兩側黑
        t = abs(x - N / 2) / (N / 2); md.line([(x, 0), (x, N)], fill=int(255 * max(0, 1 - t * 1.6) ** 1.4))
    f['floor'] = Image.composite(im, solid((0, 0, 0)), mask.filter(ImageFilter.GaussianBlur(40)))
    for k, rgb in (('hall', (190, 120, 40)), ('cellar', (40, 120, 120)), ('chapel', (70, 90, 150))):
        t = Image.new('RGBA', (N, N), rgb + (0,)); t.putalpha(mask.point(lambda v: int(v * .35))); f['tint_' + k] = t
    sh = Image.new('L', (N, N), 0); sd = ImageDraw.Draw(sh)   # 影子：從中央往前方（上）拉長
    sd.ellipse([N / 2 - 90, N * .08, N / 2 + 90, N * .42], fill=230); sd.ellipse([N / 2 - 55, N * .02, N / 2 + 55, N * .12], fill=230)
    f['shadow'] = Image.merge('RGBA', (*solid((0, 0, 0)).split()[:3], sh.filter(ImageFilter.GaussianBlur(25))))
    def arrow(rgb, a):                              # 箭頭畫在前方（上緣）；左右兩層在 Arena 用圖層旋轉 −90°／+90°
        im = Image.new('RGBA', (N, N), (0, 0, 0, 0)); ad = ImageDraw.Draw(im)
        cx, top = N / 2, N * .06
        ad.polygon([(cx, top), (cx - 120, top + 150), (cx - 45, top + 150), (cx - 45, top + 330), (cx + 45, top + 330), (cx + 45, top + 150), (cx + 120, top + 150)], fill=rgb + (a,))
        return im
    for k, (rgb, a) in dict(dim=((200, 190, 160), 90), on=((255, 226, 150), 235), gold=((255, 200, 60), 255), red=((220, 40, 50), 255)).items():
        im = arrow(rgb, a)                           # 畫在前方（上緣）；左、右兩組直接轉好（場館的 Arena 不能用 HTTP 旋轉圖層）
        f['arrow_' + k] = im; f['arrowL_' + k] = im.rotate(90); f['arrowR_' + k] = im.rotate(-90)
    shadow = f.pop('shadow')                          # 影子：8 個方向各一張（方位角順時針，0＝前方＝圖的上緣、90＝右邊）
    for az in range(0, 360, 45): f[f'shadow_{az}'] = shadow.rotate(-az)
    # 美術組的正式地板（有檔案就用，蓋掉上面的佔位）：floor＝莊園（底層）；tint_<房間>＝那個房間整張地板，疊在底層上面
    FL = {'floor': 'gate', 'tint_hall': 'hall', 'tint_cellar': 'cellar', 'tint_chapel': 'chapel', 'tint_tower': 'tower'}
    for k, scene in FL.items():
        cand = [fn for fn in (os.listdir(os.path.join(SRC, P[scene])) if os.path.isdir(os.path.join(SRC, P[scene])) else []) if '地板底圖' in fn]
        if cand: f[k] = Image.open(os.path.join(SRC, P[scene], sorted(cand)[-1])).convert('RGBA').resize((N, N), Image.LANCZOS)
    if 'tint_cellar' in f:                           # 地窖的線索畫在地上：三短、三長、三短的刮痕（沿著亮路，偏左＝左邊那面牆）
        im = f['tint_cellar']; sc = Image.new('RGBA', (N, N), (0, 0, 0, 0)); sd = ImageDraw.Draw(sc); rnd = random.Random(7)
        y = N * .14
        for k, L in enumerate([70, 70, 70, 230, 230, 230, 70, 70, 70]):
            x = N * .40 + rnd.uniform(-12, 12); tilt = rnd.uniform(-10, 10)
            pts = [(x - 16, y), (x + 16, y), (x + 7 + tilt, y + L), (x - 7 + tilt, y + L)]
            sd.polygon([(px + 6, py + 6) for px, py in pts], fill=(0, 0, 0, 200))     # 刻痕的陰影
            sd.polygon(pts, fill=(226, 214, 180, 235))
            y += L + (90 if k in (2, 5) else 42)                                          # 每組之間空大一點
        im.alpha_composite(sc.filter(ImageFilter.GaussianBlur(1.5)))
    if 'tint_tower' in f:                            # 黎明：鐘塔地板變暖、靠牆那頭亮起來（好結局）
        t = f['tint_tower'].convert('RGB')
        t = ImageEnhance.Brightness(Image.blend(t, ImageChops.multiply(t, Image.new('RGB', (N, N), (255, 200, 130))), .5)).enhance(1.5)
        glow = Image.new('L', (N, N), 0); ImageDraw.Draw(glow).ellipse([N * .15, -N * .45, N * .85, N * .55], fill=90)
        f['tint_dawn'] = Image.composite(Image.new('RGB', (N, N), (255, 210, 140)), t, glow.filter(ImageFilter.GaussianBlur(200))).convert('RGBA')
    # 每景共用同一條中央亮路（同美術組的合成預覽）：中間亮、兩側漸黑
    road = Image.new('L', (N, N), 0); rd = ImageDraw.Draw(road)
    for x in range(N):
        t = abs(x - N / 2) / (N / 2); v = min(1, max(0, (0.8 - t) / 0.5)); rd.line([(x, 0), (x, N)], fill=int(255 * v * v * (3 - 2 * v)))
    road = road.filter(ImageFilter.GaussianBlur(30))
    for k in list(FL) + ['tint_dawn']:
        if k in f and f[k].size == (N, N) and f[k].getextrema()[3][0] == 255:   # 只處理美術組的不透明整張圖
            f[k] = Image.composite(f[k], solid((0, 0, 0)), road)
    f['black'] = solid((0, 0, 0)); f['red'] = solid((140, 0, 12))
    return f

def main():
    if not os.path.isdir(SRC): sys.exit('找不到美術原檔資料夾：' + SRC)
    os.makedirs(OUT_A, exist_ok=True); os.makedirs(OUT_W, exist_ok=True)
    only_own = '--own' in sys.argv                  # 只重做我們自己的圖層（快）
    c = {} if only_own else build()
    c.update(own_wall())
    for k, im in c.items():
        im.save(os.path.join(OUT_A, k + '.png'), optimize=True)
        if k not in own_wall(): im.resize((1024, round(1024 * WS[1] / WS[0])), Image.LANCZOS).save(os.path.join(OUT_W, k + '.webp'), quality=82, method=4)
    out_f = os.path.join(ROOT, 'art', 'floor'); os.makedirs(out_f, exist_ok=True)
    fl = own_floor()
    for k, im in fl.items():
        im.save(os.path.join(out_f, k + '.png'), optimize=True)
        floor_webp(k, im)
    print(f'完成：牆面 {len(c)} 個（art/arena/）、地板 {len(fl)} 個（art/floor/）')

if __name__ == '__main__':
    main()

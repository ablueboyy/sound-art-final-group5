# 字幕圖片（Arena 7.16 的 Text Block 改不了字時的備案）：npm run subs
# 每句字幕一張 1920×1080 透明 PNG → art/arena/sub_NN.png（跟模擬器同樣式：上方 9%、20 字一行、思源宋體、黑色描邊）
import json, os, subprocess
from PIL import Image, ImageDraw, ImageFont, ImageFilter
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'art', 'arena')
js = "const C=require('./show/content');const {wrapLines}=require('./server/bus');console.log(JSON.stringify(C.SUB_TEXTS.map(x=>({...x,lines:wrapLines([...x.text],20).join('').split('\\n')}))))"
subs = json.loads(subprocess.check_output(['node', '-e', js], cwd=ROOT))
W, H, SIZE = 1920, 1080, 70
font = ImageFont.truetype(os.path.join(ROOT, 'fonts', 'NotoSerifTC-Medium.otf'), SIZE)
small = ImageFont.truetype(os.path.join(ROOT, 'fonts', 'NotoSerifTC-Regular.otf'), 32)
COLOR = {'devil': (233, 194, 122), 'woman': (232, 225, 240), 'prisoner': (201, 214, 196), 'whisper': (169, 169, 184), 'voice': (169, 169, 184), 'caption': (243, 234, 208)}
LABEL = {'caller': '電話', 'woman': '女人', 'prisoner': '地窖裡的人', 'voice': '樓梯的聲音', 'whisper': '耳語'}
SP = int(SIZE * 0.06)
def width(t, f, sp): return sum(f.getlength(ch) for ch in t) + sp * (len(t) - 1)
for x in subs:
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    col = COLOR.get(x['who'], (240, 240, 240)); y = int(H * 0.09)
    sp = int(SIZE * 0.2) if x['who'] == 'caption' else SP
    lab = LABEL.get(x['who'])
    if lab:
        d.text(((W - small.getlength(lab)) / 2, y), lab, font=small, fill=(150, 150, 160, 255), stroke_width=3, stroke_fill=(0, 0, 0, 255)); y += 46
    for line in x['lines']:
        lw = width(line, font, sp)
        if lw > W * 0.9: raise SystemExit(f"太寬：{line}")
        cx = (W - lw) / 2
        for ch in line:
            d.text((cx, y), ch, font=font, fill=col + (255,), stroke_width=5, stroke_fill=(0, 0, 0, 255)); cx += font.getlength(ch) + sp
        y += int(SIZE * 1.4)
    glow = img.split()[3].filter(ImageFilter.GaussianBlur(10)).point(lambda v: int(v * 0.7))   # 柔和的黑色陰影，任何背景都看得清楚
    shadow = Image.new('RGBA', (W, H), (0, 0, 0, 0)); shadow.putalpha(glow)
    Image.alpha_composite(shadow, img).save(os.path.join(OUT, x['clip'] + '.png'), optimize=True)
print(f"字幕圖片：{len(subs)} 張 → art/arena/sub_NN.png")

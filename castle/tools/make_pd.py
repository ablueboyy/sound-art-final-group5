#!/usr/bin/env python3
"""產生 pd/ 裡的 Pure Data patch（castle.pd 和它用到的 abstraction）。

用程式產生是為了不用手數物件編號；產生後的 .pd 可以直接用 Pd 打開、再手動調整。
如果之後要在 Pd 裡直接改 patch，就不要再跑這個程式（會覆蓋）。
"""
import math, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'pd')
SPK = os.path.join(OUT, 'speakers.txt')

# ---------------- 喇叭位置（pd/speakers.txt） ----------------
# Pd 開啟 castle.pd 時自己讀 speakers.txt、算每顆喇叭的音量：改完 speakers.txt 只要重開 castle.pd，不用重跑這個程式。
# 這裡只決定「最多幾個聲道」（--max，預設 64），以及在沒有 speakers.txt 時放一份預設的。
# npm run pd -- --ring 64 [--start 45] [--ccw]：寫一份「平均一圈」的 speakers.txt
#   --start：聲道 1 的方位角（預設 0＝正前方）；--ccw：編號往左（逆時針）增加
SPK_HEAD = """# 喇叭位置：一行一顆，格式「聲道 方位角 仰角」。# 開頭的是註解
# 聲道：音訊介面的輸出編號（從 1 開始，最多 {max}）
# 方位角：從觀眾站的位置看，正前方（牆面投影）＝0，順時針：右＝90、後＝180、左＝270
# 仰角：0＝耳朵高度，90＝正上方；30 以上算「頭頂」那一層。可以不寫（＝0）
# 用記事本改完存檔（UTF-8），把 castle.pd 關掉再打開就生效；或按 castle.pd 裡的「重新讀取 speakers.txt」
"""
VBUS = 16                     # 聲音先分到 16 個虛擬方向（每 22.5°）＋頭頂，再分給實際的喇叭
TOP_EL = 30
SHARP = 4                     # 保底用：方向附近都沒有喇叭時，才依「最近的」分（例如雙聲道排練）
SPREAD = 50.0                 # 聲音方向左右幾度內的喇叭一起響（越大越飽滿、方向越模糊）。
                              # 場館是四圈牆面喇叭、同一方向上下好幾顆：只用最近一顆會只有一顆在響、聽起來很小聲

def arg(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default
MAXCH = int(arg('--max', 64))
SPREAD = float(arg('--spread', SPREAD))

if '--ring' in sys.argv:
    n, st, sign = int(arg('--ring')), float(arg('--start', 0)), -1 if '--ccw' in sys.argv else 1
    if n > MAXCH: sys.exit(f'--ring {n} 超過最多聲道 {MAXCH}，請加 --max {n}')
    body = ''.join(f'{i + 1} {round((st + sign * 360 * i / n) % 360, 2):g} 0\n' for i in range(n))
    open(SPK, 'w', encoding='utf-8', newline='\n').write(SPK_HEAD.format(max=MAXCH) + f'# 平均一圈 {n} 顆：聲道 1 在 {st:g}°，往{"左" if sign < 0 else "右"}排\n' + body)
    print(f'已寫入 pd/speakers.txt：平均一圈 {n} 顆')
if not os.path.exists(SPK):
    open(SPK, 'w', encoding='utf-8', newline='\n').write(SPK_HEAD.format(max=MAXCH) + '# 預設：雙聲道（排練用）\n1 270 0\n2 90 0\n')


class Patch:
    def __init__(self, w=900, h=700, font=12):
        self.lines = [f'#N canvas 40 40 {w} {h} {font};']; self.ids = {}; self.n = 0; self.conns = []
    def _add(self, kind, name, x, y, text):
        assert name not in self.ids, f'patch 物件名稱重複：{name}'
        self.lines.append(f'#X {kind} {x} {y} {text};'); self.ids[name] = self.n; self.n += 1; return name
    def obj(self, name, x, y, text): return self._add('obj', name, x, y, text)
    def msg(self, name, x, y, text): return self._add('msg', name, x, y, text)
    def text(self, x, y, text): self.lines.append(f'#X text {x} {y} {text};'); self.n += 1
    def atom(self, name, x, y, send): return self._add('floatatom', name, x, y, f'5 0 0 0 - - {send}')
    def c(self, a, outlet, b, inlet=0): self.conns.append((a, outlet, b, inlet))
    def save(self, fn):
        body = self.lines + [f'#X connect {self.ids[a]} {o} {self.ids[b]} {i};' for a, o, b, i in self.conns]
        open(os.path.join(OUT, fn), 'w', encoding='utf-8', newline='\n').write('\n'.join(body) + '\n')

def esc(s):  # Pd 檔案格式：逗號、分號、錢號要跳脫
    return s.replace(',', ' \\,').replace(';', ' \\;').replace('$', '\\$')

# ---------------- castle-voice.pd：一個播放聲道 ----------------
# 收到：play <id> <az> <el> <gain> <loop>｜stop <id> <fade>｜allstop
# 輸出：throw~ castle-v0…castle-v15（16 個水平方向）、castle-top（頭頂）；castle-out 再分給喇叭
v = Patch(1000, 640)
v.text(20, 10, esc('castle-voice：一個播放聲道。play id az el gain loop / stop id fade / allstop'))
v.obj('in', 20, 40, 'inlet')
v.obj('route', 20, 70, 'route play stop allstop')
v.obj('up', 20, 110, 'unpack s f f f f')
# id → 開檔、播放、記住 id（給 stop 比對）
v.obj('tid', 20, 150, 't s s')
v.obj('mk', 20, 180, esc('makefilename ../sound/%s.wav'))
v.obj('lp', 20, 210, 'list prepend open')
v.obj('lt', 20, 240, 'list trim')
v.obj('topen', 20, 270, 't b a b')
v.msg('one', 20, 300, '1')
v.obj('rsf', 20, 340, 'readsf~ 1')
v.obj('store', 160, 300, 'list append')
v.obj('st2', 160, 320, 'list trim')     # 去掉 list 字頭，readsf~ 才認得 open
v.obj('sym', 180, 180, 'symbol')
v.obj('sel', 330, 110, 'select __none__')
# loop
v.obj('spig', 160, 380, 'spigot')
v.obj('tloop', 160, 410, 't b b')
# gain
v.msg('gmsg', 420, 150, esc('$1 20'))
v.obj('gline', 420, 180, 'line~')
v.obj('gmul', 20, 400, '*~')
# 方位 → 16 個虛擬方向＋頭頂的音量（castle-out 再依 speakers.txt 分給實際喇叭）
# 相鄰兩個方向之間做定能量聲像；el=1 全部到頭頂
v.obj('azs', 560, 150, 'f')
v.obj('taz', 560, 120, 't b f')
v.obj('rrot', 700, 90, 'r castle-rot')
v.obj('trot', 700, 120, 't b f')
v.obj('pk', 560, 190, 'pack f f f')
for k in range(VBUS + 1):
    x = 560 + (k % 6) * 75; y = 230 + (k // 6) * 120
    if k < VBUS:
        w = 360 / VBUS
        e = f'expr cos(min(abs(fmod(fmod($f1+$f3-{w * k:g}, 360)+540, 360)-180), {w:g})*{math.pi / 2 / w:.6f})*sqrt(max(1-$f2, 0))'
    else:
        e = 'expr sqrt(min(max($f2, 0), 1))'
    v.obj(f'ex{k}', x, y, esc(e))
    v.msg(f'gm{k}', x, y + 25, esc('$1 50'))
    v.obj(f'gl{k}', x, y + 50, 'line~')
    v.obj(f'gx{k}', x, y + 75, '*~')
    v.obj(f'gt{k}', x, y + 100, f'throw~ castle-v{k}' if k < VBUS else 'throw~ castle-top')
# stop
v.obj('ups', 330, 80, 'unpack s f')
v.obj('fade', 450, 380, 'f 300')
v.obj('tst', 330, 340, 't b b b')
v.msg('zero', 330, 380, '0')
v.msg('fmsg', 450, 410, esc('0 $1'))
v.obj('dly', 330, 440, 'delay')
v.msg('off', 330, 470, '0')
v.obj('rall', 600, 340, 'r castle-allstop')
v.msg('stopd', 160, 340, 'stop')
# 連線：play
v.obj('l1', 20, 90, 'list')       # route 出來的是 anything（第一個是 id），先轉成 list 才能 unpack
v.obj('l2', 330, 55, 'list')
v.c('in', 0, 'route'); v.c('route', 0, 'l1'); v.c('l1', 0, 'up')
v.c('up', 4, 'spig', 1)
v.c('up', 3, 'gmsg'); v.c('gmsg', 0, 'gline'); v.c('gline', 0, 'gmul', 1)
v.c('up', 2, 'pk', 1)
v.c('up', 1, 'taz'); v.c('taz', 1, 'azs', 1); v.c('taz', 0, 'azs')
v.c('rrot', 0, 'trot'); v.c('trot', 1, 'pk', 2); v.c('trot', 0, 'azs')
v.c('azs', 0, 'pk')
for k in range(VBUS + 1):
    v.c('pk', 0, f'ex{k}'); v.c(f'ex{k}', 0, f'gm{k}'); v.c(f'gm{k}', 0, f'gl{k}'); v.c(f'gl{k}', 0, f'gx{k}', 1); v.c(f'gx{k}', 0, f'gt{k}')
v.c('up', 0, 'tid'); v.c('tid', 1, 'sym'); v.c('sym', 0, 'sel', 1)
v.c('tid', 0, 'mk'); v.c('mk', 0, 'lp'); v.c('lp', 0, 'lt'); v.c('lt', 0, 'topen')
v.c('topen', 2, 'stopd'); v.c('stopd', 0, 'dly')          # 新的 play 取消還在等的 stop
v.c('topen', 1, 'rsf'); v.c('topen', 1, 'store', 1); v.c('topen', 0, 'one'); v.c('one', 0, 'rsf')
v.c('rsf', 0, 'gmul')
for k in range(VBUS + 1): v.c('gmul', 0, f'gx{k}')
# loop：播完了再開一次
v.c('rsf', 1, 'spig'); v.c('spig', 0, 'tloop'); v.c('tloop', 1, 'store'); v.c('store', 0, 'st2'); v.c('st2', 0, 'rsf'); v.c('tloop', 0, 'one')
# stop
v.c('route', 1, 'l2'); v.c('l2', 0, 'ups'); v.c('ups', 1, 'fade', 1); v.c('ups', 0, 'sel'); v.c('sel', 0, 'tst')
v.obj('tall', 600, 370, 't b b'); v.msg('f300', 700, 400, '300')
v.c('route', 2, 'tall'); v.c('rall', 0, 'tall'); v.c('tall', 1, 'f300'); v.c('f300', 0, 'fade', 1); v.c('tall', 0, 'tst')
v.c('tst', 2, 'zero'); v.c('zero', 0, 'spig', 1)
v.c('tst', 1, 'fade'); v.c('fade', 0, 'fmsg'); v.c('fmsg', 0, 'gline'); v.c('fade', 0, 'dly', 1)
v.c('tst', 0, 'dly'); v.c('dly', 0, 'off'); v.c('off', 0, 'rsf')
v.save('castle-voice.pd')

# ---------------- castle-partial~.pd：鐘的一個泛音 ----------------
# 參數：$1 倍率、$2 音量、$3 衰減毫秒。收到：f0 bad amp
p = Patch(700, 460)
p.obj('in', 20, 20, 'inlet')
p.obj('up', 20, 50, 'unpack f f f')
p.obj('fr', 20, 90, esc('expr $f1*$1*(1+$f2*(random(0,100)-50)/1500)'))
p.obj('badst', 260, 90, 'f')
p.obj('tf', 20, 120, 't f f')
p.obj('drift', 200, 150, esc('expr $f1*(1-0.03*$f2)'))
p.obj('pk', 20, 180, 'pack f f')
p.msg('fm', 20, 210, esc('$1, $2 2500'))
p.obj('fv', 20, 240, 'vline~')
p.obj('osc', 20, 270, 'osc~')
p.obj('am', 380, 90, f'* $2'.replace('$', '\\$'))
p.obj('dec', 480, 60, f'f $3'.replace('$', '\\$'))
p.obj('lb', 480, 30, 'loadbang')
p.obj('epk', 380, 130, 'pack f f')
p.msg('em', 380, 160, esc('$1 3, 0 $2 3'))
p.obj('ev', 380, 190, 'vline~')
p.obj('mul', 20, 320, '*~')
p.obj('out', 20, 360, 'throw~ castle-bell')
p.c('in', 0, 'up'); p.c('up', 2, 'am'); p.c('up', 1, 'fr', 1); p.c('up', 1, 'badst', 1); p.c('up', 1, 'drift', 1)
p.c('up', 0, 'fr'); p.c('fr', 0, 'tf'); p.c('tf', 1, 'drift'); p.c('drift', 0, 'pk', 1); p.c('tf', 0, 'pk')
p.c('pk', 0, 'fm'); p.c('fm', 0, 'fv'); p.c('fv', 0, 'osc')
p.c('lb', 0, 'dec'); p.c('dec', 0, 'epk', 1); p.c('am', 0, 'epk'); p.c('epk', 0, 'em'); p.c('em', 0, 'ev')
p.c('osc', 0, 'mul'); p.c('ev', 0, 'mul', 1); p.c('mul', 0, 'out')
p.save('castle-partial~.pd')

# ---------------- castle-bell~.pd：鐘（PD 即時合成） ----------------
b = Patch(900, 400)
b.text(20, 10, esc('castle-bell~：good 正確的鐘（G3、和諧）/ bad 走調破掉 / odd 把戲亂敲'))
b.obj('in', 20, 40, 'inlet')
b.obj('r', 20, 70, 'route good bad odd')
b.msg('g', 20, 110, '196 0 1')
b.msg('bd', 120, 110, '196 1 1')
b.msg('o', 220, 110, '233 1 0.45')
PART = [(0.5, 0.5, 4000), (1, 1, 3000), (1.19, 0.5, 2000), (1.5, 0.4, 1600), (2, 0.45, 1200), (2.5, 0.25, 900), (3, 0.2, 600)]
for i, (r, a, d) in enumerate(PART):
    b.obj(f'p{i}', 20 + i * 120, 180, f'castle-partial~ {r} {a} {d}')
    for m in ('g', 'bd', 'o'): b.c(m, 0, f'p{i}')
b.obj('noise', 20, 260, 'noise~')
b.obj('nenv', 160, 230, 'vline~')
b.msg('nm', 160, 200, esc('0.25 2, 0 400 2'))
b.obj('nmul', 20, 290, '*~')
b.obj('nout', 20, 320, 'throw~ castle-bell')
b.c('in', 0, 'r'); b.c('r', 0, 'g'); b.c('r', 1, 'bd'); b.c('r', 2, 'o'); b.c('r', 1, 'nm')
b.c('nm', 0, 'nenv'); b.c('noise', 0, 'nmul'); b.c('nenv', 0, 'nmul', 1); b.c('nmul', 0, 'nout')
b.save('castle-bell~.pd')

# ---------------- castle-out.pd：虛擬方向 → 實際喇叭，加上喇叭測試 ----------------
# 開啟時讀 speakers.txt（-c：一行一筆），算出 17 個方向 × 每顆喇叭的音量，送到 castle-g-<方向>-<聲道>。
# 音量：方向左右 SPREAD 度內的喇叭都分到聲音（cos² 遞減），同一個方向的總功率＝1。附近沒有喇叭時才只用最近的。
# 有耳朵高度的喇叭時，水平方向只用它們；有頭頂喇叭時，頭頂只用它們；沒有就全部一起。
o = Patch(1400, 900)
o.text(20, 10, esc(f'castle-out：依 speakers.txt 把 16 個水平方向＋頭頂分給喇叭（最多 {MAXCH} 聲道）。由 tools/make_pd.py 產生，不要手改'))
for nm, size in (('castlespkch', MAXCH), ('castlespkaz', MAXCH), ('castlespkel', MAXCH), ('castleraw', (VBUS + 1) * MAXCH)):
    o.obj(f'arr_{nm}', 900, 40 + 25 * len(o.ids) % 100, f'array define {nm} {size}')
# ---- 讀檔 ----
o.obj('lb', 20, 40, 'loadbang')
o.obj('rl', 120, 40, 'r castle-spkload')
o.obj('tl', 20, 70, 't b b b b')
# 3：歸零
o.msg('z', 400, 100, '0')
o.obj('vn', 400, 130, 'v castlen'); o.obj('vr', 460, 130, 'v castleringn'); o.obj('vt', 540, 130, 'v castletopn')
for k in range(VBUS + 1): o.obj(f'vs{k}', 620 + (k % 6) * 110, 130 + (k // 6) * 22, f'v castlesum{k}'); o.c('z', 0, f'vs{k}')
o.c('tl', 3, 'z'); o.c('z', 0, 'vn'); o.c('z', 0, 'vr'); o.c('z', 0, 'vt')
# 2：讀檔、一行一行解析
o.msg('rd', 20, 100, 'read -c speakers.txt')
o.obj('txt', 20, 130, 'text define castle-spk')
o.obj('tr2', 200, 100, 't b b')
o.obj('sz', 200, 160, 'text size castle-spk')
o.obj('tsz', 200, 185, 't f b')
o.obj('un', 200, 210, 'until')
o.obj('li', 200, 235, 'f'); o.obj('lp', 240, 235, '+ 1'); o.msg('l0', 280, 185, '0')
o.obj('tg', 200, 260, 'text get castle-spk')
o.obj('tt', 200, 285, 't a a b')
o.obj('ls1', 300, 310, 'list split 1'); o.obj('rf', 300, 335, 'route float'); o.msg('on1', 300, 360, '1'); o.msg('off1', 400, 360, '0'); o.msg('cl1', 420, 310, '0')
o.obj('sp1', 200, 385, 'spigot')
o.obj('la', 200, 410, 'list append 0 0')
o.obj('tc', 200, 460, 't a a b')
o.obj('ls1b', 300, 485, 'list split 1'); o.obj('mo1', 300, 510, 'moses 1'); o.obj('mo2', 360, 535, f'moses {MAXCH + 1}'); o.msg('on2', 360, 560, '1'); o.msg('cl2', 440, 485, '0')
o.obj('bad', 460, 535, f'list prepend 喇叭設定：聲道超出 1–{MAXCH}，略過'); o.obj('badt', 460, 560, 'list trim'); o.obj('badp', 460, 585, 'print castle')
o.obj('sp2', 200, 585, 'spigot')
o.obj('ts', 200, 610, 't a b')
o.obj('cnt', 300, 635, 'v castlen'); o.obj('tcn', 300, 660, 't f f'); o.obj('cp1', 380, 685, '+ 1'); o.obj('cnw', 380, 710, 'v castlen')
o.obj('up', 200, 685, 'unpack f f f')
o.obj('wch', 200, 735, 'tabwrite castlespkch'); o.obj('waz', 200, 760, 'tabwrite castlespkaz'); o.obj('wel', 200, 785, 'tabwrite castlespkel')
o.obj('tel', 560, 685, 't f f')
o.obj('er', 560, 735, esc(f'expr castleringn + ($f1 < {TOP_EL})')); o.obj('erv', 560, 760, 'v castleringn')
o.obj('et', 760, 735, esc(f'expr castletopn + ($f1 >= {TOP_EL})')); o.obj('etv', 760, 760, 'v castletopn')
o.c('tl', 2, 'tr2'); o.c('tr2', 1, 'rd'); o.c('rd', 0, 'txt'); o.c('tr2', 0, 'sz')
o.c('sz', 0, 'tsz'); o.c('tsz', 1, 'l0'); o.c('l0', 0, 'li', 1); o.c('tsz', 0, 'un'); o.c('un', 0, 'li'); o.c('li', 0, 'lp'); o.c('lp', 0, 'li', 1)
o.c('li', 0, 'tg'); o.c('tg', 0, 'tt')
o.c('tt', 2, 'cl1'); o.c('cl1', 0, 'sp1', 1); o.c('tt', 1, 'ls1'); o.c('ls1', 0, 'rf'); o.c('rf', 0, 'on1'); o.c('on1', 0, 'sp1', 1); o.c('tt', 0, 'sp1')
o.c('sp1', 0, 'la'); o.c('la', 0, 'tc')
o.c('tc', 2, 'cl2'); o.c('cl2', 0, 'sp2', 1); o.c('tc', 1, 'ls1b'); o.c('ls1b', 0, 'mo1'); o.c('mo1', 1, 'mo2'); o.c('mo2', 0, 'on2'); o.c('on2', 0, 'sp2', 1)
o.c('mo1', 0, 'bad'); o.c('mo2', 1, 'bad'); o.c('bad', 0, 'badt'); o.c('badt', 0, 'badp')
# 取「聲道 方位角」，第三個如果是數字就是仰角，否則（沒寫、後面是註解）當 0
o.obj('ts0', 200, 600, 't a a')
o.obj('ls2l', 200, 625, 'list split 2'); o.obj('ls2r', 320, 625, 'list split 2'); o.obj('ls1r', 320, 650, 'list split 1')
o.obj('rfe', 320, 675, 'route float'); o.msg('e0', 420, 700, '0')
o.obj('lae', 200, 700, 'list append')
o.c('tc', 0, 'sp2'); o.c('sp2', 0, 'ts0')
o.c('ts0', 1, 'ls2r'); o.c('ls2r', 1, 'ls1r'); o.c('ls1r', 0, 'rfe'); o.c('rfe', 0, 'lae', 1); o.c('rfe', 1, 'e0'); o.c('e0', 0, 'lae', 1)
o.c('ts0', 0, 'ls2l'); o.c('ls2l', 0, 'lae'); o.c('lae', 0, 'ts')
o.c('ts', 1, 'cnt'); o.c('cnt', 0, 'tcn'); o.c('tcn', 1, 'cp1'); o.c('cp1', 0, 'cnw')
for w in ('wch', 'waz', 'wel'): o.c('tcn', 0, w, 1)
o.c('ts', 0, 'up'); o.c('up', 0, 'wch'); o.c('up', 1, 'waz'); o.c('up', 2, 'tel')
o.c('tel', 1, 'wel'); o.c('tel', 0, 'er'); o.c('er', 0, 'erv'); o.c('tel', 0, 'et'); o.c('et', 0, 'etv')
# 1：算音量。先把所有聲道歸零，再算權重（第一輪）、除以總功率送出（第二輪）
o.obj('tcalc', 20, 830, 't b b b b')
o.msg('zmax', 20, 860, str(MAXCH)); o.obj('zun', 20, 885, 'until'); o.obj('zf', 20, 910, 'f'); o.obj('zp', 60, 910, '+ 1'); o.msg('z1', 100, 860, '1')
o.c('tl', 1, 'tcalc'); o.c('tcalc', 3, 'z1'); o.c('z1', 0, 'zf', 1); o.c('tcalc', 2, 'zmax'); o.c('zmax', 0, 'zun'); o.c('zun', 0, 'zf'); o.c('zf', 0, 'zp'); o.c('zp', 0, 'zf', 1)
for k in range(VBUS + 1):
    o.msg(f'zm{k}', 20 + (k % 6) * 150, 940 + (k // 6) * 25, esc(f'; castle-g-{k}-$1 0'))
    o.c('zf', 0, f'zm{k}')
def loop(tag, x, y, trig_outlet):
    o.obj(f'{tag}n', x, y, 'v castlen'); o.obj(f'{tag}t', x, y + 25, 't f b'); o.msg(f'{tag}0', x + 80, y + 25, '0')
    o.obj(f'{tag}u', x, y + 50, 'until'); o.obj(f'{tag}f', x, y + 75, 'f'); o.obj(f'{tag}p', x + 40, y + 75, '+ 1')
    o.c('tcalc', trig_outlet, f'{tag}n'); o.c(f'{tag}n', 0, f'{tag}t'); o.c(f'{tag}t', 1, f'{tag}0'); o.c(f'{tag}0', 0, f'{tag}f', 1)
    o.c(f'{tag}t', 0, f'{tag}u'); o.c(f'{tag}u', 0, f'{tag}f'); o.c(f'{tag}f', 0, f'{tag}p'); o.c(f'{tag}p', 0, f'{tag}f', 1)
    return f'{tag}f'
p1 = loop('pa', 20, 1020, 1)
p2 = loop('pb', 20, 1300, 0)
w = 360 / VBUS
for k in range(VBUS + 1):
    x = 200 + (k % 6) * 200; y = 1020 + (k // 6) * 90
    if k < VBUS:
        # 權重＝（方向 ±SPREAD 度內：cos² 平滑遞減）＋（極小的「最近喇叭」保底）；之後同一方向的總功率會正規化成 1
        d = f'abs(fmod(fmod(castlespkaz[$f1] - {w * k:g}, 360) + 540, 360) - 180)'
        e = (f'expr if(castleringn > 0, castlespkel[$f1] < {TOP_EL}, 1) * '
             f'(pow(cos(min({d}, {SPREAD:g}) * {math.pi / 2 / SPREAD:.6f}), 2) + 0.000001 * pow(1 / ({d} + 1), {SHARP})); '
             f'$f1 + {k * MAXCH}')
    else:
        e = f'expr if(castletopn > 0, castlespkel[$f1] >= {TOP_EL}, 1); $f1 + {k * MAXCH}'
    o.obj(f'r{k}', x, y, esc(e))
    o.obj(f'rw{k}', x, y + 25, 'tabwrite castleraw')
    o.obj(f'rs{k}', x + 100, y + 50, esc(f'expr castlesum{k} + $f1 * $f1'))
    o.obj(f'rv{k}', x + 100, y + 70, f'v castlesum{k}')
    o.c(p1, 0, f'r{k}'); o.c(f'r{k}', 1, f'rw{k}', 1); o.c(f'r{k}', 0, f'rw{k}'); o.c(f'r{k}', 0, f'rs{k}'); o.c(f'rs{k}', 0, f'rv{k}')
    y2 = 1300 + (k // 6) * 90
    o.obj(f'g{k}', x, y2, esc(f'expr castlespkch[$f1]; castleraw[$f1 + {k * MAXCH}] / sqrt(max(castlesum{k}, 1e-20))'))
    o.obj(f'gp{k}', x, y2 + 25, 'pack f f')
    o.msg(f'gm{k}', x, y2 + 50, esc(f'; castle-g-{k}-$1 $2'))
    o.c(p2, 0, f'g{k}'); o.c(f'g{k}', 1, f'gp{k}', 1); o.c(f'g{k}', 0, f'gp{k}'); o.c(f'gp{k}', 0, f'gm{k}')
# 0：印出讀到幾顆
o.obj('sum', 20, 1600, 't b b b')
o.obj('sn', 20, 1625, 'v castlen'); o.obj('sr', 120, 1625, 'v castleringn'); o.obj('st', 220, 1625, 'v castletopn')
o.obj('spk', 20, 1650, 'pack f f f')
o.msg('smsg', 20, 1675, esc('喇叭設定：讀到 $1 顆（耳朵高度 $2、頭頂 $3）'))
o.obj('sprt', 20, 1700, 'print castle')
o.c('tl', 0, 'sum'); o.c('sum', 2, 'st'); o.c('sum', 1, 'sr'); o.c('sum', 0, 'sn'); o.c('st', 0, 'spk', 2); o.c('sr', 0, 'spk', 1); o.c('sn', 0, 'spk'); o.c('spk', 0, 'smsg'); o.c('smsg', 0, 'sprt')
o.c('lb', 0, 'tl'); o.c('rl', 0, 'tl')
# ---- 聲音：17 個方向 × 每個聲道 ----
o.obj('duck', 1400, 40, 'r~ castle-duck')
o.obj('cb', 1400, 70, 'catch~ castle-bell')
o.obj('bv', 1400, 95, '*~ 0.566')        # 雙聲道時和舊版一樣：每邊 0.4
o.obj('dac', 1400, 2400, 'dac~ ' + ' '.join(str(c) for c in range(1, MAXCH + 1)))
for k in range(VBUS + 1):
    x = 1400 + k * 140
    o.obj(f'c{k}', x, 130, f'catch~ castle-v{k}' if k < VBUS else 'catch~ castle-top')
    o.obj(f'd{k}', x, 155, '*~')
    o.c(f'c{k}', 0, f'd{k}'); o.c('duck', 0, f'd{k}', 1)
    for ch in range(1, MAXCH + 1):
        y = 190 + (ch - 1) * 34
        o.obj(f'gr{k}_{ch}', x + 60, y, f'r castle-g-{k}-{ch}')
        o.obj(f'gx{k}_{ch}', x, y + 12, '*~ 0')
        o.c(f'd{k}', 0, f'gx{k}_{ch}'); o.c(f'gr{k}_{ch}', 0, f'gx{k}_{ch}', 1); o.c(f'gx{k}_{ch}', 0, 'dac', ch - 1)
o.c('cb', 0, 'bv'); o.c('bv', 0, f'd{VBUS}')
# ---- 每個聲道的實際輸出音量（dB，100＝滿格、0＝沒聲音）：寫進 castlelev，castle.pd 定時回報給 interactive 操作台 ----
o.obj('arr_lev', 900, 140, f'array define castlelev {MAXCH}')
o.obj('levr', 1200, 2450, 'r castle-levw'); o.obj('levu', 1200, 2475, 'unpack f f'); o.obj('levw', 1200, 2500, 'tabwrite castlelev')
o.c('levr', 0, 'levu'); o.c('levu', 1, 'levw', 1); o.c('levu', 0, 'levw')
for ch in range(1, MAXCH + 1):
    x = 1400 + ((ch - 1) % 16) * 110; y = 2450 + ((ch - 1) // 16) * 75
    o.obj(f'mE{ch}', x, y, 'env~ 8192'); o.obj(f'mA{ch}', x, y + 22, f'list append {ch - 1}'); o.obj(f'mS{ch}', x, y + 44, 's castle-levw')
    o.c(f'mE{ch}', 0, f'mA{ch}'); o.c(f'mA{ch}', 0, f'mS{ch}')
    for k in range(VBUS + 1): o.c(f'gx{k}_{ch}', 0, f'mE{ch}')
# ---- 喇叭測試：castle-spktest <聲道>（0＝停）；castle-spkwalk 1/0 從聲道 1 依序走到最後一個 ----
o.obj('rt', 20, 1750, 'r castle-spktest')
o.obj('tt2', 20, 1775, 't f f f')
o.obj('stg', 20, 1800, 's castle-tg')
o.obj('on', 140, 1800, '!= 0')
o.obj('met', 140, 1825, 'metro 600')
o.msg('burst', 140, 1850, esc('1 5, 0 350 5'))
o.obj('env', 140, 1875, 'vline~')
o.obj('nz', 300, 1825, 'noise~')
o.obj('bp', 300, 1850, 'bp~ 1500 0.7')
o.obj('tm', 300, 1885, '*~')
o.obj('tlev', 300, 1910, '*~ 0.5')
o.obj('pt', 460, 1800, 'list prepend 喇叭測試：聲道')
o.obj('ptt', 460, 1825, 'list trim')
o.obj('prt', 460, 1850, 'print')
o.c('rt', 0, 'tt2'); o.c('tt2', 2, 'stg'); o.c('tt2', 1, 'on'); o.c('on', 0, 'met'); o.c('tt2', 0, 'pt'); o.c('pt', 0, 'ptt'); o.c('ptt', 0, 'prt')
o.c('met', 0, 'burst'); o.c('burst', 0, 'env'); o.c('nz', 0, 'bp'); o.c('bp', 0, 'tm'); o.c('env', 0, 'tm', 1); o.c('tm', 0, 'tlev')
o.obj('rtg', 620, 1750, 'r castle-tg')
for ch in range(1, MAXCH + 1):
    x = 620 + ((ch - 1) % 8) * 70; y = 1780 + ((ch - 1) // 8) * 50
    o.obj(f'ts{ch}', x, y, f'== {ch}')
    o.obj(f'tx{ch}', x, y + 22, '*~')
    o.c('rtg', 0, f'ts{ch}'); o.c(f'ts{ch}', 0, f'tx{ch}', 1); o.c('tlev', 0, f'tx{ch}'); o.c(f'tx{ch}', 0, 'dac', ch - 1); o.c(f'tx{ch}', 0, f'mE{ch}')
o.obj('rw', 20, 1950, 'r castle-spkwalk')
o.obj('wt', 20, 1975, 't f f')
o.obj('wm', 20, 2000, 'metro 1500')
o.obj('wf', 20, 2025, 'f 0')
o.obj('wp', 70, 2025, '+ 1')
o.obj('wmod', 70, 2050, f'mod {MAXCH}')
o.obj('wp1', 20, 2075, '+ 1')
o.obj('wsend', 20, 2100, 's castle-spktest')
o.obj('wsel', 140, 2000, 'sel 0')
o.msg('w0', 140, 2025, '0')
o.msg('wz', 200, 2025, esc('; castle-spktest 0'))
o.c('rw', 0, 'wt'); o.c('wt', 0, 'wm'); o.c('wt', 1, 'wsel'); o.c('wsel', 0, 'w0'); o.c('w0', 0, 'wf', 1); o.c('wsel', 0, 'wz')
o.c('wm', 0, 'wf'); o.c('wf', 0, 'wp'); o.c('wp', 0, 'wmod'); o.c('wmod', 0, 'wf', 1); o.c('wf', 0, 'wp1'); o.c('wp1', 0, 'wsend')
o.save('castle-out.pd')

# ---------------- castle.pd：主 patch ----------------
m = Patch(1100, 760)
m.text(20, 10, esc('午夜鬼堡 sound 電腦：收 interactive 送來的 OSC（UDP 9000），播音檔、做惡魔的破綻、合成鐘聲。'))
m.text(20, 34, esc('指令：/sound/play id az el gain loop tell｜/sound/stop id fade｜/sound/amb id gain｜/sound/bell good|bad|odd｜/sound/duck level ms｜/sound/rotate turns secs｜/sound/allstop'))
m.obj('lb', 900, 70, 'loadbang')
m.msg('dsp', 900, 100, esc('; pd dsp 1'))
m.obj('net', 20, 70, 'netreceive -u -b 9000')
m.obj('osc', 20, 100, 'oscparse')
m.obj('lt', 20, 130, 'list trim')
m.obj('pr', 220, 130, 'print castle')
m.obj('rs', 20, 160, 'route sound')
m.obj('rc', 20, 190, 'route play stop amb bell duck rotate allstop spktest spkwalk spkclear spkadd spksave ping')
# play → 聲道池；tell → 0.4 秒後從反方向再響一次（小 15 dB），再一聲很輕的叮
m.obj('tpl', 20, 230, 't a a')
m.obj('split', 200, 260, 'list split 5')
m.obj('keep', 200, 330, 'list append')
m.obj('tell', 330, 290, 'sel 1 2')   # 1＝回音＋叮，2＝只有回音
m.obj('d1', 330, 320, 'delay 400')
m.obj('d2', 450, 320, 'delay 650')
m.obj('upe', 200, 370, 'unpack s f f f f')
m.obj('opp', 260, 400, '+ 180')
m.obj('wrap', 260, 425, 'mod 360')
m.obj('quiet', 380, 400, '* 0.18')
m.obj('pke', 200, 460, 'pack s f f f f')
m.msg('dingm', 450, 380, esc('play ding $1 1 0.2 0'))
m.obj('rnd', 450, 350, 'random 360')
m.obj('cut', 20, 260, 'list split 5')
m.obj('pp', 20, 520, 'list prepend play')
m.obj('pp2', 200, 490, 'list prepend play')
m.obj('nx', 20, 560, 'list prepend next')
m.obj('nxt', 20, 590, 'list trim')
m.obj('voices', 20, 630, 'clone 24 castle-voice')
# stop → 全部聲道（各自比對 id）
m.obj('sp', 560, 230, 'list prepend stop')
m.obj('all', 560, 260, 'list prepend all')
m.obj('allt', 560, 290, 'list trim')
# amb：專用一個聲道，循環播放
m.obj('ra', 700, 230, 'route none')
m.obj('tam', 760, 260, 't a b')
m.msg('amstop', 700, 290, 'allstop')
m.obj('ama', 760, 320, 'list append 0.35')         # amb id [gain]：沒給 gain 就是 0.35
m.obj('amt', 760, 350, 'list split 2')
m.msg('amm', 760, 370, esc('play $1 0 0 $2 1'))
m.obj('ambv', 700, 390, 'castle-voice')
# bell
m.obj('bell', 900, 230, 'castle-bell~')
# duck：全場音量
m.msg('dk', 560, 340, esc('$1 $2'))
m.obj('dkl', 560, 370, 'line~')
# rotate：整個聲場繞一圈
m.obj('rup', 900, 300, 'unpack f f')
m.obj('rx', 900, 330, '* 360')
m.obj('rms', 1000, 330, '* 1000')
m.obj('rpk', 900, 360, 'pack f f')
m.msg('rmsg', 900, 390, esc('0, $1 $2'))
m.obj('rline', 900, 420, 'line 0 20')
m.obj('rsend', 900, 450, 's castle-rot')
m.obj('rdel', 1000, 390, 'delay')
m.msg('r0', 1000, 420, '0')
# allstop
m.msg('allm', 700, 450, esc('; castle-allstop bang'))
# 輸出：castle-out 依 pd/speakers.txt 把聲音分給實際的喇叭（改喇叭只要改 speakers.txt 再 npm run pd）
m.obj('out', 20, 690, 'castle-out')
m.obj('dks', 560, 400, 's~ castle-duck')
# 不經過 OSC、直接在 Pd 裡測試：[; castle-cmd sound play bang 90 0 1 0 0( 這種訊息
m.obj('rcmd', 120, 160, 'r castle-cmd')
# 喇叭測試（到現場第一件事）
m.text(380, 690, esc(f'喇叭測試（聲道 1–{MAXCH}）：在數字框輸入聲道編號，那一顆會一直發出沙沙聲；0＝停'))
m.atom('spkn', 380, 715, 'castle-spktest')
m.msg('spk0', 440, 715, esc('; castle-spktest 0; castle-spkwalk 0'))
m.msg('walk1', 380, 745, esc('; castle-spkwalk 1'))
m.text(500, 745, esc(f'← 從聲道 1 開始，每 1.5 秒換下一顆，走到 {MAXCH}（Pd 主視窗會印出聲道編號）'))
m.msg('reload', 380, 805, esc('; castle-spkload bang'))
m.text(560, 805, esc('← 重新讀取 speakers.txt（改完存檔後按這個，不用重開）'))
m.msg('circ', 380, 775, esc('; castle-cmd sound play clock_odd 0 0 1 0 0; castle-cmd sound rotate 1 8'))
m.text(500, 775, esc('← 一個聲音從正前方開始、8 秒順時針繞一圈（確認方向對）'))
# 連線
m.c('lb', 0, 'dsp')
m.c('net', 0, 'osc'); m.c('osc', 0, 'lt'); m.c('lt', 0, 'rs'); m.c('lt', 0, 'pr'); m.c('rs', 0, 'rc')
m.c('rc', 0, 'tpl')
m.c('tpl', 0, 'cut'); m.c('cut', 0, 'pp'); m.c('pp', 0, 'nx'); m.c('nx', 0, 'nxt'); m.c('nxt', 0, 'voices')
m.obj('tgate', 200, 300, 'spigot')    # 只有帶破綻的聲音才記下來當回音
m.c('tpl', 1, 'split'); m.c('split', 0, 'tgate'); m.c('tgate', 0, 'keep', 1); m.c('split', 1, 'tgate', 1); m.c('split', 1, 'tell')
m.c('tell', 0, 'd1'); m.c('tell', 0, 'd2'); m.c('tell', 1, 'd1')
m.c('d1', 0, 'keep'); m.c('keep', 0, 'upe')
m.c('upe', 4, 'pke', 4); m.c('upe', 3, 'quiet'); m.c('quiet', 0, 'pke', 3); m.c('upe', 2, 'pke', 2)
m.c('upe', 1, 'opp'); m.c('opp', 0, 'wrap'); m.c('wrap', 0, 'pke', 1); m.c('upe', 0, 'pke')
m.c('pke', 0, 'pp2'); m.c('pp2', 0, 'nx')
m.c('d2', 0, 'rnd'); m.c('rnd', 0, 'dingm'); m.c('dingm', 0, 'nx')
m.c('rc', 1, 'sp'); m.c('sp', 0, 'all'); m.c('all', 0, 'allt'); m.c('allt', 0, 'voices')
m.c('rc', 2, 'ra'); m.c('ra', 0, 'amstop'); m.c('ra', 1, 'tam'); m.c('tam', 1, 'amstop')
m.c('amstop', 0, 'ambv'); m.c('tam', 0, 'ama'); m.c('ama', 0, 'amt'); m.c('amt', 0, 'amm'); m.c('amm', 0, 'ambv')
m.c('rc', 3, 'bell')
m.c('rc', 4, 'dk'); m.c('dk', 0, 'dkl')
m.c('rc', 5, 'rup'); m.c('rup', 0, 'rx'); m.c('rup', 1, 'rms'); m.c('rx', 0, 'rpk'); m.c('rms', 0, 'rpk', 1); m.c('rms', 0, 'rdel', 1)
m.c('rpk', 0, 'rmsg'); m.c('rmsg', 0, 'rline'); m.c('rline', 0, 'rsend'); m.obj('rb', 1000, 360, 't b'); m.c('rpk', 0, 'rb'); m.c('rb', 0, 'rdel'); m.c('rdel', 0, 'r0'); m.c('r0', 0, 'rsend')
m.obj('tas', 700, 420, 't b b'); m.msg('dstop', 450, 290, 'stop')
m.c('rc', 6, 'tas'); m.c('tas', 0, 'allm'); m.c('tas', 1, 'dstop'); m.c('dstop', 0, 'd1'); m.c('dstop', 0, 'd2')
# 總音量：現場在 castle.pd 直接調（dB，0＝原本、+6≈大一倍、−6≈小一半），和 duck 相乘後送出
m.text(700, 290, esc('總音量（dB）：0＝原本、+6 大聲、-6 小聲。拖曳或點兩下輸入'))
m._add('floatatom', 'mvol', 700, 312, '5 -60 24 0 - castle-master -')   # 範圍 −60～+24；有輸出口才接得到 expr
m.obj('mexp', 700, 340, esc('expr pow(10, min($f1, 24) / 20)'))
m.msg('mmsg', 700, 365, esc('$1 50')); m.obj('mline', 700, 390, 'line~'); m.obj('mmul', 560, 385, '*~')
m.msg('m1', 820, 340, '1')
m.c('mvol', 0, 'mexp'); m.c('mexp', 0, 'mmsg'); m.c('mmsg', 0, 'mline'); m.c('mline', 0, 'mmul', 1)
m.c('lb', 0, 'm1'); m.c('m1', 0, 'mline')
m.c('dkl', 0, 'mmul'); m.c('mmul', 0, 'dks'); m.c('rcmd', 0, 'rs')
m.msg('dkinit', 560, 310, '1')
m.c('lb', 0, 'dkinit'); m.c('dkinit', 0, 'dkl'); m.c('tas', 1, 'dkinit')   # allstop 也把壓低的音量放回來
# 喇叭對位（interactive 的 /speakers 頁）：測試某一顆、整份喇叭設定寫進 speakers.txt 並重新讀取
m.obj('sst', 1100, 230, 's castle-spktest'); m.obj('ssw', 1100, 260, 's castle-spkwalk')
m.msg('sclr', 1100, 290, esc('; castle-spk clear'))
m.obj('sadd', 1100, 320, 'text insert castle-spk 1e+06')
m.msg('ssave', 1100, 350, esc('; castle-spk write -c speakers.txt; castle-spkload bang'))
m.c('rc', 7, 'sst'); m.c('rc', 8, 'ssw'); m.c('rc', 9, 'sclr'); m.c('rc', 10, 'sadd'); m.c('rc', 11, 'ssave')
# ping <interactive IP> <port> → 回 /castle/pong，操作台就知道 Pd 有在聽
m.obj('pl', 1100, 400, 'list'); m.obj('ptr', 1100, 425, 't b a')
m.msg('pcon', 1160, 450, esc('disconnect, connect $1 $2'))
m.obj('pfmt', 1100, 480, 'oscformat castle pong')
m.obj('pps', 1100, 505, 'list prepend send'); m.obj('ppt', 1100, 530, 'list trim')
m.obj('pns', 1100, 555, 'netsend -u -b')
m.c('rc', 12, 'pl'); m.c('pl', 0, 'ptr'); m.c('ptr', 1, 'pcon'); m.c('pcon', 0, 'pns'); m.c('ptr', 0, 'pfmt'); m.c('pfmt', 0, 'pps'); m.c('pps', 0, 'ppt'); m.c('ppt', 0, 'pns')
# 每 0.3 秒把 64 個聲道的輸出音量回報給 interactive（/castle/lev，收到第一次 ping 之後才開始送）
m.obj('lvm', 1300, 400, 'metro 300'); m.msg('lvon', 1300, 375, '1')
m.obj('lvg', 1300, 425, 'array get castlelev')
m.obj('lvf', 1300, 450, 'oscformat castle lev')
m.c('ptr', 1, 'lvon'); m.c('lvon', 0, 'lvm'); m.c('lvm', 0, 'lvg'); m.c('lvg', 0, 'lvf'); m.c('lvf', 0, 'pps')
m.save('castle.pd')
print(f'pd/ 產生完成：最多 {MAXCH} 聲道。喇叭位置在 pd/speakers.txt，Pd 開啟時會自己讀')

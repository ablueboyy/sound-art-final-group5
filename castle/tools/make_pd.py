#!/usr/bin/env python3
"""產生 pd/ 裡的 Pure Data patch（castle.pd 和它用到的 abstraction）。

用程式產生是為了不用手數物件編號；產生後的 .pd 可以直接用 Pd 打開、再手動調整。
如果之後要在 Pd 裡直接改 patch，就不要再跑這個程式（會覆蓋）。
"""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'pd')

class Patch:
    def __init__(self, w=900, h=700, font=12):
        self.lines = [f'#N canvas 40 40 {w} {h} {font};']; self.ids = {}; self.n = 0; self.conns = []
    def _add(self, kind, name, x, y, text):
        self.lines.append(f'#X {kind} {x} {y} {text};'); self.ids[name] = self.n; self.n += 1; return name
    def obj(self, name, x, y, text): return self._add('obj', name, x, y, text)
    def msg(self, name, x, y, text): return self._add('msg', name, x, y, text)
    def text(self, x, y, text): self.lines.append(f'#X text {x} {y} {text};'); self.n += 1
    def c(self, a, outlet, b, inlet=0): self.conns.append((a, outlet, b, inlet))
    def save(self, fn):
        body = self.lines + [f'#X connect {self.ids[a]} {o} {self.ids[b]} {i};' for a, o, b, i in self.conns]
        open(os.path.join(OUT, fn), 'w').write('\n'.join(body) + '\n')

def esc(s):  # Pd 檔案格式：逗號、分號、錢號要跳脫
    return s.replace(',', ' \\,').replace(';', ' \\;').replace('$', '\\$')

# ---------------- castle-voice.pd：一個播放聲道 ----------------
# 收到：play <id> <az> <el> <gain> <loop>｜stop <id> <fade>｜allstop
# 輸出：throw~ castle-L / castle-R（之後換成 64 聲道或 SpatGRIS 時，只要改這裡的「方位 → 音量」）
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
# 方位 → 左右音量（現在是雙聲道模擬；el=1 頭頂時兩邊一樣大）
v.obj('azs', 560, 150, 'f')
v.obj('taz', 560, 120, 't b f')
v.obj('rrot', 700, 90, 'r castle-rot')
v.obj('trot', 700, 120, 't b f')
v.obj('pk', 560, 190, 'pack f f f')
v.obj('ex', 560, 220, esc('expr sqrt((1-sin(($f1+$f3)*0.0174533)*(1-$f2))/2); sqrt((1+sin(($f1+$f3)*0.0174533)*(1-$f2))/2)'))
v.msg('lm', 560, 260, esc('$1 50'))
v.msg('rm', 760, 260, esc('$1 50'))
v.obj('ll', 560, 290, 'line~')
v.obj('rl', 760, 290, 'line~')
v.obj('ml', 20, 450, '*~')
v.obj('mr', 200, 450, '*~')
v.obj('tl', 20, 490, 'throw~ castle-L')
v.obj('tr', 200, 490, 'throw~ castle-R')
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
v.c('azs', 0, 'pk'); v.c('pk', 0, 'ex'); v.c('ex', 0, 'lm'); v.c('ex', 1, 'rm')
v.c('lm', 0, 'll'); v.c('rm', 0, 'rl'); v.c('ll', 0, 'ml', 1); v.c('rl', 0, 'mr', 1)
v.c('up', 0, 'tid'); v.c('tid', 1, 'sym'); v.c('sym', 0, 'sel', 1)
v.c('tid', 0, 'mk'); v.c('mk', 0, 'lp'); v.c('lp', 0, 'lt'); v.c('lt', 0, 'topen')
v.c('topen', 2, 'stopd'); v.c('stopd', 0, 'dly')          # 新的 play 取消還在等的 stop
v.c('topen', 1, 'rsf'); v.c('topen', 1, 'store', 1); v.c('topen', 0, 'one'); v.c('one', 0, 'rsf')
v.c('rsf', 0, 'gmul'); v.c('gmul', 0, 'ml'); v.c('gmul', 0, 'mr'); v.c('ml', 0, 'tl'); v.c('mr', 0, 'tr')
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

# ---------------- castle.pd：主 patch ----------------
m = Patch(1100, 760)
m.text(20, 10, esc('午夜鬼堡 sound 電腦：收 interactive 送來的 OSC（UDP 9000），播音檔、做惡魔的破綻、合成鐘聲。'))
m.text(20, 34, esc('指令：/sound/play id az el gain loop tell｜/sound/stop id fade｜/sound/amb id｜/sound/bell good|bad|odd｜/sound/duck level ms｜/sound/rotate turns secs｜/sound/allstop'))
m.obj('lb', 900, 70, 'loadbang')
m.msg('dsp', 900, 100, esc('; pd dsp 1'))
m.obj('net', 20, 70, 'netreceive -u -b 9000')
m.obj('osc', 20, 100, 'oscparse')
m.obj('lt', 20, 130, 'list trim')
m.obj('pr', 220, 130, 'print castle')
m.obj('rs', 20, 160, 'route sound')
m.obj('rc', 20, 190, 'route play stop amb bell duck rotate allstop')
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
m.obj('amp', 760, 290, 'list prepend play')
m.obj('ama', 760, 320, 'list append 0 0 0.35 1')
m.obj('amt', 760, 350, 'list trim')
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
# 輸出（雙聲道；現場換成 64 聲道時改這裡和 castle-voice 的方位計算）
m.obj('cl', 20, 690, 'catch~ castle-L')
m.obj('cr', 200, 690, 'catch~ castle-R')
m.obj('cb', 380, 690, 'catch~ castle-bell')
m.obj('sl', 20, 720, '+~')
m.obj('sr', 200, 720, '+~')
m.obj('ml', 20, 750, '*~')
m.obj('mr', 200, 750, '*~')
m.obj('dac', 20, 790, 'dac~ 1 2')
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
m.c('rc', 2, 'ra'); m.c('ra', 0, 'amstop'); m.c('ra', 1, 'tam'); m.c('tam', 1, 'amstop'); m.c('tam', 0, 'amp')
m.c('amstop', 0, 'ambv'); m.c('amp', 0, 'ama'); m.c('ama', 0, 'amt'); m.c('amt', 0, 'ambv')
m.c('rc', 3, 'bell')
m.c('rc', 4, 'dk'); m.c('dk', 0, 'dkl')
m.c('rc', 5, 'rup'); m.c('rup', 0, 'rx'); m.c('rup', 1, 'rms'); m.c('rx', 0, 'rpk'); m.c('rms', 0, 'rpk', 1); m.c('rms', 0, 'rdel', 1)
m.c('rpk', 0, 'rmsg'); m.c('rmsg', 0, 'rline'); m.c('rline', 0, 'rsend'); m.obj('rb', 1000, 360, 't b'); m.c('rpk', 0, 'rb'); m.c('rb', 0, 'rdel'); m.c('rdel', 0, 'r0'); m.c('r0', 0, 'rsend')
m.obj('tas', 700, 420, 't b b'); m.msg('dstop', 450, 290, 'stop')
m.c('rc', 6, 'tas'); m.c('tas', 0, 'allm'); m.c('tas', 1, 'dstop'); m.c('dstop', 0, 'd1'); m.c('dstop', 0, 'd2')
m.obj('bv', 380, 720, '*~ 0.4')
m.c('cl', 0, 'sl'); m.c('cr', 0, 'sr'); m.c('cb', 0, 'bv'); m.c('bv', 0, 'sl', 1); m.c('bv', 0, 'sr', 1)
m.c('sl', 0, 'ml'); m.c('sr', 0, 'mr'); m.c('dkl', 0, 'ml', 1); m.c('dkl', 0, 'mr', 1)
m.c('ml', 0, 'dac'); m.c('mr', 0, 'dac', 1)
m.msg('dkinit', 560, 310, '1')
m.c('lb', 0, 'dkinit'); m.c('dkinit', 0, 'dkl'); m.c('tas', 1, 'dkinit')   # allstop 也把壓低的音量放回來
m.save('castle.pd')
print('pd/ 產生完成')

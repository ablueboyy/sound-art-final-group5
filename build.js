// 第五組 期末專案提案：Midnight Castle 午夜鬼堡——惡魔的夜間導覽
// 沿用遊戲《BANG》的場景（午夜、古堡、惡魔、鐘聲），不沿用賭局玩法
// 執行：NODE_PATH=$PWD/node_modules node build.js
const pptxgen = require('pptxgenjs');
const { applyTheme } = require('/home/ablueboyy/.claude/skills/synced/a1e8219e-0e6f-41fc-82b4-62aeb6fd7aca_d536f875-5dd8-4c35-8768-b8cdcaa34454/pptx/scripts/apply_theme.js');

const GOTH = 'UnifrakturCook', ZH = 'Noto Serif TC', BODY = 'Noto Sans TC', NUM = 'Russo One';
const X = {
  cream: 'EBE3CB', mute: 'CFC7B2', dim: '9A927E',
  gold: 'FFE08A', gold2: 'E6C35C', red: 'FF4A5E', blood: 'C4202F', wine: '7A1B1D', navy: '1E2C63', teal: '5FB3C4', flame: 'F2A65A',
};
const THEME = {
  name: 'Midnight Castle', headFontFace: ZH, bodyFontFace: BODY,
  colors: { dk1: '020304', lt1: X.cream, dk2: '06212B', lt2: X.mute, accent1: 'B3132E', accent2: X.gold2, accent3: '0E4A5A', accent4: X.wine, accent5: X.navy, accent6: X.dim, hlink: X.gold, folHlink: X.mute },
};

const pres = new pptxgen();
pres.layout = 'LAYOUT_16x9';
pres.title = '第五組 期末專案提案 — Midnight Castle 午夜鬼堡';
pres.theme = { headFontFace: ZH, bodyFontFace: BODY };
pres.defineSlideMaster({ title: 'WAVES', background: { path: 'bg_title.jpg' } });
pres.defineSlideMaster({
  title: 'CONTENT', background: { path: 'bg_content.jpg' },
  objects: [{ text: { text: '第五組 · Midnight Castle 午夜鬼堡', options: { x: 0.45, y: 5.22, w: 4, h: 0.22, fontSize: 9, color: X.dim, fontFace: BODY, margin: 0 } } }],
  slideNumber: { x: 9.05, y: 5.2, w: 0.5, h: 0.25, fontSize: 9, color: X.dim, fontFace: NUM, align: 'right' },
});
pres.defineSlideMaster({ title: 'BLACK', background: { color: '000000' } });

let n = 0;
const id = p => p + (++n);
const T = (s, text, o) => s.addText(text, Object.assign({ isTextBox: true, fontFace: BODY, color: X.cream, margin: 0, objectName: id('t') }, o));
const RR = (s, o) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, Object.assign({ rectRadius: 0.06, objectName: id('r') }, o));
const panel = (s, x, y, w, h, o = {}) => RR(s, Object.assign({ x, y, w, h, fill: { color: '000000', transparency: 45 }, line: { color: X.cream, width: 0.75, transparency: 75 } }, o));
const head = (s, en, zh) => {
  T(s, en, { x: 0.5, y: 0.3, w: 9, h: 0.4, fontSize: 18, fontFace: GOTH, color: X.gold });
  T(s, zh, { x: 0.5, y: 0.7, w: 9, h: 0.6, fontSize: 28, bold: true, fontFace: ZH });
};
const stamp = (s, x, y, w, h, text, color, rot = -6, fs = 12) => {
  s.addShape(pres.shapes.RECTANGLE, { x, y, w, h, rotate: rot, fill: { color: '000000', transparency: 60 }, line: { color, width: 1.5 }, objectName: id('st') });
  T(s, text, { x, y, w, h, rotate: rot, align: 'center', valign: 'middle', fontSize: fs, bold: true, fontFace: ZH, color });
};
// 拱門（門的圖示）：圓頂＋門身
const door = (s, x, y, w, h, label, color = X.cream, lit = false) => {
  s.addShape(pres.shapes.OVAL, { x, y, w, h: w, fill: { color: lit ? '2A1D00' : '000000', transparency: lit ? 10 : 35 }, line: { color, width: 1.25 }, objectName: id('arc') });
  s.addShape(pres.shapes.RECTANGLE, { x, y: y + w / 2, w, h: h - w / 2, fill: { color: lit ? '2A1D00' : '000000', transparency: lit ? 10 : 35 }, line: { color, width: 1.25 }, objectName: id('door') });
  s.addShape(pres.shapes.RECTANGLE, { x: x + 0.02, y: y + w / 2 - 0.02, w: w - 0.04, h: 0.06, fill: { color: lit ? '2A1D00' : '0B0B0B' }, line: { type: 'none' }, objectName: id('seam') });
  if (label) T(s, label, { x: x - 0.2, y: y + w * 0.45, w: w + 0.4, h: h - w * 0.45, align: 'center', valign: 'middle', fontSize: 13, bold: true, fontFace: ZH, color });
};
// 燭火圖示
const candle = (s, x, y, lit = true, sc = 1) => {
  if (lit) s.addShape(pres.shapes.OVAL, { x: x + 0.07 * sc, y, w: 0.16 * sc, h: 0.26 * sc, fill: { color: X.flame }, line: { type: 'none' }, objectName: id('fl') });
  s.addShape(pres.shapes.RECTANGLE, { x: x + 0.05 * sc, y: y + 0.28 * sc, w: 0.2 * sc, h: 0.45 * sc, fill: { color: lit ? X.cream : '3A3630' }, line: { type: 'none' }, objectName: id('cd') });
};
const cell = (t, o = {}) => ({ text: t, options: Object.assign({ color: X.mute, fill: { color: '000000', transparency: 45 } }, o) });
const hd = t => cell(t, { color: X.gold, bold: true, fontFace: ZH, fill: { color: '000000', transparency: 20 } });
const table = (s, rows, o) => s.addTable(rows, Object.assign({ x: 0.5, y: 1.5, w: 9, fontSize: 12, fontFace: BODY, border: { type: 'solid', color: X.cream, pt: 0.5 }, valign: 'middle', margin: [0, 0.1, 0, 0.12], objectName: id('tbl') }, o));
const notes = (s, t) => s.addNotes(t);

// 1 封面 ──────────────────────────────────────────────
let s = pres.addSlide({ masterName: 'WAVES' });
T(s, '數位聲音藝術與創作 · 115-1 期末專案提案 · 第五組', { x: 0.6, y: 0.55, w: 8.8, h: 0.3, fontSize: 12, color: X.mute, charSpacing: 2 });
T(s, 'Midnight Castle', { x: 0.6, y: 1.25, w: 8.8, h: 1.1, fontSize: 60, fontFace: GOTH, shadow: { type: 'outer', color: '000000', blur: 10, offset: 3, angle: 90, opacity: 0.7 } });
T(s, '午夜鬼堡', { x: 0.6, y: 2.4, w: 8.8, h: 0.7, fontSize: 34, bold: true, fontFace: ZH });
T(s, '惡魔帶你夜遊古堡：每一場都不一樣的沉浸式聲音展演', { x: 0.6, y: 3.15, w: 8.8, h: 0.4, fontSize: 16, color: X.mute, fontFace: ZH });
T(s, '組員：', { x: 0.6, y: 4.55, w: 8.8, h: 0.3, fontSize: 11, color: X.dim });
notes(s, '我們第五組的期末專案叫「午夜鬼堡」。場景來自我們做過的遊戲《BANG》：午夜、一座古堡、一個看不見的惡魔。這次它不是遊戲，而是一場由惡魔帶路、在小黑盒裡自動上演的聲音導覽。');

// 2 概念：從遊戲到展演 ＋ 三個關鍵字 ─────────────────────
s = pres.addSlide({ masterName: 'CONTENT' });
head(s, 'Concept', '沿用遊戲的古堡，變成一場惡魔帶路的聲音導覽');
T(s, [
  { text: '場景來自我們的遊戲《BANG》：午夜闖入古堡、看不見的惡魔、鐘聲報時。' , options: { breakLine: true } },
  { text: '這次不是遊戲：觀眾坐在小黑盒中央，被惡魔帶著夜遊古堡，整場約 5 分鐘。' },
], { x: 0.5, y: 1.45, w: 9, h: 0.75, fontSize: 14, color: X.mute, paraSpaceAfter: 4 });
[
  ['隨機', 'Chance', '每個房間有一池聲音事件，每晚出現的時機和方位都不同。', X.teal],
  ['選擇', 'Choice', '選下一間去哪個房間，再在房間裡做一個二選一；哪個才對，要靠聽聲音的線索。', X.gold],
  ['回應', 'Response', '惡魔嚮導評論你們的選擇，古堡的聲音也跟著改變。', X.red],
].forEach(([zh, en, d, c], i) => {
  const x = 0.5 + i * 3.1;
  panel(s, x, 2.4, 2.8, 2.5);
  T(s, en, { x: x + 0.3, y: 2.55, w: 2.2, h: 0.4, fontSize: 16, fontFace: GOTH, color: c });
  T(s, zh, { x: x + 0.3, y: 2.95, w: 2.2, h: 0.6, fontSize: 28, bold: true, fontFace: ZH });
  T(s, d, { x: x + 0.3, y: 3.7, w: 2.25, h: 1.05, fontSize: 13, color: X.mute, valign: 'top' });
});
notes(s, '我們的場景來自自己做的遊戲《BANG》：午夜、古堡、看不見的惡魔。但這次不是遊戲，而是由惡魔帶路的聲音導覽。三個關鍵字：每晚隨機的聲音、全場一起做的選擇、會回應你的惡魔。（約 40 秒）');

// 3 路線：自己決定房間順序 ─────────────────────────────
s = pres.addSlide({ masterName: 'CONTENT' });
head(s, 'The Route', '下一間去哪裡，由你們決定');
T(s, '入口', { x: 0.45, y: 2.35, w: 0.9, h: 0.4, align: 'center', fontSize: 15, bold: true, fontFace: ZH, color: X.mute });
T(s, '›', { x: 1.3, y: 2.25, w: 0.4, h: 0.6, align: 'center', fontSize: 26, color: X.gold });
panel(s, 1.75, 1.5, 5.6, 2.15, { line: { color: X.gold, width: 1, dashType: 'dash' } });
[['大廳', '②'], ['地窖', '①'], ['圖書館', '④'], ['禮拜堂', '③']].forEach(([r, k], i) => {
  const x = 2.05 + i * 1.33;
  T(s, k, { x, y: 1.6, w: 0.8, h: 0.3, align: 'center', fontSize: 14, color: X.gold });
  door(s, x, 1.95, 0.8, 1.2, r, X.gold, true);
});
T(s, '例：某一場的順序', { x: 1.75, y: 3.25, w: 5.6, h: 0.3, align: 'center', fontSize: 10, color: X.dim });
T(s, '›', { x: 7.4, y: 2.25, w: 0.4, h: 0.6, align: 'center', fontSize: 26, color: X.gold });
door(s, 7.95, 1.95, 0.8, 1.2, '鐘樓', X.red, false);
T(s, '4 AM 結局', { x: 7.75, y: 3.25, w: 1.2, h: 0.3, align: 'center', fontSize: 11, color: X.red, bold: true });
[
  ['四間都會走到', '每間結束後，從還沒去過的房間投票選下一間；做出來的房間全部會被聽到。'],
  ['順序會改變聽到的東西', '順序共 24 種：每間帶走的聲音不同，惡魔的台詞也會提到你們剛從哪裡來。'],
].forEach(([h, d], i) => {
  const x = 0.5 + i * 4.6;
  panel(s, x, 3.85, 4.4, 1.1);
  T(s, h, { x: x + 0.25, y: 3.95, w: 3.9, h: 0.35, fontSize: 14, bold: true, fontFace: ZH, color: X.gold });
  T(s, d, { x: x + 0.25, y: 4.32, w: 3.95, h: 0.55, fontSize: 12, color: X.mute, valign: 'top' });
});
notes(s, '四個房間的順序由觀眾決定：每走完一間，就從還沒去過的房間投票選下一間。這樣四間都會被聽到，但順序有 24 種，每場聽到的故事都不一樣。最後一定在凌晨四點走進鐘樓迎接結局。（約 40 秒）');

// 4 體驗流程 ───────────────────────────────────────────
s = pres.addSlide({ masterName: 'CONTENT' });
head(s, 'One Night', '體驗流程：從午夜到天亮，約 5 分鐘');
[['0:00–0:30', '開場', '全黑，惡魔的獨白'], ['0:30–4:30', '四個房間', '每個房間約 1 分鐘'], ['4:30–5:00', '鐘樓', '揭曉結局']]
  .forEach(([t, h, d], i) => {
    const x = 0.5 + i * 3.1;
    panel(s, x, 1.55, 2.8, 1.35, i === 1 ? { line: { color: X.gold, width: 1 } } : {});
    T(s, t, { x: x + 0.25, y: 1.65, w: 2.3, h: 0.35, fontSize: 13, fontFace: NUM, color: X.gold });
    T(s, h, { x: x + 0.25, y: 2.0, w: 2.3, h: 0.4, fontSize: 17, bold: true, fontFace: ZH });
    T(s, d, { x: x + 0.25, y: 2.42, w: 2.3, h: 0.4, fontSize: 12, color: X.mute });
  });
T(s, '每一個房間裡發生的事', { x: 0.5, y: 3.1, w: 9, h: 0.3, fontSize: 14, bold: true, fontFace: ZH, color: X.gold });
[['Ⅰ 進房', '鐘響、空間轉換\n約 5 秒'], ['Ⅱ 聆聽', '隨機事件、把戲\n約 30 秒'], ['Ⅲ 二選一', '手機投票\n10 秒'], ['Ⅳ 回應', '惡魔評論\n約 5 秒'], ['Ⅴ 下一間', '投票選房間\n10 秒']]
  .forEach(([h, d], i) => {
    const x = 0.5 + i * 1.84;
    panel(s, x, 3.5, 1.68, 1.4, { fill: { color: '000000', transparency: 30 } });
    T(s, h, { x: x + 0.15, y: 3.65, w: 1.45, h: 0.4, fontSize: 15, bold: true, fontFace: ZH, color: i === 1 ? X.gold : X.cream });
    T(s, d, { x: x + 0.15, y: 4.1, w: 1.42, h: 0.7, fontSize: 11, color: X.mute, valign: 'top' });
  });
notes(s, '在小黑盒裡整場約 5 分鐘：開場 30 秒惡魔獨白；接著四個房間各約 1 分鐘，每個房間是進房、聆聽、二選一、惡魔回應、選下一間（最後一間直接進鐘樓）；最後 30 秒在鐘樓揭曉結局。沒有人投票時，惡魔會自己決定。（約 40 秒）');

// 5 四個選擇 ───────────────────────────────────────────
s = pres.addSlide({ masterName: 'CONTENT' });
head(s, 'Four Choices', '四個房間，四個二選一：沒有固定的正確答案');
const L = t => cell('光｜' + t, { color: X.gold });
const D = t => cell('影｜' + t, { color: X.red });
table(s, [[hd('房間'), hd('惡魔問'), hd('選項 A'), hd('選項 B'), hd('聲音線索')], ...[
  ['大廳', '「要跟哪一幅畫像說話？」', L('哭泣的女人'), D('微笑的男人'), '男人的笑聲慢了半拍，像回音'],
  ['地窖', '「牆後有東西在敲。要打開嗎？」', L('打開牆'), D('不理它'), '敲擊是求救的節奏'],
  ['圖書館', '「有本書在叫你的名字。要讀嗎？」', D('讀出來'), L('闔上書'), '低語跟惡魔是同一個聲音'],
  ['禮拜堂', '「燭火快熄了。要點燃，還是讓它熄？」', D('點燃'), L('讓它熄滅'), '燭光一亮，腳步聲就靠近'],
].map(r => [cell(r[0], { color: X.cream, bold: true, fontFace: ZH }), cell(r[1], { color: X.mute, fontFace: ZH, italic: true }), r[2], r[3], cell(r[4], { fontSize: 11 })])],
{ colW: [0.85, 2.6, 1.6, 1.6, 2.35], rowH: 0.55, fontSize: 12 });
T(s, [
  { text: '光的印記　', options: { color: X.gold, bold: true } },
  { text: '影的印記　', options: { color: X.red, bold: true } },
  { text: '觀眾看不到印記；每個選項都有自己的聲音，聽懂線索的人才知道該選哪個。' },
], { x: 0.5, y: 4.4, w: 9, h: 0.5, fontSize: 12, color: X.mute, valign: 'middle' });
notes(s, '每個房間都是二選一，但沒有固定模式：地窖要接受惡魔的提議打開牆，圖書館卻要拒絕。每個選項會留下光或影的印記，觀眾看不到，只能從聲音線索判斷，例如圖書館的低語其實跟惡魔是同一個聲音。不管選哪個，都會聽到那個選項自己的聲音。（約 50 秒）');

// 6 選擇之外 ───────────────────────────────────────────
s = pres.addSlide({ masterName: 'CONTENT' });
head(s, 'Beyond Choices', '選擇之外：古堡還會做這些事');
[
  ['帶走的聲音', 'Souvenirs', '每個房間會有一段聲音跟著你們走：地窖的鐵鏈、圖書館的翻書聲……一路疊在背後。到了鐘樓，四段聲音合成一段完整的旋律。', X.gold],
  ['手機裡的燭火', 'Candlelight', '每支手機的畫面是一根蠟燭。惡魔偶爾隨機挑幾支手機，讓它們發出低語或震動：鬼就坐在你旁邊。', X.flame],
  ['惡魔的把戲', 'Tricks', '惡魔會隨機耍把戲：突然全黑靜音、整個聲場繞著觀眾旋轉、鐘聲亂敲。每一場出現的把戲和時機都不一樣。', X.red],
].forEach(([zh, en, d, c], i) => {
  const x = 0.5 + i * 3.1;
  panel(s, x, 1.55, 2.8, 2.9);
  T(s, en, { x: x + 0.25, y: 1.7, w: 2.3, h: 0.4, fontSize: 16, fontFace: GOTH, color: c });
  T(s, zh, { x: x + 0.25, y: 2.1, w: 2.3, h: 0.5, fontSize: 20, bold: true, fontFace: ZH });
  T(s, d, { x: x + 0.25, y: 2.75, w: 2.35, h: 2.0, fontSize: 12, color: X.mute, valign: 'top' });
});
notes(s, '除了投票之外，還有三件事。第一，帶走的聲音：每個房間會有一段聲音跟著大家，到鐘樓合成完整旋律，順序不同，疊出來的過程也不同。第二，手機裡的燭火：惡魔會隨機挑幾支手機發出低語或震動，讓鬼就像坐在旁邊。第三，惡魔的把戲：隨機的全黑、聲場旋轉、鐘聲亂敲。（約 50 秒）');

// 7 結局 ───────────────────────────────────────────────
s = pres.addSlide({ masterName: 'CONTENT' });
head(s, 'Dawn', '結局：天亮時，光多還是影多？');
panel(s, 0.5, 1.55, 2.85, 2.6, { fill: { color: '2A1D00', transparency: 25 }, line: { color: X.gold, width: 1.25 } });
T(s, '光比較多', { x: 0.75, y: 1.7, w: 2.4, h: 0.45, fontSize: 17, bold: true, fontFace: ZH, color: X.gold, valign: 'middle' });
T(s, '「天亮了……這次，算你們走運。」', { x: 0.75, y: 2.25, w: 2.4, h: 0.6, fontSize: 13, italic: true, fontFace: ZH, color: X.gold, valign: 'top' });
T(s, '旋律變得明亮，大門打開，晨風和鳥叫湧進來。', { x: 0.75, y: 2.95, w: 2.4, h: 1.05, fontSize: 12, valign: 'top' });
panel(s, 3.575, 1.55, 2.85, 2.6, { line: { color: X.cream, width: 1, dashType: 'dash' } });
T(s, '2 比 2 平手', { x: 3.825, y: 1.7, w: 2.4, h: 0.45, fontSize: 17, bold: true, fontFace: ZH, valign: 'middle' });
T(s, '「那就交給命運吧。」', { x: 3.825, y: 2.25, w: 2.4, h: 0.6, fontSize: 13, italic: true, fontFace: ZH, color: X.mute, valign: 'top' });
T(s, '惡魔擲一枚硬幣，硬幣在場中旋轉、落地，隨機走向其中一個結局。', { x: 3.825, y: 2.95, w: 2.4, h: 1.05, fontSize: 12, valign: 'top' });
panel(s, 6.65, 1.55, 2.85, 2.6, { fill: { color: '000000', transparency: 5 }, line: { color: X.blood, width: 1.25 } });
T(s, '影比較多', { x: 6.9, y: 1.7, w: 2.4, h: 0.45, fontSize: 17, bold: true, fontFace: ZH, color: X.red, valign: 'middle' });
T(s, '「你們已經是我的了。留下來吧。」', { x: 6.9, y: 2.25, w: 2.4, h: 0.6, fontSize: 13, italic: true, fontFace: ZH, color: X.red, valign: 'top' });
T(s, '旋律走調，大門重重關上，今晚的聲音全部回來圍住觀眾。', { x: 6.9, y: 2.95, w: 2.4, h: 1.05, fontSize: 12, color: X.mute, valign: 'top' });
T(s, '結局只有兩種，但走到哪一個，要靠耳朵。', { x: 0.5, y: 4.4, w: 9, h: 0.35, fontSize: 15, color: X.gold, fontFace: ZH, align: 'center' });
notes(s, '在鐘樓，一路帶來的四段聲音先合成一段旋律，接著揭曉結局。結局只有兩種，看四次選擇留下的光和影哪個多。光多，惡魔放大家走；影多，大家被留在古堡裡。如果剛好 2 比 2，惡魔會擲硬幣，隨機決定結局。所以想要離開，就要認真聽每個房間的線索。（約 40 秒）');

// 8 參考資料（一頁四個，附連結）──────
const REFS = [
  ['法國布盧瓦皇家城堡 聲光秀', '《Ainsi Blois vous est conté》', '投影在城堡中庭的四面牆上，約 45 分鐘，由知名演員的旁白帶觀眾走過城堡近千年的歷史。', '借鑑：城堡本身就是舞台，由一個聲音帶著觀眾認識它。', 'https://www.youtube.com/watch?v=bP5FZ1g3QYI', '1:05'],
  ['Moment Factory《Arbora Lumina》', '法國諾曼第 Harcourt 莊園（2025）', '1.2 公里的夜間步道，從古老的樹園一路走到中世紀城堡，結合投影、燈光與空間化的原創配樂。', '借鑑：夜裡一段一段走向城堡，用空間聲音帶路。', 'https://www.youtube.com/watch?v=Um5kRrYv9Dk', '1:38'],
  ['故事工廠《咒的多重宇宙》', '沉浸式劇場（臺北虎山）', '觀眾先看完恐怖電影《咒》，再被帶進依劇情打造的廢墟探險，演員就藏在裡面。', '借鑑：讓觀眾走進恐怖故事裡，而不是坐著看。', 'https://www.youtube.com/watch?v=BDPKmOiY4GQ', '0:22'],
  ['C-LAB 臺灣聲響實驗室', 'Spatial Audio Field（2019）', '臺灣第一座沉浸式聲音劇場，49.4 聲道的喇叭陣列環繞 75 個座位。', '借鑑：多聲道環場的聲音展演，與小黑盒的條件相近。', 'https://www.youtube.com/watch?v=rdE8q2dYtjw', '4:16'],
];
s = pres.addSlide({ masterName: 'CONTENT' });
head(s, 'References', '參考資料：城堡的光影與夜間步道');
const REF2 = REFS.slice(0, 2);
REF2.forEach(([name, sub, d, b, url, len], i) => {
  const x = 0.5 + i * 4.6, y = 1.55;
  panel(s, x, y, 4.4, 3.35);
  T(s, name, { x: x + 0.3, y: y + 0.2, w: 3.9, h: 0.4, fontSize: 15, bold: true, fontFace: ZH, color: X.gold });
  T(s, sub, { x: x + 0.3, y: y + 0.65, w: 3.8, h: 0.28, fontSize: 12, color: X.mute, italic: true });
  T(s, d, { x: x + 0.3, y: y + 1.1, w: 3.8, h: 1.0, fontSize: 14, color: X.cream, valign: 'top' });
  T(s, b, { x: x + 0.3, y: y + 2.15, w: 3.8, h: 0.6, fontSize: 14, color: X.gold, fontFace: ZH, valign: 'top' });
  T(s, [{ text: '▶ 看影片（' + len + '）', options: { hyperlink: { url, tooltip: url }, color: X.teal, underline: { style: 'sng' } } }], { x: x + 0.3, y: y + 2.85, w: 3.8, h: 0.3, fontSize: 13 });
});
notes(s, REF2.map(r => r[0] + '：' + r[2] + r[3]).join('\n') + '\n\n影片：\n' + REF2.map(r => r[0] + '（' + r[5] + '）　' + r[4]).join('\n') + '\n（約 40 秒）');

// 9 實作方式 ───────────────────────────────────────────
s = pres.addSlide({ masterName: 'CONTENT' });
head(s, 'System', '實作方式');
[['觀眾手機', '投票、手機燭火\n（沿用遊戲的手機端）'], ['導覽程式', '計時、隨機事件、挑台詞\n用 OSC 送出'], ['Pure Data', '即時合成、變聲\n房間殘響'], ['SpatGRIS', '依喇叭配置定位\n小黑盒 64 聲道']]
  .forEach(([h, d], i) => {
    const x = 0.5 + i * 2.32;
    panel(s, x, 1.55, 2.08, 1.5, i === 2 ? { line: { color: X.gold, width: 1 } } : {});
    T(s, h, { x: x + 0.1, y: 1.7, w: 1.88, h: 0.4, fontSize: 15, bold: true, fontFace: ZH, align: 'center', color: i === 2 ? X.gold : X.cream });
    T(s, d, { x: x + 0.1, y: 2.2, w: 1.88, h: 0.75, fontSize: 11, color: X.mute, align: 'center', valign: 'top' });
    if (i < 3) T(s, '›', { x: x + 2.08, y: 2.1, w: 0.24, h: 0.4, align: 'center', fontSize: 18, color: X.gold, valign: 'middle' });
  });
[
  ['方位', '觀眾坐中央；房間的聲音散布在環場喇叭，惡魔在頭頂和身後移動。'],
  ['房間', '每個房間是一組殘響、濾波與底噪設定，換房間時整個聲場轉換。'],
  ['手機', '手機畫面是燭火；被惡魔挑中的手機會發出低語或震動。'],
].forEach(([h, d], i) => {
  T(s, h, { x: 0.5, y: 3.35 + i * 0.52, w: 1.3, h: 0.42, fontSize: 13, bold: true, fontFace: ZH, color: X.gold, valign: 'middle' });
  T(s, d, { x: 1.8, y: 3.35 + i * 0.52, w: 7.7, h: 0.42, fontSize: 13, color: X.mute, valign: 'middle' });
});
T(s, '聲道配置會再跟老師和場地確認。', { x: 0.5, y: 4.95, w: 9, h: 0.22, fontSize: 10, color: X.dim });
notes(s, '技術上沿用遊戲的手機端和 Pure Data 音色。導覽程式負責計時、隨機事件和挑台詞，用 OSC 送給 PD 發聲，再由 SpatGRIS 分配到小黑盒的喇叭。（約 40 秒）');

// 10 結尾 ─────────────────────────────────────────────
s = pres.addSlide({ masterName: 'WAVES' });
T(s, '午夜了，惡魔在門口等你。', { x: 0.5, y: 1.7, w: 9, h: 0.9, fontSize: 32, bold: true, fontFace: ZH, align: 'center', valign: 'middle', shadow: { type: 'outer', color: '000000', blur: 10, offset: 3, angle: 90, opacity: 0.7 } });
T(s, 'Midnight Castle', { x: 0.5, y: 2.7, w: 9, h: 0.7, fontSize: 32, fontFace: GOTH, align: 'center', color: X.gold });
T(s, '第五組 · 謝謝聆聽', { x: 0.5, y: 4.4, w: 9, h: 0.35, fontSize: 14, color: X.mute, align: 'center' });
notes(s, '謝謝大家。');

(async () => {
  await pres.writeFile({ fileName: 'group5_midnight_castle.pptx' });
  await applyTheme('group5_midnight_castle.pptx', THEME);
  console.log('done');
})();

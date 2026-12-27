// 午夜鬼堡：整場內容的唯一來源。
// 台詞、音檔、房間、畫面組合都在這裡。改這個檔，文件和佔位音檔可以重新產生（npm run docs / npm run sounds）。
//
// 方位 az：0＝正前方，90＝右，180＝正後方，270＝左。el：0＝水平，1＝頭頂。
// 三個房間：大廳（前 0）、地窖（左 270）、禮拜堂（右 90）。後方留給惡魔。

'use strict';

// ---------- 台詞 ----------
// who：devil 屋主（就是「復原者」：當年放火、把古堡復原成原樣掩蓋秘密的人，全程只有聲音）、
//      caller 電話裡的聲音、woman 女人、prisoner 地窖裡的人、whisper 禮拜堂的耳語、caption 只有字的旁白
// 故事：多年前古堡失火，屋主命令所有人到鐘塔集合，鐘響了，紀錄寫「全員撤離」——但有人沒走到鐘塔。
//       今晚警探（觀眾）接到電話：「古堡又失火了」。趕到時只有一座空古堡，電話裡傳來「救我」。
//       屋主帶警探走三個房間；每間都有兩個聲音，其中一個是他假扮的。找到真相，鐘才會好好響。
const LINES = {
  // 開場短片（字幕旁白＋電話）
  f_01: { who: 'caption', text: '莊園火警　救援紀錄' },
  f_02: { who: 'caption', text: '起火：廚房　時間：1928年4月7日 晚上十一點二十分' },
  f_03: { who: 'caption', text: '疏散地點：鐘塔' },
  f_04: { who: 'caption', text: '撤離人數：十四　簽到下山人數：十四' },
  f_05: { who: 'caption', text: '備註：撤離後醫院收容傷患為十三人。' },
  f_06: { who: 'caption', text: '今晚　十一點十二分　來電' },
  c_call1: { who: 'caller', text: '喂？喂？你是警察嗎？莊園燒起來了，我在、在下——', az: 0, note: '電話音質，很急、喘，最後被切斷' },
  f_07: { who: 'caption', text: '十一點五十五分　抵達莊園。無火警。屋內無燈。' },
  c_call2: { who: 'caller', text: '我在下面。救我……', az: 180, near: 1, note: '電話雜訊裡，像是從背後傳來' },
  // 開場（屋主登場）
  d_open_01: { who: 'devil', text: '先不要轉頭。我站在你們背後比較好講話。', az: 180, near: 1, note: '貼耳氣音' },
  d_open_02: { who: 'devil', text: '你們是接到電話來的吧？那支電話，其實好像已經壞很多年了。', az: 200, note: '客氣、像導遊' },
  d_open_03: { who: 'devil', text: '來都來了，就跟我玩個遊戲吧。', az: 0, note: '慢，帶笑；講完背後大門「砰」關上（slam）' },
  d_open_04: { who: 'devil', text: '你們會在三個房間內做出三個選擇。只要選對了選擇，我就考慮放你們走……', az: 0, note: '這句講清楚玩法' },
  d_laugh:   { who: 'devil', text: '（低聲笑）', az: 0, note: '不說話的笑，3–4 秒' },
  d_open_05: { who: 'devil', text: '蠟燭拿好喔。這邊的燈我還沒修好。', az: 270, note: '像提醒也像威脅' },
  d_open_06: { who: 'devil', text: '樓上那個鐘等一下會敲三下。', el: 1, note: '莊重，這是規則' },
  d_open_07: { who: 'devil', text: '只要你們成功讓鐘響兩聲我就放你們走好了。', el: 1, note: '一字一字講清楚' },
  d_open_08: { who: 'devil', text: '不到兩次，就留下來陪我吧。我在這裡可孤單了……', az: 180, near: 1, note: '講得像在說一件小事' },
  d_open_09: { who: 'devil', text: '走吧，大廳在前面。', az: 0, note: '回到導遊語氣，輕快' },
  // 共用
  d_from_hall:   { who: 'devil', text: '剛剛那兩幅畫，你們有沒有覺得有點歪？' },
  d_from_cellar: { who: 'devil', text: '下面比較潮，衣服回去要晾。' },
  d_hush:        { who: 'devil', text: '噓，先聽。', el: 1, note: '氣音' },
  d_discuss:     { who: 'devil', text: '好，可以講話了。你們就做出選擇吧。', note: '輕快，像在看好戲' },
  d_behind:      { who: 'devil', text: '我在這裡喔。', az: 180, near: 1, note: '驚嚇用：貼耳氣音，全黑時從正後方' },
  d_last_room:   { who: 'devil', text: '最後一間了。這次我不會露出破綻了。', note: '得意' },
  d_novote:      { who: 'devil', text: '沒人要選？那我幫你們選。' },
  d_tie:         { who: 'devil', text: '平票？那我來選。' },
  d_trick_black: { who: 'devil', text: '燈又跳了。等我一下。', az: 180, near: 1 },
  d_trick_clock: { who: 'devil', text: '這個鐘我修過很多次了，它就是不聽。', el: 1 },
  // 大廳
  d_hall_intro: { who: 'devil', text: '大廳。這兩幅畫，我最喜歡了。其中一幅裡，關著那天晚上沒逃出去的人的靈魂。', note: '像介紹收藏品；另一幅是屋主自己（男人的笑臉）' },
  d_hall_q:     { who: 'devil', text: '另一幅……是我。你們要放誰出來？', note: '選對＝女人（被關的人）；跟地窖「哪邊後面真的有人」同一個邏輯' },
  d_hall_A:     { who: 'devil', text: '她一直在哭，從那天晚上開始。跟她說話幹嘛？', note: '不屑' },
  d_hall_B:     { who: 'devil', text: '選我啊。謝謝。', note: '滿意，帶笑' },
  w_help:       { who: 'woman', text: '是他在發出求救信號嗎……', az: 0, near: 1, note: '耳語，從大廳的方向（上一間選對才有）' },
  // 地窖：左右兩面封住的牆都在敲；只有一面是真的求救（SOS）
  d_cellar_intro: { who: 'devil', text: '歡迎來到地窖。以前放酒的，後來我把兩邊都封起來了。' },
  d_cellar_q:     { who: 'devil', text: '兩邊都在敲牆壁，可是只有一邊後面真的有人。你們要打開哪邊？' },
  d_cellar_A:     { who: 'devil', text: '欸，那面牆我砌很久耶。' },
  p_thanks:       { who: 'prisoner', text: '謝謝……', note: '很虛弱，接在砸牆的聲音後面' },
  d_cellar_B:     { who: 'devil', text: '看來不用擔心她被救走了……', note: '慢慢地、滿意' },
  p_help:         { who: 'prisoner', text: '一定別讓它進來……', az: 270, near: 1, note: '喘著氣，從地窖的方向（上一間選對才有）' },
  // 禮拜堂
  d_chapel_intro: { who: 'devil', text: '禮拜堂。這間我比較少進來。' },
  d_chapel_q:     { who: 'devil', text: '外面好像有東西很想進來。蠟燭要留著，還是吹滅？' },
  d_chapel_out:   { who: 'devil', text: '它的眼睛是瞎了嗎……' },
  d_chapel_lit:   { who: 'devil', text: '這麼亮，它看得到啊。' },
  // 鐘樓與結局
  d_tower_01:     { who: 'devil', text: '到了。那天晚上，大家就站在你們現在站的地方。', el: 1 },
  d_tower_02:     { who: 'devil', text: '一間一間來。有鐘聲就是答對了；聽到尖叫……就是錯了。', el: 1 },
  d_end_good:     { who: 'devil', text: '天亮了。門開了，自己走吧。', el: 1 },
  d_end_count0:   { who: 'devil', text: '一次都沒答對？', el: 1 },
  d_end_count1:   { who: 'devil', text: '只答對一次阿。', el: 1 },
  d_end_bad:      { who: 'devil', text: '那就留下來陪我吧……', az: 180, near: 1 },
};

// ---------- 音效 ----------
// kind 決定佔位音檔怎麼生（tools/make_sounds.py）；desc 是給錄音／音效組的說明。
const SFX = {
  // 背景音樂：小調、很多七和弦（小七、半減七、減七、屬七降九），慢、輕，可以無縫循環
  amb_gate:   { kind: 'bgm_gate', loop: 1, desc: '背景音樂：D 小調鋪底（Dm7 → B♭maj7 → Gm7 → A7♭9），高音零星的鐘琴' },
  amb_hall:   { kind: 'bgm_hall', loop: 1, desc: '背景音樂：A 小調音樂盒慢圓舞曲（Am(maj7) → Am7 → Fmaj7 → E7），像壞掉的八音盒' },
  amb_cellar: { kind: 'bgm_cellar', loop: 1, desc: '背景音樂：C 小調低音（Cm7 → A°7 → Fm7 → G7♭9），像心跳的低音脈動' },
  amb_chapel: { kind: 'bgm_chapel', loop: 1, desc: '背景音樂：E 小調管風琴（Em7 → Cmaj7 → Am7 → B7），很輕' },
  amb_tower:  { kind: 'bgm_tower', loop: 1, desc: '背景音樂：B 小調（Bm7 → Gmaj7 → C♯m7♭5 → F♯7），低沉的鐘聲' },
  door_creak: { kind: 'creak', desc: '木門吱呀打開' },
  fire_old:   { kind: 'fire', desc: '回憶裡的火：木頭燒裂聲，很悶、像隔了很多年（開場短片）' },
  phone_ring: { kind: 'phonering', desc: '老式電話鈴響兩聲（開場短片）' },
  phone_static: { kind: 'static', desc: '電話雜訊，斷斷續續（「救我」底下）' },
  clock12:    { kind: 'clock12', desc: '鐘樓敲 12 下，越敲越遠（約 8 秒）' },
  rep_hall:   { kind: 'musicbox', desc: '大廳代表聲音：八音盒一小段' },
  rep_cellar: { kind: 'chains', desc: '地窖代表聲音：鐵鏈拖地' },
  rep_chapel: { kind: 'organ', desc: '禮拜堂代表聲音：管風琴和弦' },
  w_sob:      { kind: 'sob', desc: '女人啜泣，3–4 秒' },
  m_laugh:    { kind: 'laugh', desc: '男人的笑聲，3 秒' },
  knock_sos:  { kind: 'sos', desc: '左牆內敲擊（真的）：三短、三長、三短，敲兩輪。「長」用慢而重、間隔拉開的悶擊' },
  knock_rand: { kind: 'knockrand', desc: '右牆內敲擊（屋主假扮）：音色和左邊一樣，但節奏亂、沒有規律，次數差不多' },
  chapel_dark:   { kind: 'darkpass', desc: '燭火暗：「呼」吹熄 → 安靜 → 門外腳步經過、停下嗅一嗅、又走遠（約 5 秒）。重點：黑暗裡牠沒發現我們' },
  chapel_bright: { kind: 'brightcome', desc: '燭火亮：火「轟」一下變大 → 門外腳步直直往這裡走、越來越快 → 門口低吼（約 4.5 秒）。重點：一亮牠就衝過來' },
  res_hall_A:   { kind: 'sobstop', desc: '啜泣停下，一聲輕嘆（可接女人「……謝謝你們」，待定）' },
  res_hall_B:   { kind: 'laughs', desc: '笑聲變大、分裂成很多個' },
  res_cellar_A: { kind: 'crash', desc: '左牆崩落、大口喘氣、鐵鏈落地（之後接 p_thanks）' },
  res_cellar_B: { kind: 'crashempty', desc: '右牆崩落，後面是空的；接著左牆的敲擊越來越弱，停在一半' },
  res_chapel_out: { kind: 'darkpass_long', desc: '燭火「呼」一聲吹熄；全暗裡，腳步在門外停下、嗅了很久，然後慢慢走遠（約 7 秒）' },
  res_chapel_lit: { kind: 'flare', desc: '火焰轟地燒起；腳步衝過來，很近的低吼，呼吸聲' },
  ev_hall:   { kind: 'knock1', desc: '隨機事件：畫框撞牆' },
  ev_cellar: { kind: 'drip1', desc: '隨機事件：老鼠跑過、水滴' },
  ev_chapel: { kind: 'creak', desc: '隨機事件：長椅吱嘎' },
  ding:      { kind: 'ding', desc: '很輕的「叮」：惡魔的破綻' },
  pendulum:  { kind: 'tick', desc: '鐘擺敲一下（鎖定時連敲三次）' },
  shriek:    { kind: 'shriek', desc: '驚嚇：尖叫' },
  walk:      { kind: 'steps', desc: '一群人往下一個房間走的腳步（轉場）' },
  steps_run:    { kind: 'run', desc: '驚嚇：有人從身後快速跑過來（2 秒）' },
  breath:       { kind: 'breath', desc: '耳邊沉重的呼吸（貼近、乾聲）' },
  steps_behind: { kind: 'stepsnear', desc: '氣氛：身後慢慢靠近、又停下的腳步' },
  scream_far:   { kind: 'screamfar', desc: '氣氛：遠處、身後某個房間傳來的尖叫' },
  bang:      { kind: 'bang', desc: '驚嚇：重擊' },
  stairs:    { kind: 'stairs', desc: '石階上往上爬的腳步（一群人、有迴音）' },
  dawn:      { kind: 'birds', desc: '晨風、鳥叫' },
  trapped:   { kind: 'shriek', desc: '壞結局：尖叫聲（繞場一圈）' },
  slam:      { kind: 'bang', desc: '大門重重關上' },
  bell_good: { kind: 'bellgood', desc: '正確的鐘（PD 即時合成；此檔給模擬器與 QLab 備用）' },
  bell_bad:  { kind: 'bellbad', desc: '走調、破掉的鐘（同上）' },
  clock_odd: { kind: 'wallclock', desc: '把戲：掛鐘亂報時的一下（不要像鐘樓的鐘，鐘樓的鐘代表計分）' },
};

// ---------- 房間 ----------
// light：哪個選項是對的（光）。不再用回音／叮分辨屋主（打字聲聽不出來），線索要靠台詞、畫面或聲音本身。
// opts[k]：label 手機按鈕、snd 聆聽時的聲音、az 方位、hl 牆上要微微變亮的圖層、show 聆聽時改成的畫面（禮拜堂）
const ROOMS = {
  hall: {
    name: '大廳', az: 0, sym: 1, tint: 'hall',
    amb: 'amb_hall', rep: 'rep_hall', ev: 'ev_hall', from: 'd_from_hall', help: 'w_help',
    intro: 'd_hall_intro', q: 'd_hall_q', ask: '要放哪一幅畫裡的人出來？',
    why: '女人的畫裡關著那天晚上沒逃出去的人的靈魂，男人那幅是屋主自己。線索：只有她那幅畫的玻璃裂開了。',
    light: 'A',              // 選女人＝找到屋主（畫面 A：女人的畫恢復平靜）
    frag: '',                // 線索待定（空的就不發）
    opts: {
      A: { label: '哭泣的女人', snd: 'w_sob', az: 325, hl: 'woman', res: 'res_hall_A', comment: 'd_hall_A' },
      B: { label: '微笑的男人', snd: 'm_laugh', az: 35, hl: 'man', res: 'res_hall_B', comment: 'd_hall_B' },
    },
    wall: {
      main: { bg: 'hall', els: ['woman', 'crack', 'man', 'boxC'] },
      A:    { bg: 'hall', els: ['womanRest', 'man', 'boxO'] },
      B:    { bg: 'hall', els: ['woman', 'crack', 'manGrin', 'boxO'], dimEl: 'woman' },
    },
  },
  cellar: {
    name: '地窖', az: 270, sym: 0, tint: 'cellar',
    trans: { clip: 'trans1', dur: 15 },   // 走過來時牆上播轉場影片：大廳 → 走廊、下樓 → 地窖
    amb: 'amb_cellar', rep: 'rep_cellar', ev: 'ev_cellar', from: 'd_from_cellar', help: 'p_help',
    intro: 'd_cellar_intro', q: 'd_cellar_q', ask: '要砸開哪一面牆？',
    why: '左邊敲的是 SOS：三短、三長、三短，跟地上的刮痕一樣。右邊亂敲的是屋主。',
    light: 'A',
    frag: '三短、三長、三短。',
    opts: {   // 左牆在畫面左邊（左前方），右牆在右前方：聲音和畫面同一側
      A: { label: '左邊的牆', snd: 'knock_sos', az: 300, hl: 'wallL', res: 'res_cellar_A', comment: 'd_cellar_A' },
      B: { label: '右邊的牆', snd: 'knock_rand', az: 60, hl: 'wallR', res: 'res_cellar_B', comment: 'd_cellar_B' },
    },
    wall: {
      main: { bg: 'cellar', els: ['wallL', 'wallR', 'scratch'] },
      A:    { bg: 'cellar', els: ['brokenL', 'bricksL', 'chain', 'wallR', 'scratch'] },
      B:    { bg: 'cellar', els: ['wallL', 'brokenR', 'bricksR', 'scratch'], dim: 0.4 },
    },
  },
  chapel: {
    name: '禮拜堂', az: 90, sym: 2, tint: 'chapel',
    trans: { clip: 'trans2', dur: 5.4 },  // 地窖 → 上樓 → 禮拜堂
    amb: 'amb_chapel', rep: 'rep_chapel', ev: 'ev_chapel', help: null,
    intro: 'd_chapel_intro', q: 'd_chapel_q', ask: '蠟燭要留著，還是吹掉？',
    why: '外面那東西是看光找人的。蠟燭吹掉，它就走過去了。',
    light: 'B',            // 正確答案不要每間都是 A
    frag: '它是看光找人的。',
    opts: {
      A: { label: '留著', snd: 'chapel_bright', az: 120, show: 'bright', candle: 'big', res: 'res_chapel_lit', comment: 'd_chapel_lit' },
      B: { label: '吹掉', snd: 'chapel_dark', az: 70, show: 'dark', candle: 'dim', res: 'res_chapel_out', comment: 'd_chapel_out' },
    },
    wall: {
      main:   { bg: 'chapel', els: ['candle', 'flameS'] },
      dark:   { bg: 'chapel', els: ['candle'], dim: 0.35 },
      bright: { bg: 'chapel', els: ['warmGlow', 'candle', 'flameB', 'doorShadow'] },
      A:      { bg: 'chapel', els: ['warmGlow', 'candle', 'flameB', 'beast'] },
      B:      { bg: 'chapel', els: ['candle'], moon: 0.6 },
    },
  },
};
const ROOM_KEYS = ['hall', 'cellar', 'chapel'];   // 固定順序：大廳 → 地窖 → 禮拜堂（不再選門）

// 手機碎片：每間房從這裡挑，加上房間自己的一句
const FRAGS = ['他走近的時候，蠟燭會抖。', '簽到表上那兩個名字，是他簽的。'];   // 回音、鈴聲的碎片拿掉了（不再用回音分辨屋主）

// ---------- 時間（秒） ----------
const TIME = {
  film: 46,           // 開場短片（字幕旁白＋電話）
  intro: 52,          // 屋主登場、講規則
  walk: 7,            // 走到下一個房間（轉場）
  room: 88,
  tower: 30, endGood: 20, endBad: 20, fin: 3,
};

// ---------- 畫面：Arena 圖層對照 ----------
// 圖層由下往上。每個圖層裡的 clips 互斥（同一時間最多亮一個）。
// 這張表要跟現場 Arena 的 composition 一模一樣：第幾層、第幾格。
// 牆面 16:9（1920×1080，場館投影實測）；美術組 16:9 版原檔。上方是黑色漸層，放字幕和提示。
// 每個 clip 的圖檔是 art/arena/<clip>.png（tools/prepare_art.py 從美術原檔產生）。
// 全場會出現的每一句字幕（台詞＋提示字）：Arena 7.16 的 Text Block 不能用 OSC／HTTP 改字，
// 所以每句先做成一張透明 PNG（npm run subs → art/arena/sub_NN.png），放在 sub 圖層第 2 格起，演出時切格子顯示。
// engine.js 的提示字改了要跟著改這裡（npm test 的字幕檢查會抓出沒有圖的字幕）
const FEEDBACK_CAPS = ['遠處的鐘，好好地響了一聲。', '鐘沒有響……只有一聲尖叫。'];
const SUB_TEXTS = (() => {
  const out = [], seen = new Set();
  const add = (who, text) => { const k = who + '|' + text; if (text && !seen.has(k)) { seen.add(k); out.push({ who, text }); } };
  for (const v of Object.values(LINES)) add(v.who, v.text);
  for (const R of Object.values(ROOMS)) add('caption', '→ ' + R.name);
  for (const R of Object.values(ROOMS)) for (const n of '一二三') add('caption', `第 ${n} 間・${R.name}`);
  FEEDBACK_CAPS.forEach(t => add('caption', t));
  return out.map((x, i) => ({ ...x, clip: 'sub_' + String(i + 1).padStart(2, '0') }));
})();
const subClip = (who, text) => (SUB_TEXTS.find(x => x.text === text && x.who === who) || SUB_TEXTS.find(x => x.text === text) || {}).clip;

const WALL_LAYERS = [
  { name: 'sky',     clips: ['night', 'dawnSky', 'fireSky'] },     // 鐘塔窗外，墊在背景下面（背景的窗戶已去背）
  { name: 'bg',      clips: ['gate', 'hall', 'cellar', 'chapel', 'tower', 'trans1', 'trans2', 'gateOpen', 'gateEnter'] },   // 後四個是影片（mp4）：轉場、開門推近、走進門
  { name: 'gateDoor', clips: ['gateDoor'] },
  { name: 'gateGlow', clips: ['gateGlow'] },
  { name: 'woman',   clips: ['woman', 'womanRest'] },
  { name: 'crack',   clips: ['crack'] },
  { name: 'man',     clips: ['man', 'manGrin'] },
  { name: 'box',     clips: ['boxC', 'boxO'] },
  { name: 'wallL',   clips: ['wallL', 'brokenL'] },
  { name: 'wallR',   clips: ['wallR', 'brokenR'] },
  { name: 'bricks',  clips: ['bricksL', 'bricksR'] },
  { name: 'scratch', clips: ['scratch'] },
  { name: 'chain',   clips: ['chain'] },
  { name: 'warm',    clips: ['warmGlow'] },
  { name: 'candle',  clips: ['candle'] },
  { name: 'flame',   clips: ['flameS', 'flameB'] },
  { name: 'door',    clips: ['doorShadow'] },
  { name: 'beast',   clips: ['beast'] },
  { name: 'bell',    clips: ['bell'] },
  { name: 'bcrack',  clips: ['bellCrack'] },
  { name: 'sym0',    clips: ['symG0', 'symR0', 'symD0'] },
  { name: 'sym1',    clips: ['symG1', 'symR1', 'symD1'] },
  { name: 'sym2',    clips: ['symG2', 'symR2', 'symD2'] },
  { name: 'qr',      clips: ['qr'] },
  { name: 'tone',    clips: ['dimBlack', 'redTint', 'moonLight', 'brightTint'] }, // 由我們做的純色疊層
  { name: 'sub',     clips: ['subtitle', ...SUB_TEXTS.map(x => x.clip)] },  // 字幕：第 1 格 Text Block（Arena 7.29 用 OSC 打字）；第 2 格起是每句字幕的圖（7.16 用，config arena.subMode）
  { name: 'fx',      clips: ['black', 'redFlash'] },                // 驚嚇閃一下：全黑／全紅（風格規範不放鬼臉）
];
const FLOOR_LAYERS = [
  { name: 'floor',  clips: ['floor'] },
  { name: 'tint',   clips: ['tint_hall', 'tint_cellar', 'tint_chapel', 'tint_tower', 'tint_dawn'] },   // 每個房間整張地板（美術組），蓋在莊園底圖上
  { name: 'shadow', clips: [0, 45, 90, 135, 180, 225, 270, 315].map(a => 'shadow_' + a) },   // 影子 8 個方向各一格（不靠旋轉圖層）
  { name: 'arrowF', clips: ['arrow_dim', 'arrow_on', 'arrow_gold', 'arrow_red'] },
  { name: 'arrowL', clips: ['arrowL_dim', 'arrowL_on', 'arrowL_gold', 'arrowL_red'] },
  { name: 'arrowR', clips: ['arrowR_dim', 'arrowR_on', 'arrowR_gold', 'arrowR_red'] },
  { name: 'fx',     clips: ['black', 'red'] },
];

// ---------- 匯出 ----------
// 字幕打字的節奏：音效（惡魔的打字聲）和字幕（牆、手機、模擬器）都用這一份，保證對得上。
// 每個角色都是「打字的聲音」：一個字一下打字聲，標點停頓；角色不同，速度和鍵盤音色不同（見 tools/make_sounds.py）。
// caption 是只有字、沒有聲音的說明字幕（例如鐘樓的房間名）。
const TYPE = { lead: 0.12, comma: 0.32, stop: 0.5, dots: 0.28, hold: 1.8,
  speed: { devil: 0.13, woman: 0.17, prisoner: 0.15, whisper: 0.19, voice: 0.16, caller: 0.17, caption: 0.09 } };
const PUNCT = '，。、？！「」（）…';
function typeTimes(text, who) {
  const chars = [...text], at = [];
  const step = TYPE.speed[who] || 0.15;
  let t = TYPE.lead;
  for (const c of chars) {
    at.push(+t.toFixed(3));
    t += c === '…' ? TYPE.dots : '，、'.includes(c) ? TYPE.comma : '。？！'.includes(c) ? TYPE.stop : step;
  }
  const keys = chars.map(c => !PUNCT.includes(c) && c !== ' ');
  return { at, keys, hold: TYPE.hold, dur: +(at[at.length - 1] + 0.3).toFixed(3) };
}

function soundList() {
  const out = [];
  for (const [id, l] of Object.entries(LINES)) if (l.who !== 'caption') out.push({ id, type: 'line', who: l.who, text: l.text, note: l.note || '', loop: 0, type_: typeTimes(l.text, l.who) });
  for (const [id, s] of Object.entries(SFX)) out.push({ id, type: 'sfx', kind: s.kind, text: s.desc, loop: s.loop || 0 });
  return out;
}

// 這些 clip 是影片：牆面 H.264 mp4；地板箭頭是 HAP Alpha mov（透明背景、循環播放；tools/make_motion.py 產生）
const VIDEO = { trans1: '.mp4', trans2: '.mp4', gateOpen: '.mp4', gateEnter: '.mp4', arrow_on: '.mov', arrowL_on: '.mov', arrowR_on: '.mov' };
const clipFile = c => c + (VIDEO[c] || '.png');
module.exports = { SUB_TEXTS, subClip, FEEDBACK_CAPS, VIDEO, clipFile, LINES, SFX, ROOMS, ROOM_KEYS, FRAGS, TIME, WALL_LAYERS, FLOOR_LAYERS, soundList, typeTimes };

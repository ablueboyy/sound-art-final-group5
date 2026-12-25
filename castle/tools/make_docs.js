// 從 show/content.js 和 config.json 產生給組員的文件（docs/）。改內容之後跑：npm run docs
'use strict';
const fs = require('fs');
const path = require('path');
const C = require('../show/content');
const root = path.join(__dirname, '..');
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'config.json'), 'utf8'));
fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
const out = (f, s) => fs.writeFileSync(path.join(root, 'docs', f), s);
const WHO = { devil: '屋主', caller: '電話裡的聲音', woman: '女人', prisoner: '地窖裡的人', voice: '樓梯的聲音', whisper: '耳語', caption: '字卡（打字聲）' };
const dir = az => az == null ? '依劇情' : ({ 0: '正前方', 90: '右方', 180: '正後方', 270: '左方' }[az] ?? `${az}°`);
const stamp = `> 由 \`npm run docs\` 從 show/content.js 產生，不要手改；要改內容請改 content.js。`;

// ---------- 音檔清單 ----------
{
  const used = new Map();   // 哪些地方用到（簡單掃 engine 和 content 的字串）
  const src = fs.readFileSync(path.join(root, 'server/engine.js'), 'utf8') + JSON.stringify(C.ROOMS);
  let s = `# 音檔清單\n\n${stamp}\n\n`;
  s += `- 全部放在 \`sound/\`，檔名就是 id：\`sound/<id>.wav\`。**錄好的正式檔用同一個檔名覆蓋佔位檔就好**，程式不用改。\n`;
  s += `- 格式：WAV、48 kHz、單聲道、**乾聲**（不加殘響、不做左右）。方位、殘響、屋主的回音都由 PD 即時處理。\n`;
  s += `- 鐘塔的鐘（bell_good、bell_bad）由 PD 即時合成；這兩個音檔只給模擬器和 QLab 備用。\n\n`;
  s += `## 台詞（${Object.keys(C.LINES).length} 句）\n\n| id | 誰 | 台詞 | 方位 | 怎麼說 |\n|---|---|---|---|---|\n`;
  for (const [id, l] of Object.entries(C.LINES)) s += `| \`${id}\` | ${WHO[l.who]} | ${l.text} | ${l.el ? '頭頂' : dir(l.az)}${l.near ? '，很近' : ''} | ${l.note || ''} |\n`;
  s += `\n## 音效（${Object.keys(C.SFX).length} 個）\n\n| id | 內容 | 循環 |\n|---|---|---|\n`;
  for (const [id, x] of Object.entries(C.SFX)) s += `| \`${id}\` | ${x.desc} | ${x.loop ? '是' : ''} |\n`;
  const unused = [...Object.keys(C.LINES), ...Object.keys(C.SFX)].filter(id => !src.includes(`'${id}'`) && !src.includes(`"${id}"`) && !['bell_good', 'bell_bad', 'clock_odd', 'ding'].includes(id));
  if (unused.length) s += `\n> 目前流程沒用到：${unused.map(x => '`' + x + '`').join('、')}\n`;
  out('音檔清單.md', s);
}

// ---------- OSC 指令表 ----------
{
  const T = cfg.targets;
  let s = `# 各台電腦之間傳什麼\n\n${stamp}\n\n`;
  s += `所有指令都從 interactive 發出，其他三台只接收、不回傳（interactive 不知道對方有沒有開，所以開場前要用操作台測一次）。IP 和埠號在 \`config.json\` 的 \`targets\`。\n\n`;
  s += `| 從 | 到 | 怎麼傳 | 傳什麼 |\n|---|---|---|---|\n`;
  s += `| interactive | sound（Pure Data） | OSC／UDP ${T.pd.port} | 播哪個音檔、從哪個方向、音量、背景音樂、鐘聲 |\n`;
  s += `| interactive | wall（Arena） | OSC／UDP ${T.wall.port} | 哪個圖層亮哪一格、透明度、字幕文字 |\n`;
  s += `| interactive | floor（Arena） | OSC／UDP ${T.floor.port} | 哪個圖層亮哪一格、透明度、影子旋轉角度 |\n`;
  s += `| interactive | 觀眾手機 | WebSocket（TCP ${cfg.http.port}） | 投票選項、燭火、字幕、鐘聲結果、結局 |\n`;
  s += `| 觀眾手機 | interactive | WebSocket | 投了哪一個 |\n`;
  s += `| 操作台／模擬器（瀏覽器） | interactive | WebSocket | 開始、跳過、緊急停止、指定結果……；模擬器收到和三台一樣的指令 |\n\n`;
  s += `音檔在 sound 和 interactive **兩邊都要有一樣的一份**：sound 用來播，interactive 用來算長度（同時最多兩個音效）和給模擬器播。正本放 interactive，改了就重新打包 \`sound.zip\`。\n\n`;
  s += `## sound 電腦：Pure Data（UDP ${T.pd.port}，pd/castle.pd）\n\n| 位址 | 參數 | 作用 |\n|---|---|---|\n`;
  s += `| \`/sound/play\` | s id, f az, f el, f gain, i loop, i tell | 播 \`sound/<id>.wav\`。az：0 前、90 右、180 後、270 左；el=1 頭頂。tell=1：0.4 秒後從反方向小聲再響一次＋一聲「叮」（屋主的破綻）；tell=2：只有回音、沒有叮 |\n`;
  s += `| \`/sound/stop\` | s id, f fadeMs | 淡出停掉這個 id |\n| \`/sound/amb\` | s id（或 none） | 換背景音樂（循環） |\n| \`/sound/bell\` | s good / bad | 鐘聲（PD 即時合成，從頭頂） |\n`;
  s += `| \`/sound/duck\` | f level, f ms | 全場音量（驚嚇前壓低用） |\n| \`/sound/rotate\` | f turns, f secs | 整個聲場繞觀眾轉（把戲） |\n| \`/sound/allstop\` | — | 全部停，音量恢復 |\n\n`;
  s += `## wall／floor 電腦：Resolume Arena\n\n位址模板（{L}＝圖層編號、{C}＝格子編號，都從 1 開始）。到現場用 Arena 的 Edit OSC 核對，不同就改 \`config.json\` 的 \`arena\`：\n\n| 動作 | 位址 | 參數 |\n|---|---|---|\n`;
  s += `| 亮某一格 | \`${cfg.arena.connect}\` | i 1，接著 i 0（按鈕要復位） |\n| 清空圖層 | \`${cfg.arena.clear}\` | i 1，接著 i 0 |\n| 透明度 | \`${cfg.arena.opacity}\` | f 0–1 |\n`;
  s += `| 旋轉（地板影子） | \`${cfg.arena.rotate}\` | f 0–1，0.5＝0°（0＝−180°、1＝+180°） |\n| 字幕文字（wall） | \`${cfg.arena.text}\` | s 目前要顯示的字（一個字一個字送） |\n`;
  s += `| 變亮（wall，選用） | ${cfg.arena.brightness ? '`' + cfg.arena.brightness + '`' : '（未設定）'} | f 0.5 平常、0.75 變亮 |\n\n`;
  s += `圖層和格子編號見 [Arena 圖層表](Arena圖層表.md)。\n\n`;
  s += `## 觀眾手機（WebSocket JSON）\n\n手機打開 \`http://<interactive IP>:${cfg.http.port}/\`（QR code）。手機不出聲音，所有聲音都從喇叭。\n\n| t | 內容 |\n|---|---|\n`;
  s += `| idle | 待機：只有蠟燭 |\n| vote | 投票選項（open=false 是先給看、還不能按）；重連時會帶 mine＝自己投過的 |\n| tally | 目前票數比例（不給數字） |\n| close | 投票結果 |\n`;
  s += `| candle | 燭火：normal／tremble（發抖＝屋主在說話的線索）／out／big／dim |\n| sub | 字幕和打字時間表 |\n| scare | 全紅閃一下 |\n| bells | 鐘聲結果 ●✕○ |\n| end | 結局，附每一間的解答 |\n\n`;
  s += `手機送回：\`{"hello":"phone","id":…}\`（連線）、\`{"vote":"A"}\`（投票）。\n\n`;
  s += `## QLab（目前不用）\n\n所有聲音都走 PD。要改走 QLab：把音檔 id 加進 \`config.json\` 的 \`soundVia.qlab\`，QLab 的 cue 編號＝音檔 id，會送 \`/cue/<id>/start\`、\`/cue/<id>/stop\`，緊急停止送 \`/panic\`。\n`;
  out('OSC指令表.md', s);
}

// ---------- Arena 圖層表 ----------
{
  const NAME = { night: '鐘塔窗外：夜空（鐘塔-原本背景）', dawnSky: '鐘塔窗外：黎明（好結局）', fireSky: '鐘塔窗外：失火（壞結局）', gate: '背景：莊園外觀', hall: '背景：大廳', cellar: '背景：地窖', chapel: '背景：禮拜堂', tower: '背景：鐘塔（洋紅窗戶已去背）', gateDoor: '半開的大門', gateGlow: '門縫的光', woman: '女人畫像（哭泣）', womanRest: '女人畫像（安息）', crack: '畫像玻璃裂痕', man: '男人畫像（微笑）', manGrin: '男人畫像（咧笑）', boxC: '八音盒（闔上）', boxO: '八音盒（打開）', wallL: '左牆：完整封磚', brokenL: '左牆：破牆', wallR: '右牆：完整封磚（左牆翻轉）', brokenR: '右牆：破牆（翻轉）', bricksL: '碎磚（左）', bricksR: '碎磚（右，翻轉）', scratch: '求救刮痕', chain: '斷鐵鏈', warmGlow: '祭壇暖光＋地面反光', candle: '主蠟燭與燭芯', flameS: '弱火苗', flameB: '旺火苗', doorShadow: '門下雙腳影', beast: '野獸投影', bell: '古鐘與鐘舌', bellCrack: '鐘面裂紋', symG0: '磚塊符號・對（金）', symR0: '磚塊符號・錯（紅）', symD0: '磚塊符號・未揭曉（暗）', symG1: '畫框符號・對', symR1: '畫框符號・錯', symD1: '畫框符號・未揭曉', symG2: '蠟燭符號・對', symR2: '蠟燭符號・錯', symD2: '蠟燭符號・未揭曉', qr: 'QR code＋提醒文字（我們做，放上方 1/3）', dimBlack: '純黑（調暗用，我們做）', redTint: '暗紅（我們做）', moonLight: '月光（我們做）', brightTint: '暖白（我們做）', black: '全黑', redFlash: '全紅（驚嚇閃一下）', subtitle: '字幕（Arena 的 Text Block，放上方 1/3 的黑色區，白字置中；文字由 interactive 用 OSC 送）', floor: '石板地（只亮中央一條路，兩側漸黑）', tint_hall: '暖色疊層（大廳）', tint_cellar: '青色疊層（地窖）', tint_chapel: '冷色疊層（禮拜堂）', shadow: '屋主的影子（畫在正前方，靠旋轉圖層繞圈）', arrow_dim: '箭頭・暗', arrow_on: '箭頭・亮', arrow_gold: '箭頭・金', arrow_red: '箭頭・紅', red: '全紅' };
  const table = (layers) => layers.map((l, i) => `| ${i + 1} | ${l.name} | ${l.clips.map((c, j) => `${j + 1}. ${NAME[c] || c}（\`${c}\`）`).join('<br>')} |`).join('\n');
  let s = `# Arena 圖層表\n\n${stamp}\n\n`;
  s += `在 Arena 裡照這張表建 composition：**圖層編號由下往上**，每個圖層的格子（clip）從第 1 格開始放。程式送 \`connect\` 點亮某一格、送 \`clear\` 清空圖層。\n\n`;
  s += `- 每個圖層裡的圖互斥（同一時間最多亮一格）。\n- 每一格的圖檔：牆面在 \`art/arena/<名稱>.png\`、地板在 \`art/floor/<名稱>.png\`（打包後是 zip 裡的 \`clips/\`），名稱就是表上括號裡的英文。（影片例外：牆面 trans1／trans2／gateOpen／gateEnter 是 .mp4，地板 arrow_on／arrowL_on／arrowR_on 是 HAP Alpha .mov，透明背景、循環播放）\n- 都是 2048×2048 透明背景 PNG，混合模式用 Alpha，不透明度 100%。\n- 步驟見 [部署清單](部署清單.md)。\n- tone 圖層的不透明度由程式控制（變暗、變紅的程度）。\n\n`;
  s += `## wall（牆面）\n\n| 圖層 | 名稱 | 格子 |\n|---|---|---|\n${table(C.WALL_LAYERS)}\n\n`;
  s += `## floor（地板）\n\n| 圖層 | 名稱 | 格子 |\n|---|---|---|\n${table(C.FLOOR_LAYERS)}\n\n`;
  s += `- 地板的影子：圖放在正前方邊緣，程式旋轉整個 shadow 圖層，讓影子繞著觀眾移動（0° 前、90° 右）。\n- 箭頭三個圖層各自轉好方向（前、左、右），四格是同一個箭頭的四種顏色。\n`;
  out('Arena圖層表.md', s);
}
console.log('docs/ 產生完成');

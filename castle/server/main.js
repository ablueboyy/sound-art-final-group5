// 啟動：node server/main.js（或 npm start）
//   http://<這台電腦>:8080/control  操作台
//   http://<這台電腦>:8080/sim      模擬器（牆面＋地板＋聲音，排練用）
//   http://<這台電腦>:8080/         觀眾手機（QR code 指到這裡）
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { WebSocketServer } = require('ws');
const QR = require('qrcode');
const Hub = require('./hub');
const Bus = require('./bus');
const Engine = require('./engine');
const net = require('./net');
const C = require('../show/content');

const ROOT = path.join(__dirname, '..');
const cfg = require('./config').load();   // config.json ＋（有的話）config.local.json
if (process.env.PORT) cfg.http.port = +process.env.PORT;
if (process.env.SPEED) cfg.show.speed = +process.env.SPEED;
// 也可以用參數（Windows 的 cmd 不支援 SPEED=4 這種寫法）：node server/main.js --speed 4 --port 8081
for (const [flag, key] of [['--speed', 'speed'], ['--port', 'port']]) {
  const i = process.argv.indexOf(flag);
  if (i > 0 && process.argv[i + 1]) { if (key === 'port') cfg.http.port = +process.argv[i + 1]; else cfg.show.speed = +process.argv[i + 1]; }
}

fs.mkdirSync(path.join(ROOT, 'logs'), { recursive: true });
const hub = new Hub(path.join(ROOT, 'logs', `show-${new Date().toISOString().slice(0, 10)}.log`));
process.on('uncaughtException', e => { console.error(e); hub.log('!! 程式錯誤（沒有中斷）：' + e.message, false); });
const bus = new Bus(cfg, hub);
const engine = new Engine(bus, hub, cfg);
hub.engine = engine;
// 開機顯示待機畫面（大門＋QR code）；如果有當掉前的進度，就先不動，等操作台按「接續」或「回到待機」
if (!engine.saved) engine.reset();

// 手機網址用哪個 IP：優先找跟 sound／wall／floor 同網段的那張網卡（場館電腦可能有好幾張），找不到才用第一張
const peer = Object.values(cfg.targets).find(t => t.enabled && t.host && !/^(127\.|localhost)/.test(t.host));
const ip = peer ? net.sameNet(peer.host) : net.bestIP();
// 自動偵測會優先選區域網路（192.168.x、10.x）；還是選錯時在 config.json 填 phoneURL
const phoneURL = process.env.PHONE_URL || cfg.phoneURL || `http://${ip}:${cfg.http.port}/`;

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.wav': 'audio/wav', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const ROUTES = { '/': 'web/phone.html', '/control': 'web/control.html', '/sim': 'web/sim.html', '/speakers': 'web/speakers.html', '/script': 'web/script.html' };

// ---- 喇叭對位（/speakers 頁）：讀寫 pd/speakers.txt，並把結果直接送給 sound 電腦的 Pd ----
const SPK_FILE = path.join(ROOT, 'pd', 'speakers.txt');
const EDITS_FILE = path.join(ROOT, 'show', '劇本修改.json');
function readSpeakers() {
  try {
    return fs.readFileSync(SPK_FILE, 'utf8').split(/\r?\n/).map(l => l.split('#')[0].trim().split(/\s+/).map(Number))
      .filter(a => a.length >= 2 && a.slice(0, 2).every(Number.isFinite) && a[0] >= 1).map(([ch, az, el]) => ({ ch, az, el: Number.isFinite(el) ? el : 0 }));
  } catch { return []; }
}
function saveSpeakers(list) {
  list = list.filter(s => Number.isInteger(s.ch) && s.ch >= 1 && s.ch <= 256 && Number.isFinite(s.az)).map(s => ({ ch: s.ch, az: ((Math.round(s.az) % 360) + 360) % 360, el: s.el ? 90 : 0 })).sort((a, b) => a.ch - b.ch);
  let head = '';
  try { head = fs.readFileSync(SPK_FILE, 'utf8').split(/\r?\n/).filter(l => l.startsWith('#') && !/^# (預設|平均一圈|現場對位)/.test(l)).join('\n') + '\n'; } catch {}
  fs.writeFileSync(SPK_FILE, head + `# 現場對位：${new Date().toLocaleString('zh-TW', { hour12: false })} 用 /speakers 頁存的\n` + list.map(s => `${s.ch} ${s.az} ${s.el}`).join('\n') + '\n');
  bus._osc('pd', '/sound/spkclear', []);
  for (const s of list) bus._osc('pd', '/sound/spkadd', [['f', s.ch], ['f', s.az], ['f', s.el]], true);
  bus._osc('pd', '/sound/spksave', []);
  hub.log(`喇叭設定存好了：${list.length} 顆（interactive 的 pd/speakers.txt 也更新了）`, true);
  return list;
}
// Arena：每 3 秒問一次它的網頁伺服器（http://IP:8080/api/v1/product）。走 OSC 時這也能確認電腦和 Arena 有開
const arenaH = {};
async function pingArena() {
  for (const k of ['wall', 'floor']) {
    const t = cfg.targets[k];
    arenaH[k] = !t.enabled ? { enabled: false } : { enabled: true, via: t.via === 'http' ? 'http' : 'osc', host: t.host, ...(await bus.arenaHttp.ping(t)) };
  }
}
pingArena(); setInterval(pingArena, 3000);
const healthMsg = () => ({ k: 'health', pd: health.status(), arena: arenaH });
const ArenaSetup = require('./arena-setup');
let arenaBusy = false;
const health = new net.PdHealth(cfg, bus, () => hub.toControls(healthMsg()));
health.onLevels = v => hub.toControls({ k: 'lev', v: v.map(x => Math.round(x)) });

const server = http.createServer(async (req, res) => {
  let url; try { url = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end('bad url'); }
  if (url === '/api/content') {
    res.writeHead(200, { 'content-type': TYPES['.json'] });
    return res.end(JSON.stringify({ LINES: C.LINES, SFX: C.SFX, ROOMS: C.ROOMS, ROOM_KEYS: C.ROOM_KEYS, FRAGS: C.FRAGS, TIME: C.TIME, DUR: Object.fromEntries(Object.entries(C.LINES).map(([k, l]) => [k, C.typeTimes(l.text, l.who).dur])), WALL_LAYERS: C.WALL_LAYERS, FLOOR_LAYERS: C.FLOOR_LAYERS, phoneURL, addresses: net.addresses().map(a => `${a.address}（${a.name}）`), speakers: readSpeakers(), cfg: { targets: cfg.targets, soundVia: cfg.soundVia } }));
  }
  // 劇本聽讀頁（/script）的修改：先存在 show/劇本修改.json，之後再由人（或 Claude）改進 content.js
  if (url === '/api/edits') {
    const key = new URL(req.url, 'http://x').searchParams.get('key');
    if (req.method === 'POST' && cfg.controlKey && key !== cfg.controlKey) { res.writeHead(403); return res.end('密碼不對：網址加 ?key=密碼'); }
    let edits = {}; try { edits = JSON.parse(fs.readFileSync(EDITS_FILE, 'utf8')); } catch {}
    if (req.method === 'POST') {
      let body = ''; for await (const c of req) { body += c; if (body.length > 1e5) break; }
      let e; try { e = JSON.parse(body); } catch { res.writeHead(400); return res.end('bad json'); }
      if (typeof e.path !== 'string' || typeof e.value !== 'string') { res.writeHead(400); return res.end('bad edit'); }
      if (e.value === e.orig) delete edits[e.path];
      else edits[e.path] = { orig: e.orig ?? '', value: e.value, at: new Date().toLocaleString('zh-TW', { hour12: false }) };
      fs.writeFileSync(EDITS_FILE, JSON.stringify(edits, null, 2) + '\n');
      hub.log(`劇本修改：${e.path}（目前共 ${Object.keys(edits).length} 處）`, false);
    }
    res.writeHead(200, { 'content-type': TYPES['.json'] });
    return res.end(JSON.stringify(edits));
  }
  if (url === '/qr.png') {                // 牆面用的 QR 圖（用這台現在的 IP）：wall 電腦用瀏覽器打開這個網址存下來，蓋掉 clips\qr.png
    res.writeHead(200, { 'content-type': 'image/png', 'content-disposition': 'attachment; filename="qr.png"', 'cache-control': 'no-store' });
    return res.end(await QR.toBuffer(phoneURL, { width: 600, margin: 2 }));
  }
  if (url === '/api/qr.svg') {
    res.writeHead(200, { 'content-type': TYPES['.svg'] });
    return res.end(await QR.toString(phoneURL, { type: 'svg', margin: 1 }));
  }
  // 模擬器播牆面影片：/clips/<名稱>.mp4 → art/arena/（只給 mp4）
  const vm = /^\/clips\/([\w-]+\.mp4)$/.exec(url), vf = vm && path.join(ROOT, 'art', 'arena', vm[1]);
  if (vf && fs.existsSync(vf)) {
    const size = fs.statSync(vf).size, r = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    if (r) { const a = +r[1] || 0, z = r[2] ? +r[2] : size - 1; res.writeHead(206, { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${z}/${size}`, 'content-length': z - a + 1 }); return fs.createReadStream(vf, { start: a, end: z }).pipe(res); }
    res.writeHead(200, { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-length': size }); return fs.createReadStream(vf).pipe(res);
  }
  let rel = ROUTES[url] || url.replace(/^\/+/, '');
  if (!/^(web|sound)\//.test(rel)) rel = 'web/' + rel;
  const file = path.normalize(path.join(ROOT, rel));
  if (!(file.startsWith(path.join(ROOT, 'web') + path.sep) || file.startsWith(path.join(ROOT, 'sound') + path.sep)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});

const wss = new WebSocketServer({ server, path: '/ws' });
let nextId = 1;
// 老師網站（zaistudio.tw/labs/game）的轉接：大螢幕頁在 interactive 這台的瀏覽器裡開，
// 用 ws://localhost 連進來（hello:'bridge'）。網站上的每位玩家在這裡變成一支「虛擬手機」，
// 送給它的訊息包成 {to:玩家id, msg} 交給大螢幕頁，再由網站轉給那支手機。
const { EventEmitter } = require('events');
function bridgeMsg(br, m) {
  const pid = typeof m.pid === 'string' && m.pid.length <= 60 ? 'z:' + m.pid : null;
  if (!pid) return;
  if (m.join && !br.ph.has(pid)) {
    const fake = Object.assign(new EventEmitter(), { readyState: 1, send: s => { if (br.ws.readyState === 1) br.ws.send(JSON.stringify({ to: m.pid, msg: JSON.parse(s) })); } });
    br.ph.set(pid, fake); const c = hub.add(fake, 'phone', pid); hub.resendPhone(c, engine.myBallot(pid));
  } else if (m.leave && br.ph.has(pid)) { const f = br.ph.get(pid); br.ph.delete(pid); f.readyState = 3; f.emit('close'); }
  else if (m.vote && br.ph.has(pid)) engine.ballot(pid, m.vote);
}
wss.on('connection', ws => {
  let me = null;
  ws.on('close', () => { if (me && me.role === 'bridge') { me.ph.forEach(f => { f.readyState = 3; f.emit('close'); }); me.ph.clear(); hub.log('老師網站的大螢幕頁斷線了'); } });
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.hello) {
      // 操作台密碼（config.controlKey）：有填才檢查，網址用 /control?key=密碼
      if (m.hello === 'control' && cfg.controlKey && m.key !== cfg.controlKey) { ws.send(JSON.stringify({ k: 'log', t: Date.now(), line: '!! 密碼不對：請用 /control?key=密碼 打開', sent: false })); return ws.close(); }
      if (m.hello === 'bridge') { me = { role: 'bridge', ws, ph: new Map() }; hub.log('老師網站的大螢幕頁接上了（觀眾手機走老師的網站）'); return; }
      if (!['phone', 'control', 'sim'].includes(m.hello)) return;
      if (m.hello === 'phone' && (typeof m.id !== 'string' || m.id.length > 40)) m.id = undefined;
      me = hub.add(ws, m.hello, m.id || 'c' + nextId++);
      if (m.hello === 'control') { hub._send(me, { k: 'mix', v: bus.mix, cats: bus.mixCats() }); hub._send(me, { k: 'status', s: engine.status() }); hub._send(me, healthMsg()); hub.logBuf.forEach(e => hub._send(me, e)); hub._count(); }
      if (m.hello === 'phone') hub.resendPhone(me, engine.myBallot(me.id));
      if (m.hello === 'sim') { hub._send(me, { k: 'speed', x: engine.speed || 1 }); hub._send(me, { k: 'wall', state: bus.wall }); hub._send(me, { k: 'floor', state: bus.floor }); }
      return;
    }
    if (!me) return;
    if (me.role === 'phone' && m.vote) engine.ballot(me.id, m.vote);
    if (me.role === 'bridge') return bridgeMsg(me, m);
    if (me.role === 'control') {
      if (m.cmd === 'start') engine.start(!!m.force);
      else if (m.cmd === 'resume') engine.resume();
      else if (m.cmd === 'skip') engine.skip();
      else if (m.cmd === 'reset') engine.reset();
      else if (m.cmd === 'panic') engine.panic();
      else if (m.cmd === 'blackout') engine.blackout();
      else if (m.cmd === 'force') engine.force(m.k);
      else if (m.cmd === 'speed') engine.setSpeed(+m.x || 1);
      else if (m.cmd === 'mix' && m.mix) { const v = bus.setMix(m.mix); hub.toControls({ k: 'mix', v, cats: bus.mixCats() }); hub.log('混音：' + bus.mixCats().map(([k, n]) => `${n} ${v[k] > 0 ? '+' : ''}${v[k]}`).join('、') + ' dB', true); }
      else if (m.cmd === 'target') { if (cfg.targets[m.name]) { cfg.targets[m.name].enabled = !!m.on; hub.log(`${m.name} ${m.on ? '開始' : '停止'}送出 OSC`, true); if (m.on) bus.resync(m.name); } }
      else if (m.cmd === 'resync') bus.resync();
      else if (m.cmd === 'arenafix' && cfg.targets[m.which]) {   // 修正透明度：不重建圖層
        if (arenaBusy) hub.log('!! Arena 正在建圖層，等它做完', false);
        else { arenaBusy = true; ArenaSetup.fixLayers(cfg.targets[m.which], m.which, { log: l => hub.log(l, true) }).catch(e => hub.log('!! ' + e.message, false)).finally(() => { arenaBusy = false; bus.resync(m.which); }); }
      }
      else if (m.cmd === 'spktest') bus._osc('pd', '/sound/spktest', [['i', +m.ch || 0]]);
      else if (m.cmd === 'arenasetup' && ['wall', 'floor'].includes(m.which) && typeof m.dir === 'string' && m.dir.trim()) {
        if (arenaBusy) hub.log('Arena 一鍵建圖層：上一次還沒跑完', false);
        else { arenaBusy = true; ArenaSetup.setup(cfg.targets[m.which], m.which, m.dir, { dry: !!m.dry, log: l => String(l).split('\n').forEach(x => hub.log(x, !m.dry)) }).catch(e => hub.log('!! ' + e.message, false)).finally(() => { arenaBusy = false; if (!m.dry) { bus.resync(m.which); hub.log(`已對 ${m.which} 重送狀態（字幕的預設文字會被清掉）`, true); } }); }
      }
      else if (m.cmd === 'spkwalk') bus._osc('pd', '/sound/spkwalk', [['i', m.on ? 1 : 0]]);
      else if (m.cmd === 'spksave' && Array.isArray(m.list)) hub._send(me, { k: 'spksaved', list: saveSpeakers(m.list) });
      else if (m.cmd === 'test') {                       // 測試面板：單獨播一個聲音
        if (m.bell) bus.bell(m.bell); else bus.play(m.id, { az: +m.az || 0, el: +m.el || 0, tell: m.tell ? 1 : 0 });
      }
    }
  });
});
setInterval(() => { if (engine.seg) hub.toControls({ k: 'status', s: engine.status() }); }, 500);
setInterval(() => hub.toControls(healthMsg()), 2000);

server.listen(cfg.http.port, () => {
  console.log(`午夜鬼堡 interactive 已啟動
  操作台  http://localhost:${cfg.http.port}/control
  模擬器  http://localhost:${cfg.http.port}/sim
  手機    ${phoneURL}
  喇叭對位 http://localhost:${cfg.http.port}/speakers（手機也可以開：${phoneURL}speakers）
  OSC：${Object.entries(cfg.targets).map(([k, t]) => `${k}=${t.enabled ? t.host + ':' + t.port : '關'}`).join('  ')}　Pd 回應收在 UDP ${health.port}${cfg._local ? '　（有 config.local.json：本機測試設定）' : ''}
  這台的位址：${net.addresses().map(a => a.address + '（' + a.name + '）').join('、') || '沒有網路'}`);
});

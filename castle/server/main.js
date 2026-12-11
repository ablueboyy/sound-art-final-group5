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
const C = require('../show/content');

const ROOT = path.join(__dirname, '..');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
if (process.env.PORT) cfg.http.port = +process.env.PORT;
if (process.env.SPEED) cfg.show.speed = +process.env.SPEED;

fs.mkdirSync(path.join(ROOT, 'logs'), { recursive: true });
const hub = new Hub(path.join(ROOT, 'logs', `show-${new Date().toISOString().slice(0, 10)}.log`));
process.on('uncaughtException', e => { console.error(e); hub.log('!! 程式錯誤（沒有中斷）：' + e.message, false); });
const bus = new Bus(cfg, hub);
const engine = new Engine(bus, hub, cfg);
hub.engine = engine;
// 開機顯示待機畫面（大門＋QR code）；如果有當掉前的進度，就先不動，等操作台按「接續」或「回到待機」
if (!engine.saved) engine.reset();

const ip = Object.values(os.networkInterfaces()).flat().find(a => a && a.family === 'IPv4' && !a.internal)?.address || '127.0.0.1';
// 有好幾張網卡（例如自備路由器）時，自動偵測可能選錯：在 config.json 填 phoneURL
const phoneURL = process.env.PHONE_URL || cfg.phoneURL || `http://${ip}:${cfg.http.port}/`;

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.wav': 'audio/wav', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const ROUTES = { '/': 'web/phone.html', '/control': 'web/control.html', '/sim': 'web/sim.html' };

const server = http.createServer(async (req, res) => {
  let url; try { url = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end('bad url'); }
  if (url === '/api/content') {
    res.writeHead(200, { 'content-type': TYPES['.json'] });
    return res.end(JSON.stringify({ LINES: C.LINES, SFX: C.SFX, ROOMS: C.ROOMS, ROOM_KEYS: C.ROOM_KEYS, WALL_LAYERS: C.WALL_LAYERS, phoneURL, cfg: { targets: cfg.targets, soundVia: cfg.soundVia } }));
  }
  if (url === '/api/qr.svg') {
    res.writeHead(200, { 'content-type': TYPES['.svg'] });
    return res.end(await QR.toString(phoneURL, { type: 'svg', margin: 1 }));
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
wss.on('connection', ws => {
  let me = null;
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.hello) {
      // 操作台密碼（config.controlKey）：有填才檢查，網址用 /control?key=密碼
      if (m.hello === 'control' && cfg.controlKey && m.key !== cfg.controlKey) { ws.send(JSON.stringify({ k: 'log', t: Date.now(), line: '!! 密碼不對：請用 /control?key=密碼 打開', sent: false })); return ws.close(); }
      if (!['phone', 'control', 'sim'].includes(m.hello)) return;
      if (m.hello === 'phone' && (typeof m.id !== 'string' || m.id.length > 40)) m.id = undefined;
      me = hub.add(ws, m.hello, m.id || 'c' + nextId++);
      if (m.hello === 'control') { hub._send(me, { k: 'status', s: engine.status() }); hub.logBuf.forEach(e => hub._send(me, e)); hub._count(); }
      if (m.hello === 'phone') hub.resendPhone(me, engine.myBallot(me.id));
      if (m.hello === 'sim') { hub._send(me, { k: 'wall', state: bus.wall }); hub._send(me, { k: 'floor', state: bus.floor }); }
      return;
    }
    if (!me) return;
    if (me.role === 'phone' && m.vote) engine.ballot(me.id, m.vote);
    if (me.role === 'control') {
      if (m.cmd === 'start') engine.start(!!m.force);
      else if (m.cmd === 'resume') engine.resume();
      else if (m.cmd === 'skip') engine.skip();
      else if (m.cmd === 'reset') engine.reset();
      else if (m.cmd === 'panic') engine.panic();
      else if (m.cmd === 'force') engine.force(m.k);
      else if (m.cmd === 'speed') engine.setSpeed(+m.x || 1);
      else if (m.cmd === 'target') { if (cfg.targets[m.name]) { cfg.targets[m.name].enabled = !!m.on; hub.log(`${m.name} ${m.on ? '開始' : '停止'}送出 OSC`, true); if (m.on) bus.resync(m.name); } }
      else if (m.cmd === 'resync') bus.resync();
      else if (m.cmd === 'test') {                       // 測試面板：單獨播一個聲音
        if (m.bell) bus.bell(m.bell); else bus.play(m.id, { az: +m.az || 0, el: +m.el || 0, tell: m.tell ? 1 : 0 });
      }
    }
  });
});
setInterval(() => { if (engine.seg) hub.toControls({ k: 'status', s: engine.status() }); }, 500);

server.listen(cfg.http.port, () => {
  console.log(`午夜鬼堡 interactive 已啟動
  操作台  http://localhost:${cfg.http.port}/control
  模擬器  http://localhost:${cfg.http.port}/sim
  手機    ${phoneURL}
  OSC：${Object.entries(cfg.targets).map(([k, t]) => `${k}=${t.enabled ? t.host + ':' + t.port : '關'}`).join('  ')}`);
});

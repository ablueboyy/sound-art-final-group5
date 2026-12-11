// 自動跑完整場（加速），檢查有沒有錯誤、未知聲音、缺圖層，以及兩種結局都到得了。
// 用法：node tools/test_run.js [策略] [速度]
//   策略：right（每題都選對）| wrong（都選錯）| mixed（隨機）| none（沒人投票）| skip（一直按跳過）
'use strict';
const { spawn } = require('child_process');
const path = require('path');
const WebSocket = require('ws');
const C = require('../show/content');

const strategy = process.argv[2] || 'mixed';
const speed = +(process.argv[3] || 40);
const port = 18000 + Math.floor(Math.random() * 1000);
const root = path.join(__dirname, '..');

const srv = spawn(process.execPath, ['server/main.js'], { cwd: root, env: { ...process.env, PORT: port, SPEED: speed } });
let srvErr = '';
srv.stderr.on('data', d => srvErr += d);

const logs = [], problems = [];
let status = null, phonesGot = {}, done = false;

function finish(code) {
  if (done) return; done = true;
  srv.kill();
  const segs = logs.filter(l => l.startsWith('──'));
  console.log(`策略 ${strategy}｜${segs.length} 段：\n  ` + segs.join('\n  '));
  const errs = logs.filter(l => l.startsWith('!!'));
  console.log('結果：', logs.filter(l => /選了|結局|投票結果/.test(l)).join('｜'));
  console.log('手機收到的訊息種類：', JSON.stringify(phonesGot));
  if (srvErr) problems.push('server stderr: ' + srvErr.trim());
  problems.push(...errs);
  console.log(problems.length ? '問題：\n  ' + problems.join('\n  ') : '沒有發現問題');
  process.exit(code || (problems.length ? 1 : 0));
}
setTimeout(() => { problems.push('逾時：演出沒有跑完'); finish(2); }, 600000 / speed + 15000);

setTimeout(() => {
  const ctl = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  ctl.on('open', () => {
    ctl.send(JSON.stringify({ hello: 'control' }));
    setTimeout(() => ctl.send(JSON.stringify({ cmd: 'start' })), 300);
    if (strategy === 'skip') { const iv = setInterval(() => { if (done) clearInterval(iv); else ctl.send(JSON.stringify({ cmd: 'skip' })); }, 700); }
  });
  ctl.on('message', raw => {
    const m = JSON.parse(raw);
    if (m.k === 'log') logs.push(m.line);
    if (m.k === 'status') {
      status = m.s;
      if (m.s.phase === 'done') setTimeout(() => finish(0), 300);
    }
  });
  // 6 支手機
  for (let i = 0; i < 6; i++) {
    const ph = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    ph.on('open', () => ph.send(JSON.stringify({ hello: 'phone', id: 'test' + i })));
    ph.on('message', raw => {
      const m = JSON.parse(raw);
      phonesGot[m.t] = (phonesGot[m.t] || 0) + 1;
      if (m.t === 'vote' && m.open && strategy !== 'none') {
        let k;
        if (m.kind === 'door') k = m.opts[i % m.opts.length].k;            // 選門故意分票，測平手
        else {
          const room = Object.values(C.ROOMS).find(r => r.ask === m.title);
          const right = room.light, wrong = right === 'A' ? 'B' : 'A';
          k = strategy === 'right' ? right : strategy === 'wrong' ? wrong : (Math.random() < 0.5 ? 'A' : 'B');
        }
        setTimeout(() => ph.send(JSON.stringify({ vote: k })), 50 + i * 30);
      }
    });
  }
}, 700);

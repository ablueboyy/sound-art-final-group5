// 最小的 OSC 編碼＋UDP 傳送。參數用 [型別, 值]：'f' 浮點、'i' 整數、's' 字串。
'use strict';
const dgram = require('dgram');
const sock = dgram.createSocket('udp4');
sock.on('error', e => console.error('[osc]', e.message));

function pad(buf) { const n = 4 - (buf.length % 4); return Buffer.concat([buf, Buffer.alloc(n === 0 ? 4 : n)]); }
function str(s) { return pad(Buffer.from(String(s) + '\0', 'utf8').subarray(0, Buffer.byteLength(String(s)) + 1)); }
function oscStr(s) { const b = Buffer.from(String(s), 'utf8'); const n = 4 - (b.length % 4); return Buffer.concat([b, Buffer.alloc(n)]); }

function encode(address, args = []) {
  const parts = [oscStr(address), oscStr(',' + args.map(a => a[0]).join(''))];
  for (const [t, v] of args) {
    if (t === 'f') { const b = Buffer.alloc(4); b.writeFloatBE(Number(v)); parts.push(b); }
    else if (t === 'i') { const b = Buffer.alloc(4); b.writeInt32BE(Math.round(Number(v))); parts.push(b); }
    else if (t === 's') parts.push(oscStr(v));
    else throw new Error('bad OSC type ' + t);
  }
  return Buffer.concat(parts);
}

function send(host, port, address, args) {
  const msg = encode(address, args);
  sock.send(msg, port, host);
}

module.exports = { encode, send, _unused: { pad, str } };

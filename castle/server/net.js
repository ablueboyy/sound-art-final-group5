// 網路小工具：選對的 IP（手機 QR code 用），以及確認 sound 電腦的 Pd 有沒有在聽。
'use strict';
const os = require('os');
const dgram = require('dgram');

// 這台電腦所有的 IPv4 位址，區域網路的排前面（VPN、虛擬網卡常常佔掉第一個，QR code 就會指錯）
function addresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue;
      if (a.internal || a.address.startsWith('169.254.')) continue;
      const [x, y] = a.address.split('.').map(Number);
      const lan = x === 192 && y === 168 ? 0 : x === 10 ? 1 : x === 172 && y >= 16 && y <= 31 ? 2 : 9;
      const virtual = /vpn|virtual|vmware|vbox|hyper-v|wsl|docker|radmin|zerotier|tailscale|hamachi|loopback/i.test(name) ? 5 : 0;
      out.push({ name, address: a.address, netmask: a.netmask, rank: lan + virtual });
    }
  }
  return out.sort((a, b) => a.rank - b.rank);
}

const toInt = ip => ip.split('.').reduce((n, x) => (n << 8) + Number(x), 0) >>> 0;
// 和 host 在同一個子網路的本機位址（Pd 回話要用的），沒有就用排第一的
function sameNet(host) {
  if (!host || host === '127.0.0.1' || host === 'localhost') return '127.0.0.1';
  const list = addresses();
  const hit = list.find(a => (toInt(a.address) & toInt(a.netmask)) === (toInt(host) & toInt(a.netmask)));
  return (hit || list[0] || { address: '127.0.0.1' }).address;
}

function bestIP() { return (addresses()[0] || { address: '127.0.0.1' }).address; }

// 讀 OSC 訊息裡的浮點數（位址、型別字串之後，只收 f 和 i）
function oscFloats(b) {
  try {
    let i = b.indexOf(0); i = (i + 4) & ~3;
    const end = b.indexOf(0, i); const tags = b.toString('latin1', i + 1, end); i = (end + 4) & ~3;
    const out = [];
    for (const t of tags) { if (t === 'f') out.push(b.readFloatBE(i)); else if (t === 'i') out.push(b.readInt32BE(i)); else return null; i += 4; }
    return out;
  } catch { return null; }
}

// Pd 健康檢查：每 2 秒送 /sound/ping <我的 IP> <port>，Pd 回 /castle/pong。收到就記時間。
class PdHealth {
  constructor(cfg, bus, onChange) {
    this.cfg = cfg; this.bus = bus; this.onChange = onChange; this.last = 0; this.port = cfg.replyPort || 9001;
    this.sock = dgram.createSocket('udp4');
    this.onLevels = null;   // Pd 每 0.3 秒回報 64 個聲道的輸出音量（dB，0＝沒聲音、100＝滿格）
    this.sock.on('message', b => {
      const head = b.toString('latin1', 0, 16);
      if (head.startsWith('/castle/lev')) { const v = oscFloats(b); if (v && this.onLevels) this.onLevels(v); }
      if (head.startsWith('/castle/pong') || head.startsWith('/castle/lev')) { const was = this.ok(); this.last = Date.now(); if (!was) this.onChange(); }
    });
    this.sock.on('error', e => { console.error(`[pd 回應] 收不到 UDP ${this.port}：${e.message}`); });
    this.sock.bind(this.port);
    setInterval(() => this.tick(), 2000);
  }
  ok() { return Date.now() - this.last < 5000; }
  tick() {
    const t = this.cfg.targets.pd;
    const was = this._wasOk; this._wasOk = this.ok();
    if (was !== this._wasOk) this.onChange();
    if (!t || !t.enabled) return;
    this.bus._osc('pd', '/sound/ping', [['s', sameNet(t.host)], ['i', this.port]], true);
  }
  status() {
    const t = this.cfg.targets.pd;
    return { enabled: !!(t && t.enabled), ok: this.ok(), ago: this.last ? Math.round((Date.now() - this.last) / 1000) : null };
  }
}

module.exports = { addresses, bestIP, sameNet, PdHealth };

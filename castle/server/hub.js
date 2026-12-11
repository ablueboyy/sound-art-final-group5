// WebSocket 連線管理：手機（phone）、操作台（control）、模擬器（sim）。
'use strict';
class Hub {
  constructor(logFile) { this.clients = new Set(); this.logBuf = []; this.engine = null; this.phoneState = { t: 'idle' }; this.candle = null; this.logFile = logFile; }
  add(ws, role, id) {
    const c = { ws, role, id }; this.clients.add(c);
    ws.on('close', () => { this.clients.delete(c); this._count(); });
    this._count();
    return c;
  }
  _send(c, msg) { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(msg)); }
  _role(r) { return [...this.clients].filter(c => c.role === r); }
  _count() { this.toControls({ k: 'phones', n: this._role('phone').length }); }
  toSims(msg) { this._role('sim').forEach(c => this._send(c, msg)); }
  toControls(msg) { this._role('control').forEach(c => this._send(c, msg)); }
  toPhones(msg, noSim) {
    const ph = this._role('phone');
    if (msg.t === 'frag') {                      // 每支手機拿一句，約三分之二的手機有
      ph.forEach((c, i) => { if (Math.random() < 0.67 || ph.length < 4) this._send(c, { t: 'frag', text: msg.lines[i % msg.lines.length] }); });
    } else ph.forEach(c => this._send(c, msg));
    // 記住「狀態型」訊息：手機斷線重連時補送，才不會看到空畫面
    if (['idle', 'vote', 'bells', 'end'].includes(msg.t)) { this.phoneState = msg; this.candle = null; }
    else if (msg.t === 'close') this.phoneState = { ...this.phoneState, open: false, chosen: msg.chosen };
    else if (msg.t === 'candle') this.candle = msg.fx === 'normal' ? null : msg;
    if (!noSim) this.toSims({ k: 'phone', msg });
  }
  resendPhone(c, myVote) {
    const s = this.phoneState;
    this._send(c, s.t === 'vote' ? { ...s, mine: myVote || null, left: s.endsAt ? Math.max(0, (s.endsAt - Date.now()) / 1000) : null } : s);
    if (this.candle) this._send(c, this.candle);
  }
  log(line, sent) {
    const e = { k: 'log', t: Date.now(), line, sent: !!sent };
    if (this.logFile) { try { require('fs').appendFileSync(this.logFile, new Date(e.t).toISOString().slice(11, 23) + (sent ? '  ' : ' ~') + line + '\n'); } catch {} }
    this.logBuf.push(e); if (this.logBuf.length > 300) this.logBuf.shift();
    this.toControls(e);
  }
}
module.exports = Hub;

// ===== 午夜鬼堡：老師網站（zaistudio.tw/labs/game）大螢幕端 =====
// 這一頁要在 interactive 那台電腦的 Chrome 裡開（Host 控制台按開始後的大螢幕頁），
// 它連到同一台電腦上跑的演出伺服器（ws://localhost:8080），把觀眾的投票轉過去、把演出的訊息轉給手機。
// 投影用的牆面畫面還是 Arena 在放，這一頁只是轉接站，不用投出去。
const SERVER = 'ws://localhost:8080/ws';   // 演出伺服器不在這台時改成 ws://192.168.2.x:8080/ws
const ctx = GameAPI.ctx, W = GameAPI.width, H = GameAPI.height;
let ws = null, up = false, joined = new Set(), sent = 0, votes = 0, lastErr = '';

function connect() {
  try { ws = new WebSocket(SERVER); } catch (e) { lastErr = String(e.message || e); setTimeout(connect, 2000); return; }
  ws.onopen = () => { up = true; lastErr = ''; ws.send(JSON.stringify({ hello: 'bridge' })); joined.forEach(pid => ws.send(JSON.stringify({ pid, join: 1 }))); };
  ws.onmessage = e => queue(JSON.parse(e.data));
  ws.onclose = () => { up = false; setTimeout(connect, 2000); };
  ws.onerror = () => { lastErr = '連不到演出伺服器（npm start 開了嗎？Chrome 有沒有擋「存取區域網路」？）'; };
}
// 演出伺服器對每支手機各送一份；同一瞬間內容一樣的合併成一次廣播，手機多時才不會塞車
let pend = new Map(), flushT = null;
function queue(m) {
  if (!m || !m.to) return;
  const key = JSON.stringify(m.msg); if (!pend.has(key)) pend.set(key, { msg: m.msg, to: [] }); pend.get(key).to.push(m.to);
  if (!flushT) flushT = setTimeout(flush, 0);
}
function flush() {
  flushT = null;
  for (const { msg, to } of pend.values()) { GameAPI.broadcast({ castle: 1, to: to.length >= joined.size ? '*' : to, msg }); sent++; }
  pend.clear();
}
function join(pid) {
  if (joined.has(pid)) return; joined.add(pid);
  if (up) ws.send(JSON.stringify({ pid, join: 1 }));
}
GameAPI.onPlayerState((pid, st) => {
  pid = String(pid); join(pid);
  if (st && st.vote && up) { ws.send(JSON.stringify({ pid, vote: String(st.vote) })); votes++; }
});
// 也從玩家名單補登（手機還沒送過任何東西時）
function scanPlayers() {
  const P = GameAPI.players; if (!P) return;
  const ids = P instanceof Map ? [...P.keys()] : Array.isArray(P) ? P.map(p => p.id ?? p.playerId) : Object.keys(P);
  ids.filter(x => x != null).forEach(x => join(String(x)));
}
connect();
GameAPI.update(() => {
  if (Math.random() < 0.03) scanPlayers();
  ctx.fillStyle = '#08080c'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.fillStyle = '#ebe3cb'; ctx.font = `900 ${H * 0.08}px serif`; ctx.fillText('午夜鬼堡', W / 2, H * 0.3);
  ctx.font = `${H * 0.035}px sans-serif`;
  ctx.fillStyle = up ? '#4a7' : '#d23a48'; ctx.fillText(up ? '● 已連上演出伺服器' : '● 還沒連上演出伺服器 ' + SERVER, W / 2, H * 0.45);
  ctx.fillStyle = '#8f8a78'; ctx.fillText(`手機 ${joined.size} 支　轉給手機 ${sent} 則　收到投票 ${votes} 次`, W / 2, H * 0.53);
  if (lastErr && !up) { ctx.fillStyle = '#f0c35a'; ctx.font = `${H * 0.028}px sans-serif`; ctx.fillText(lastErr, W / 2, H * 0.62); }
  ctx.fillStyle = '#5a5648'; ctx.font = `${H * 0.025}px sans-serif`; ctx.fillText('這一頁不用投影；演出用操作台 http://localhost:8080/control 控制', W / 2, H * 0.9);
});
GameAPI.onEnd(() => { try { ws.onclose = null; ws.close(); } catch (e) {} });

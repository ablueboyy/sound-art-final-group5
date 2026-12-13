// 手機在老師的網站上：訊息經過大螢幕頁轉送，不直接連演出伺服器
const me = String(GameAPI.playerId);
send = m => { if (m.vote) GameAPI.sendEvent({ vote: m.vote, n: Date.now() }); };
GameAPI.onMessage(d => { if (d && d.castle && (d.to === '*' || (Array.isArray(d.to) && d.to.includes(me)))) handle(d.msg); });
GameAPI.sendState({ hi: Date.now() });
$('net').style.display = 'none';
$('enter').onclick = async () => { $('gate').remove(); try { wake = await navigator.wakeLock?.request('screen'); } catch (e) {} };

// WebSocket transport for the Hub. Run: npm i && npm start. Protocol (JSON):
// -> {t:'hello',user} -> {t:'join',room} -> {t:'send',room,text,id} -> {t:'resync',room,after}
import { WebSocketServer } from 'ws';
import { Hub } from '../docs/hub.js';
const hub = new Hub(); const wss = new WebSocketServer({ port: process.env.PORT || 8080 });
wss.on('connection', (ws) => {
  let conn = null, user = null; const out = (o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return out({ t: 'error', error: 'bad json' }); }
    try {
      if (m.t === 'hello') { user = String(m.user).slice(0, 32); conn = hub.connect(user, out); return out({ t: 'ok' }); }
      if (!user) return out({ t: 'error', error: 'say hello first' });
      if (m.t === 'join') return out({ t: 'joined', room: m.room, head: hub.join(user, m.room) });
      if (m.t === 'send') return out({ t: 'sent', msg: hub.send(user, m.room, m.text, m.id) });
      if (m.t === 'resync') return out({ t: 'resync', ...hub.resync(user, m.room, m.after || 0) });
      if (m.t === 'typing') return hub.typing(user, m.room);
    } catch (e) { out({ t: 'error', error: e.message }); }
  });
  ws.on('close', () => conn?.close());
});
console.log('chat ws on :' + (process.env.PORT || 8080));

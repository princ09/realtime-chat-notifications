// Transport-agnostic chat/notification hub: rooms, presence, per-room sequence numbers, offline inbox with resync, acks, dedupe.
export class Hub {
  constructor({ now = () => Date.now(), historyLimit = 1000 } = {}) {
    this.now = now; this.rooms = new Map(); this.conns = new Map(); this.limit = historyLimit; this.seen = new Map(); this.cid = 0;
  }
  _room(r) { if (!this.rooms.has(r)) this.rooms.set(r, { members: new Set(), log: [], seq: 0 }); return this.rooms.get(r); }
  // A connection is a delivery callback. Same user can have several (tabs).
  connect(user, deliver) {
    const first = !this.online(user); const id = ++this.cid; const c = { id, user, deliver, rooms: new Set() }; this.conns.set(id, c);
    if (first) this._presence(user, true); return { id, close: () => this.disconnect(id) };
  }
  disconnect(id) { const c = this.conns.get(id); if (!c) return; this.conns.delete(id); if (![...this.conns.values()].some(x => x.user === c.user)) this._presence(c.user, false); }
  online(user) { return [...this.conns.values()].some(c => c.user === user); }
  _presence(user, on) { for (const c of this.conns.values()) if (c.user !== user) c.deliver({ type: 'presence', user, online: on }); }
  join(user, room) { const r = this._room(room); r.members.add(user); for (const c of this.conns.values()) if (c.user === user) c.rooms.add(room); return r.seq; }
  // Idempotent send: same (user, clientMsgId) returns the original message instead of duplicating it.
  send(user, room, text, clientMsgId) {
    const r = this._room(room); if (!r.members.has(user)) throw new Error('not a member of ' + room);
    if (!text || text.length > 2000) throw new Error('bad message length');
    const key = user + ':' + clientMsgId; if (clientMsgId && this.seen.has(key)) return this.seen.get(key);
    const msg = { type: 'message', room, seq: ++r.seq, from: user, text, ts: this.now() };
    r.log.push(msg); if (r.log.length > this.limit) r.log.shift(); if (clientMsgId) this.seen.set(key, msg);
    for (const c of this.conns.values()) if (r.members.has(c.user)) c.deliver(msg);   // fan-out to every online member connection
    return msg;
  }
  // Reconnect: everything after the client's last seen seq, in order. Gap-free because seq is per room and monotonic.
  resync(user, room, afterSeq) {
    const r = this._room(room); if (!r.members.has(user)) throw new Error('not a member');
    const oldest = r.log[0]?.seq ?? r.seq + 1; return { missed: r.log.filter(m => m.seq > afterSeq), truncated: afterSeq + 1 < oldest, head: r.seq };
  }
  typing(user, room) { const r = this._room(room); for (const c of this.conns.values()) if (r.members.has(c.user) && c.user !== user) c.deliver({ type: 'typing', room, user }); }
}
// Client-side helper that tracks last seq per room, drops duplicates and out-of-order replays.
export class ClientState {
  constructor() { this.last = {}; this.inbox = []; }
  receive(m) { if (m.type !== 'message') return false; if (m.seq <= (this.last[m.room] || 0)) return false; this.last[m.room] = m.seq; this.inbox.push(m); return true; }
}

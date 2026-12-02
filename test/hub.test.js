import test from 'node:test';
import assert from 'node:assert/strict';
import { Hub, ClientState } from '../docs/hub.js';
const setup = () => { const h = new Hub(); const got = { a: [], b: [] }; const ca = h.connect('a', m => got.a.push(m)); const cb = h.connect('b', m => got.b.push(m)); h.join('a', 'r'); h.join('b', 'r'); return { h, got, ca, cb }; };
test('fan-out to all members with increasing seq', () => {
  const { h, got } = setup(); h.send('a', 'r', 'hi'); h.send('b', 'r', 'yo');
  const msgs = got.b.filter(m => m.type === 'message'); assert.deepEqual(msgs.map(m => m.seq), [1, 2]); assert.equal(got.a.filter(m => m.type === 'message').length, 2);
});
test('non-members cannot send or read; bad input rejected', () => {
  const { h } = setup(); h.connect('eve', () => {}); assert.throws(() => h.send('eve', 'r', 'x'), /not a member/); assert.throws(() => h.resync('eve', 'r', 0), /not a member/);
  assert.throws(() => h.send('a', 'r', ''), /length/); assert.throws(() => h.send('a', 'r', 'x'.repeat(2001)), /length/);
});
test('presence events fire on first connect and last disconnect only', () => {
  const h = new Hub(); const ev = []; h.connect('a', m => m.type === 'presence' && ev.push(m));
  const t1 = h.connect('b', () => {}), t2 = h.connect('b', () => {}); t1.close(); assert.equal(h.online('b'), true); t2.close();
  assert.deepEqual(ev.map(e => [e.user, e.online]), [['b', true], ['b', false]]);
});
test('offline user resyncs missed messages in order', () => {
  const { h, cb } = setup(); const cs = new ClientState(); h.send('a', 'r', 'one');
  cb.close(); h.send('a', 'r', 'two'); h.send('a', 'r', 'three');
  const { missed } = h.resync('b', 'r', 1); assert.deepEqual(missed.map(m => m.text), ['two', 'three']);
  for (const m of missed) assert.ok(cs.receive(m));
});
test('idempotent send dedupes retries; client drops replays', () => {
  const { h, got } = setup(); const a = h.send('a', 'r', 'x', 'c1'), b = h.send('a', 'r', 'x', 'c1'); assert.equal(a.seq, b.seq);
  assert.equal(got.b.filter(m => m.type === 'message').length, 1);
  const cs = new ClientState(); assert.ok(cs.receive(a)); assert.equal(cs.receive(a), false);
});
test('history limit marks resync as truncated', () => {
  const h = new Hub({ historyLimit: 3 }); h.connect('a', () => {}); h.join('a', 'r'); for (let i = 0; i < 10; i++) h.send('a', 'r', 'm' + i);
  const r = h.resync('a', 'r', 2); assert.equal(r.truncated, true); assert.equal(r.missed.length, 3); assert.equal(h.resync('a', 'r', 8).truncated, false);
});

# Realtime Chat and Notifications

The delivery core of a chat/notification system: rooms, presence, per-room monotonic sequence numbers, offline resync, idempotent sends and a WebSocket transport. Design write-up: [system-design-notebook](https://github.com/princ09/system-design-notebook/blob/main/designs/03-notification-system.md).

**Live demo (two simulated clients on one in-browser hub):** https://princ09.github.io/realtime-chat-notifications/

## Guarantees (tested)
- Every room message gets a gap-free increasing `seq`; clients remember the last seq and drop duplicates.
- A client that was offline calls `resync(room, afterSeq)` and receives the missed messages in order; if history was trimmed the response says `truncated`.
- `send` with the same client message id is delivered once (safe retries).
- Presence events fire on a user's first connection and last disconnect, not for every tab.
- Only room members can send or read.

## Run
```bash
npm i && npm test
npm start   # ws://localhost:8080  messages: hello, join, send, resync, typing
```

## Honest limits
Single process, in memory: no persistence, no horizontal scaling, no auth on the WebSocket, no push/email fallback. The design doc describes how to add Kafka, a presence store, a per-user inbox table and a push fallback.

import assert from 'node:assert/strict';
import test from 'node:test';
import { createRoomManager } from '../scripts/onlineRooms.mjs';

class FakeSocket {
  constructor() {
    this.readyState = 1;
    this.sent = [];
    this.handlers = new Map();
  }

  on(event, handler) {
    const handlers = this.handlers.get(event) || [];
    handlers.push(handler);
    this.handlers.set(event, handlers);
  }

  emit(event, payload) {
    for (const handler of this.handlers.get(event) || []) {
      handler(payload);
    }
  }

  send(message) {
    this.sent.push(JSON.parse(message));
  }

  latest(type) {
    return [...this.sent].reverse().find((message) => message.type === type);
  }
}

test('房间服务可以创建房间、加入第二名玩家并推进权威状态', () => {
  const manager = createRoomManager();
  const socket1 = new FakeSocket();
  const socket2 = new FakeSocket();
  const client1 = manager.attachClient(socket1);
  const client2 = manager.attachClient(socket2);

  manager.handleClientMessage(client1, JSON.stringify({ type: 'create' }));
  const roomCode = socket1.latest('joined').roomCode;

  manager.handleClientMessage(client2, JSON.stringify({ type: 'join', roomCode }));
  assert.equal(socket2.latest('joined').playerId, 'p2');

  const before = manager.getRoomSnapshot(roomCode).state.fighters.p1.x;
  manager.handleClientMessage(client1, JSON.stringify({ type: 'input', input: { right: true } }));
  manager.tick(1 / 60);

  const after = manager.getRoomSnapshot(roomCode).state.fighters.p1.x;
  assert.ok(after > before);
});

test('在线重开会重置房间状态和双方输入', () => {
  const manager = createRoomManager();
  const socket1 = new FakeSocket();
  const socket2 = new FakeSocket();
  const client1 = manager.attachClient(socket1);
  const client2 = manager.attachClient(socket2);

  manager.handleClientMessage(client1, JSON.stringify({ type: 'create' }));
  const roomCode = socket1.latest('joined').roomCode;
  manager.handleClientMessage(client2, JSON.stringify({ type: 'join', roomCode }));
  manager.handleClientMessage(client1, JSON.stringify({ type: 'input', input: { right: true } }));
  manager.tick(1 / 60);

  manager.handleClientMessage(client2, JSON.stringify({ type: 'restart' }));
  const restarted = manager.getRoomSnapshot(roomCode).state;

  assert.equal(restarted.round.status, 'playing');
  assert.equal(restarted.fighters.p1.x, 220);
  assert.equal(socket1.latest('state').message, '对局已重开');
});

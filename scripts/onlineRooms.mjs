import { createInitialState, restartGame, stepGame } from '../src/fightingCore.js';

const EDGE_INPUTS = ['jump', 'light', 'heavy', 'skill', 'dash'];
const PLAYER_IDS = ['p1', 'p2'];

export function createRoomManager() {
  const rooms = new Map();

  return {
    attachClient,
    detachClient,
    handleClientMessage,
    tick,
    getRoomSnapshot,
    get roomCount() {
      return rooms.size;
    }
  };

  function attachClient(socket) {
    const client = {
      socket,
      roomCode: null,
      playerId: null
    };

    socket.on('message', (raw) => {
      handleClientMessage(client, raw);
    });

    socket.on('close', () => {
      detachClient(client);
    });

    send(client, {
      type: 'hello',
      message: '已连接在线服务器'
    });

    return client;
  }

  function handleClientMessage(client, raw) {
    const message = parseMessage(raw);
    if (!message) {
      sendError(client, '消息格式无效');
      return;
    }

    if (message.type === 'create') {
      createRoomForClient(client);
      return;
    }

    if (message.type === 'join') {
      joinRoom(client, String(message.roomCode || '').trim().toUpperCase());
      return;
    }

    if (message.type === 'input') {
      updateInput(client, message.input);
      return;
    }

    if (message.type === 'restart') {
      restartRoom(client);
      return;
    }

    if (message.type === 'leave') {
      detachClient(client);
      return;
    }

    sendError(client, '未知消息类型');
  }

  function createRoomForClient(client) {
    detachClient(client);

    const roomCode = createUniqueRoomCode(rooms);
    const room = buildRoom(roomCode);
    rooms.set(roomCode, room);
    assignClientToRoom(client, room, 'p1');
  }

  function joinRoom(client, roomCode) {
    const room = rooms.get(roomCode);
    if (!room) {
      sendError(client, '房间不存在');
      return;
    }

    const playerId = PLAYER_IDS.find((id) => !room.clients.has(id));
    if (!playerId) {
      sendError(client, '房间已满');
      return;
    }

    detachClient(client);
    assignClientToRoom(client, room, playerId);
  }

  function assignClientToRoom(client, room, playerId) {
    client.roomCode = room.code;
    client.playerId = playerId;
    room.clients.set(playerId, client);
    room.inputs[playerId] = createEmptyInput();

    send(client, {
      type: 'joined',
      roomCode: room.code,
      playerId,
      state: room.state,
      players: getPlayers(room)
    });

    broadcast(room, {
      type: 'info',
      message: `${getPlayerLabel(playerId)} 已加入`,
      players: getPlayers(room)
    });
  }

  function updateInput(client, input) {
    const room = getClientRoom(client);
    if (!room || !client.playerId) {
      return;
    }

    room.inputs[client.playerId] = sanitizeInput(input);
  }

  function restartRoom(client) {
    const room = getClientRoom(client);
    if (!room) {
      return;
    }

    room.state = restartGame();
    room.inputs.p1 = createEmptyInput();
    room.inputs.p2 = createEmptyInput();
    broadcastState(room, '对局已重开');
  }

  function detachClient(client) {
    const room = getClientRoom(client);
    if (!room || !client.playerId) {
      client.roomCode = null;
      client.playerId = null;
      return;
    }

    const oldPlayerId = client.playerId;
    room.clients.delete(oldPlayerId);
    room.inputs[oldPlayerId] = createEmptyInput();
    client.roomCode = null;
    client.playerId = null;

    if (room.clients.size === 0) {
      rooms.delete(room.code);
      return;
    }

    broadcast(room, {
      type: 'info',
      message: `${getPlayerLabel(oldPlayerId)} 已离开`,
      players: getPlayers(room)
    });
  }

  function tick(deltaSeconds) {
    for (const room of rooms.values()) {
      if (room.clients.size < 2) {
        continue;
      }

      room.state = stepGame(room.state, room.inputs, deltaSeconds);
      clearEdgeInputs(room.inputs.p1);
      clearEdgeInputs(room.inputs.p2);
      broadcastState(room);
    }
  }

  function broadcastState(room, message) {
    broadcast(room, {
      type: 'state',
      roomCode: room.code,
      state: room.state,
      players: getPlayers(room),
      message
    });
  }

  function getRoomSnapshot(roomCode) {
    const room = rooms.get(roomCode);
    if (!room) {
      return null;
    }

    return {
      code: room.code,
      state: room.state,
      players: getPlayers(room)
    };
  }

  function getClientRoom(client) {
    return client.roomCode ? rooms.get(client.roomCode) : null;
  }
}

export function createEmptyInput() {
  return {
    left: false,
    right: false,
    jump: false,
    guard: false,
    light: false,
    heavy: false,
    skill: false,
    dash: false
  };
}

export function sanitizeInput(input = {}) {
  return {
    left: Boolean(input.left),
    right: Boolean(input.right),
    jump: Boolean(input.jump),
    guard: Boolean(input.guard),
    light: Boolean(input.light),
    heavy: Boolean(input.heavy),
    skill: Boolean(input.skill),
    dash: Boolean(input.dash)
  };
}

function buildRoom(code) {
  return {
    code,
    state: createInitialState(),
    clients: new Map(),
    inputs: {
      p1: createEmptyInput(),
      p2: createEmptyInput()
    }
  };
}

function clearEdgeInputs(input) {
  for (const key of EDGE_INPUTS) {
    input[key] = false;
  }
}

function createUniqueRoomCode(rooms) {
  let code = '';
  do {
    code = Math.random().toString(36).slice(2, 6).toUpperCase();
  } while (rooms.has(code));
  return code;
}

function getPlayers(room) {
  return {
    p1: room.clients.has('p1'),
    p2: room.clients.has('p2')
  };
}

function getPlayerLabel(playerId) {
  return playerId === 'p1' ? '旋涡鸣人' : '黑崎一护';
}

function broadcast(room, message) {
  for (const client of room.clients.values()) {
    send(client, message);
  }
}

function send(client, message) {
  if (!client.socket || typeof client.socket.send !== 'function') {
    return;
  }

  if (client.socket.readyState !== undefined && client.socket.readyState !== 1) {
    return;
  }

  client.socket.send(JSON.stringify(message));
}

function sendError(client, message) {
  send(client, {
    type: 'error',
    message
  });
}

function parseMessage(raw) {
  try {
    const text = Buffer.isBuffer(raw) ? raw.toString('utf8') : String(raw);
    const message = JSON.parse(text);
    return message && typeof message.type === 'string' ? message : null;
  } catch {
    return null;
  }
}

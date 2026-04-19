import {
  DEFAULT_CONFIG,
  createInitialState,
  getActionDefinition,
  getAttackBox,
  isAttackActive,
  restartGame,
  stepGame
} from './fightingCore.js';

const canvas = document.querySelector('#gameCanvas');
const ctx = canvas.getContext('2d');
const restartButton = document.querySelector('#restartButton');
const createRoomButton = document.querySelector('#createRoomButton');
const joinRoomButton = document.querySelector('#joinRoomButton');
const leaveRoomButton = document.querySelector('#leaveRoomButton');
const roomCodeInput = document.querySelector('#roomCodeInput');
const onlineStatus = document.querySelector('#onlineStatus');
const keys = new Set();
const pressed = new Set();

let state = createInitialState();
let lastFrame = performance.now();

const online = {
  socket: null,
  mode: 'local',
  playerId: null,
  roomCode: null,
  players: { p1: false, p2: false },
  status: '本地模式'
};

const fighterMeta = {
  p1: {
    name: '旋涡鸣人',
    body: '#f28c28',
    trim: '#1d2b53',
    style: 'naruto'
  },
  p2: {
    name: '黑崎一护',
    body: '#161a22',
    trim: '#f26b2d',
    style: 'ichigo'
  }
};

window.addEventListener('keydown', (event) => {
  if (isGameKey(event)) {
    event.preventDefault();
  }

  if (event.code === 'KeyR') {
    resetMatch();
    return;
  }

  if (!keys.has(event.code)) {
    pressed.add(event.code);
  }

  keys.add(event.code);
});

window.addEventListener('keyup', (event) => {
  keys.delete(event.code);
});

restartButton.addEventListener('click', resetMatch);
createRoomButton.addEventListener('click', createOnlineRoom);
joinRoomButton.addEventListener('click', joinOnlineRoom);
leaveRoomButton.addEventListener('click', leaveOnlineRoom);
roomCodeInput.addEventListener('keydown', (event) => {
  if (event.code === 'Enter') {
    event.preventDefault();
    joinOnlineRoom();
  }
});

updateOnlineStatus();
requestAnimationFrame(loop);

function loop(now) {
  const dt = (now - lastFrame) / 1000;
  lastFrame = now;

  if (online.mode === 'online') {
    sendOnlineInput();
  } else {
    state = stepGame(state, readLocalInputs(), dt, DEFAULT_CONFIG);
  }

  pressed.clear();
  render();
  requestAnimationFrame(loop);
}

function resetMatch() {
  if (online.mode === 'online') {
    sendSocket({ type: 'restart' });
    return;
  }

  state = restartGame();
}

function readLocalInputs() {
  return {
    p1: {
      left: keys.has('KeyA'),
      right: keys.has('KeyD'),
      jump: keys.has('KeyW'),
      guard: keys.has('KeyS'),
      light: pressed.has('KeyJ'),
      heavy: pressed.has('KeyK'),
      skill: pressed.has('KeyL'),
      dash: pressed.has('ShiftLeft') || pressed.has('KeyU')
    },
    p2: {
      left: keys.has('ArrowLeft'),
      right: keys.has('ArrowRight'),
      jump: keys.has('ArrowUp'),
      guard: keys.has('ArrowDown'),
      light: pressed.has('Numpad1') || pressed.has('Slash') || pressed.has('Comma'),
      heavy: pressed.has('Numpad2') || pressed.has('Period'),
      skill: pressed.has('Numpad3') || pressed.has('Enter') || pressed.has('NumpadEnter'),
      dash: pressed.has('ShiftRight') || pressed.has('ControlRight') || pressed.has('Numpad0')
    }
  };
}

function readOnlineInput() {
  return {
    left: keys.has('KeyA') || keys.has('ArrowLeft'),
    right: keys.has('KeyD') || keys.has('ArrowRight'),
    jump: pressed.has('KeyW') || pressed.has('ArrowUp'),
    guard: keys.has('KeyS') || keys.has('ArrowDown'),
    light: pressed.has('KeyJ') || pressed.has('Numpad1') || pressed.has('Slash') || pressed.has('Comma'),
    heavy: pressed.has('KeyK') || pressed.has('Numpad2') || pressed.has('Period'),
    skill: pressed.has('KeyL') || pressed.has('Numpad3') || pressed.has('Enter') || pressed.has('NumpadEnter'),
    dash:
      pressed.has('ShiftLeft') ||
      pressed.has('ShiftRight') ||
      pressed.has('KeyU') ||
      pressed.has('ControlRight') ||
      pressed.has('Numpad0')
  };
}

async function createOnlineRoom() {
  await ensureSocket();
  sendSocket({ type: 'create' });
}

async function joinOnlineRoom() {
  const roomCode = roomCodeInput.value.trim().toUpperCase();
  if (!roomCode) {
    setOnlineStatus('请输入房间码');
    return;
  }

  await ensureSocket();
  sendSocket({ type: 'join', roomCode });
}

function leaveOnlineRoom() {
  sendSocket({ type: 'leave' });
  if (online.socket) {
    online.socket.close();
  }

  online.socket = null;
  online.mode = 'local';
  online.playerId = null;
  online.roomCode = null;
  online.players = { p1: false, p2: false };
  state = restartGame();
  setOnlineStatus('已回到本地模式');
}

function ensureSocket() {
  if (online.socket?.readyState === WebSocket.OPEN) {
    return Promise.resolve();
  }

  if (online.socket?.readyState === WebSocket.CONNECTING) {
    return new Promise((resolve, reject) => {
      online.socket.addEventListener('open', resolve, { once: true });
      online.socket.addEventListener('error', reject, { once: true });
    });
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  online.socket = new WebSocket(`${protocol}//${window.location.host}/ws`);
  setOnlineStatus('正在连接在线服务器...');

  online.socket.addEventListener('message', handleSocketMessage);
  online.socket.addEventListener('close', () => {
    if (online.mode === 'online') {
      online.mode = 'local';
      online.playerId = null;
      online.roomCode = null;
      online.players = { p1: false, p2: false };
      state = restartGame();
      setOnlineStatus('连接已断开，已回到本地模式');
    }
  });

  online.socket.addEventListener('error', () => {
    setOnlineStatus('在线连接失败，请确认服务器正在运行');
  });

  return new Promise((resolve, reject) => {
    online.socket.addEventListener('open', resolve, { once: true });
    online.socket.addEventListener('error', reject, { once: true });
  });
}

function handleSocketMessage(event) {
  const message = parseSocketMessage(event.data);
  if (!message) {
    return;
  }

  if (message.type === 'hello') {
    setOnlineStatus(message.message);
    return;
  }

  if (message.type === 'joined') {
    online.mode = 'online';
    online.playerId = message.playerId;
    online.roomCode = message.roomCode;
    online.players = message.players;
    state = message.state;
    roomCodeInput.value = message.roomCode;
    setOnlineStatus(`房间 ${message.roomCode} · 你是${getPlayerName(message.playerId)}`);
    return;
  }

  if (message.type === 'state') {
    state = message.state;
    online.players = message.players;
    if (message.message) {
      setOnlineStatus(`房间 ${message.roomCode} · ${message.message}`);
    } else {
      updateOnlineStatus();
    }
    return;
  }

  if (message.type === 'info') {
    online.players = message.players || online.players;
    setOnlineStatus(online.roomCode ? `房间 ${online.roomCode} · ${message.message}` : message.message);
    return;
  }

  if (message.type === 'error') {
    setOnlineStatus(message.message);
  }
}

function sendOnlineInput() {
  if (!online.playerId || online.socket?.readyState !== WebSocket.OPEN) {
    return;
  }

  sendSocket({
    type: 'input',
    input: readOnlineInput()
  });
}

function sendSocket(message) {
  if (online.socket?.readyState !== WebSocket.OPEN) {
    return;
  }

  online.socket.send(JSON.stringify(message));
}

function setOnlineStatus(status) {
  online.status = status;
  updateOnlineStatus();
}

function updateOnlineStatus() {
  const waiting = online.mode === 'online' && (!online.players.p1 || !online.players.p2);
  const suffix = waiting ? ' · 等待另一名玩家加入' : '';
  onlineStatus.textContent = `${online.status}${suffix}`;
  leaveRoomButton.disabled = online.mode !== 'online';
}

function render() {
  drawBackground();
  drawHealthBars();
  drawFighter(state.fighters.p1, fighterMeta.p1);
  drawFighter(state.fighters.p2, fighterMeta.p2);
  drawOnlineText();
  drawRoundText();
}

function drawBackground() {
  const { arenaWidth, arenaHeight, groundY } = DEFAULT_CONFIG;
  const gradient = ctx.createLinearGradient(0, 0, 0, arenaHeight);
  gradient.addColorStop(0, '#18202b');
  gradient.addColorStop(0.55, '#243247');
  gradient.addColorStop(1, '#20211f');

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, arenaWidth, arenaHeight);

  ctx.fillStyle = '#2f3a32';
  ctx.fillRect(0, groundY, arenaWidth, arenaHeight - groundY);

  ctx.strokeStyle = '#d8c27a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, groundY + 1);
  ctx.lineTo(arenaWidth, groundY + 1);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let x = 70; x < arenaWidth; x += 140) {
    ctx.fillRect(x, groundY - 12, 64, 5);
  }
}

function drawHealthBars() {
  drawFighterHud(24, 22, state.fighters.p1, fighterMeta.p1.name);
  drawFighterHud(canvas.width - 344, 22, state.fighters.p2, fighterMeta.p2.name);

  ctx.fillStyle = '#f7efe0';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('影刃对决', canvas.width / 2, 48);

  if (state.hitstopTimer > 0) {
    ctx.fillStyle = 'rgba(247, 239, 224, 0.22)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

function drawFighterHud(x, y, fighter, label) {
  const width = 320;
  const height = 18;
  const hpRatio = fighter.hp / DEFAULT_CONFIG.maxHp;
  const energyRatio = fighter.energy / DEFAULT_CONFIG.maxEnergy;

  ctx.fillStyle = '#11151d';
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = hpRatio > 0.35 ? '#59c173' : '#d94c4c';
  ctx.fillRect(x, y, width * hpRatio, height);
  ctx.strokeStyle = '#f7efe0';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, width, height);

  ctx.fillStyle = '#11151d';
  ctx.fillRect(x, y + 26, width, 10);
  ctx.fillStyle = '#62b6ff';
  ctx.fillRect(x, y + 26, width * energyRatio, 10);
  ctx.strokeStyle = 'rgba(247, 239, 224, 0.68)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y + 26, width, 10);

  ctx.fillStyle = '#f7efe0';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = x < canvas.width / 2 ? 'left' : 'right';
  ctx.fillText(
    `${label} HP ${fighter.hp} · 灵压 ${fighter.energy}`,
    x < canvas.width / 2 ? x : x + width,
    y + 52
  );
}

function drawFighter(fighter, meta) {
  const isHurt = fighter.hurtTimer > 0;
  const attackActive = isAttackActive(fighter);
  const attackBox = getAttackBox(fighter);
  const action = fighter.action ? getActionDefinition(fighter.action.name) : null;

  if (attackActive && attackBox) {
    drawAttackBox(attackBox, action);
  }

  drawDashTrail(fighter, meta);

  ctx.save();
  ctx.translate(fighter.x + fighter.width / 2, fighter.y);
  ctx.scale(fighter.facing, 1);

  if (meta.style === 'naruto') {
    drawNarutoModel(fighter, isHurt);
  } else {
    drawIchigoModel(fighter, isHurt);
  }

  if (fighter.guard || fighter.guardRecoilTimer > 0) {
    ctx.strokeStyle = '#62b6ff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(fighter.width / 2 + 4, 46, 28, -1.2, 1.2);
    ctx.stroke();
  }

  if (fighter.action) {
    drawActionPoseEffect(fighter, action);
  }

  ctx.restore();

  ctx.fillStyle = '#f7efe0';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const actionLabel = action ? ` · ${action.label}` : '';
  const comboLabel = fighter.comboStep > 1 && fighter.comboTimer > 0 ? ` ${fighter.comboStep}连` : '';
  ctx.fillText(`${meta.name}${actionLabel}${comboLabel}`, fighter.x + fighter.width / 2, fighter.y - 12);
}

function drawDashTrail(fighter, meta) {
  if (fighter.dashTimer <= 0) {
    return;
  }

  ctx.fillStyle = `${meta.body}55`;
  const offset = -fighter.facing * 34;
  ctx.fillRect(fighter.x + offset, fighter.y + 12, fighter.width, fighter.height - 22);
}

function drawNarutoModel(fighter, isHurt) {
  const bodyColor = isHurt ? '#ffffff' : '#f28c28';
  const jacketColor = '#1d2b53';
  const skinColor = '#f2c7a0';
  const hairColor = '#f6d04d';

  ctx.fillStyle = '#1b2440';
  ctx.fillRect(-fighter.width / 2 + 4, 44, fighter.width - 8, fighter.height - 44);

  ctx.fillStyle = bodyColor;
  ctx.fillRect(-fighter.width / 2 + 7, 40, fighter.width - 14, 38);
  ctx.fillRect(-fighter.width / 2 + 9, 72, 13, 24);
  ctx.fillRect(fighter.width / 2 - 22, 72, 13, 24);

  ctx.fillStyle = jacketColor;
  ctx.fillRect(-fighter.width / 2 + 7, 40, 9, 38);
  ctx.fillRect(fighter.width / 2 - 16, 40, 9, 38);

  ctx.fillStyle = skinColor;
  ctx.fillRect(-15, 12, 30, 28);

  ctx.fillStyle = hairColor;
  ctx.beginPath();
  ctx.moveTo(-19, 15);
  ctx.lineTo(-12, 2);
  ctx.lineTo(-6, 14);
  ctx.lineTo(0, 1);
  ctx.lineTo(6, 14);
  ctx.lineTo(13, 3);
  ctx.lineTo(19, 18);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#b9c2d0';
  ctx.fillRect(-17, 18, 34, 7);
  ctx.fillStyle = '#4c566f';
  ctx.fillRect(-5, 19, 10, 5);

  ctx.fillStyle = '#121722';
  ctx.fillRect(-9, 28, 5, 4);
  ctx.fillRect(6, 28, 5, 4);

  ctx.strokeStyle = '#d68158';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-17, 33);
  ctx.lineTo(-8, 35);
  ctx.moveTo(8, 35);
  ctx.lineTo(17, 33);
  ctx.stroke();

  ctx.fillStyle = '#f7efe0';
  ctx.fillRect(-2, 40, 4, 38);
}

function drawIchigoModel(fighter, isHurt) {
  const robeColor = isHurt ? '#ffffff' : '#161a22';
  const robeEdge = '#f7efe0';
  const hairColor = '#f26b2d';
  const skinColor = '#f1bd91';

  ctx.fillStyle = robeColor;
  ctx.beginPath();
  ctx.moveTo(-fighter.width / 2 + 5, 40);
  ctx.lineTo(fighter.width / 2 - 5, 40);
  ctx.lineTo(fighter.width / 2 - 10, fighter.height);
  ctx.lineTo(-fighter.width / 2 + 10, fighter.height);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = robeEdge;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-13, 42);
  ctx.lineTo(0, 70);
  ctx.lineTo(14, 42);
  ctx.stroke();

  ctx.fillStyle = skinColor;
  ctx.fillRect(-14, 13, 28, 28);

  ctx.fillStyle = hairColor;
  ctx.beginPath();
  ctx.moveTo(-18, 17);
  ctx.lineTo(-10, 5);
  ctx.lineTo(-4, 16);
  ctx.lineTo(4, 4);
  ctx.lineTo(10, 17);
  ctx.lineTo(18, 9);
  ctx.lineTo(15, 25);
  ctx.lineTo(-16, 25);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#121722';
  ctx.fillRect(-8, 29, 5, 4);
  ctx.fillRect(5, 29, 5, 4);

  ctx.strokeStyle = '#cfd7df';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(fighter.width / 2 + 4, 16);
  ctx.lineTo(fighter.width / 2 + 30, 76);
  ctx.stroke();

  ctx.strokeStyle = '#2b2e38';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(fighter.width / 2 + 1, 16);
  ctx.lineTo(fighter.width / 2 + 27, 76);
  ctx.stroke();

  ctx.fillStyle = '#2b2e38';
  ctx.fillRect(fighter.width / 2 - 3, 47, 12, 5);
}

function drawActionPoseEffect(fighter, action) {
  if (action?.name === 'rasengan') {
    const pulse = Math.max(0.7, Math.sin((fighter.action?.elapsed || 0) * 42) * 0.18 + 0.9);
    ctx.fillStyle = 'rgba(98, 182, 255, 0.92)';
    ctx.beginPath();
    ctx.arc(fighter.width / 2 + 12, 45, 13 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f7efe0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(fighter.width / 2 + 12, 45, 19 * pulse, 0.4, Math.PI * 1.65);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(fighter.width / 2 + 12, 45, 8 * pulse, Math.PI * 1.1, Math.PI * 2.1);
    ctx.stroke();
    return;
  }

  if (action?.name === 'getsuga') {
    ctx.strokeStyle = '#62b6ff';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(fighter.width / 2 - 1, 32);
    ctx.lineTo(fighter.width / 2 + 52, 22);
    ctx.stroke();
    ctx.strokeStyle = '#f7efe0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fighter.width / 2 + 5, 38);
    ctx.lineTo(fighter.width / 2 + 58, 28);
    ctx.stroke();
    return;
  }

  const bladeLength = action?.category === 'special' ? 58 : 30;
  ctx.fillStyle = action?.category === 'special' ? '#f4f08b' : '#f7efe0';
  ctx.fillRect(fighter.width / 2 - 2, 34, bladeLength, 9);
}

function drawAttackBox(box, action) {
  if (action?.name === 'rasengan') {
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    ctx.fillStyle = 'rgba(98, 182, 255, 0.28)';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(box.width, box.height) / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(247, 239, 224, 0.82)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0.25, Math.PI * 1.6);
    ctx.stroke();
    return;
  }

  if (action?.name === 'getsuga') {
    const startX = box.x;
    const endX = box.x + box.width;
    const centerY = box.y + box.height / 2;
    ctx.fillStyle = 'rgba(98, 182, 255, 0.24)';
    ctx.beginPath();
    ctx.moveTo(startX, centerY - 18);
    ctx.quadraticCurveTo((startX + endX) / 2, box.y - 10, endX, centerY - 34);
    ctx.quadraticCurveTo((startX + endX) / 2, centerY + 18, startX, centerY + 28);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(247, 239, 224, 0.78)';
    ctx.lineWidth = 2;
    ctx.stroke();
    return;
  }

  const fill = action?.category === 'special'
    ? 'rgba(244, 240, 139, 0.28)'
    : action?.category === 'skill'
      ? 'rgba(98, 182, 255, 0.24)'
      : 'rgba(247, 239, 224, 0.18)';
  ctx.fillStyle = fill;
  ctx.fillRect(box.x, box.y, box.width, box.height);
}

function drawOnlineText() {
  if (online.mode !== 'online') {
    return;
  }

  const text = `${online.roomCode} · 你是${getPlayerName(online.playerId)}`;
  ctx.fillStyle = 'rgba(17, 21, 29, 0.64)';
  ctx.fillRect(canvas.width / 2 - 130, 62, 260, 30);
  ctx.fillStyle = '#f7efe0';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, canvas.width / 2, 83);

  if (!online.players.p1 || !online.players.p2) {
    ctx.fillStyle = 'rgba(17, 21, 29, 0.72)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#f7efe0';
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.fillText('等待另一名玩家加入', canvas.width / 2, canvas.height / 2 - 8);
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText(`房间码：${online.roomCode}`, canvas.width / 2, canvas.height / 2 + 34);
  }
}

function drawRoundText() {
  if (state.round.status !== 'over') {
    return;
  }

  const text = state.round.winner === 'draw'
    ? '平局'
    : `${fighterMeta[state.round.winner].name} 获胜`;

  ctx.fillStyle = 'rgba(17, 21, 29, 0.72)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#f7efe0';
  ctx.font = '800 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 - 12);
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('按 R 或点击重新开始', canvas.width / 2, canvas.height / 2 + 34);
}

function parseSocketMessage(data) {
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

function getPlayerName(playerId) {
  return playerId === 'p1' ? '旋涡鸣人' : '黑崎一护';
}

function isGameKey(event) {
  return [
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'Slash',
    'Comma',
    'Period',
    'Enter',
    'NumpadEnter',
    'Numpad0',
    'Numpad1',
    'Numpad2',
    'Numpad3',
    'ControlRight',
    'KeyA',
    'KeyD',
    'KeyW',
    'KeyS',
    'KeyJ',
    'KeyK',
    'KeyL',
    'KeyU',
    'ShiftLeft',
    'ShiftRight',
    'KeyR'
  ].includes(event.code);
}

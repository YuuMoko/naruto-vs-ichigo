import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACTIONS,
  DEFAULT_CONFIG,
  createInitialState,
  restartGame,
  stepGame
} from '../src/fightingCore.js';

function advance(state, input = {}, seconds = 0.016) {
  let next = state;
  let remaining = seconds;

  while (remaining > 0) {
    const dt = Math.min(0.016, remaining);
    next = stepGame(next, input, dt);
    remaining -= dt;
  }

  return next;
}

function putInLightRange(state) {
  state.fighters.p1.x = 300;
  state.fighters.p2.x = 390;
  state.fighters.p1.y = DEFAULT_CONFIG.groundY - DEFAULT_CONFIG.fighterHeight;
  state.fighters.p2.y = DEFAULT_CONFIG.groundY - DEFAULT_CONFIG.fighterHeight;
  return state;
}

test('移动和冲刺都会被限制在竞技场边界内', () => {
  let state = createInitialState();
  state.fighters.p1.x = 1;

  state = stepGame(state, { p1: { left: true } }, 1);
  assert.equal(state.fighters.p1.x, 0);

  state = createInitialState();
  state.fighters.p1.x = DEFAULT_CONFIG.arenaWidth - DEFAULT_CONFIG.fighterWidth - 1;
  state.fighters.p2.x = DEFAULT_CONFIG.arenaWidth + 120;
  state = advance(state, { p1: { dash: true } }, 0.2);
  assert.ok(state.fighters.p1.x >= 0);
  assert.ok(state.fighters.p1.x <= DEFAULT_CONFIG.arenaWidth - DEFAULT_CONFIG.fighterWidth);
});

test('跳跃后会回落到地面，并区分空中状态', () => {
  let state = createInitialState();
  state = stepGame(state, { p1: { jump: true } }, 0.016);

  assert.equal(state.fighters.p1.onGround, false);
  assert.equal(state.fighters.p1.state, 'jumping');
  assert.ok(state.fighters.p1.y < DEFAULT_CONFIG.groundY - DEFAULT_CONFIG.fighterHeight);

  state = advance(state, {}, 1.3);

  assert.equal(state.fighters.p1.onGround, true);
  assert.equal(state.fighters.p1.y, DEFAULT_CONFIG.groundY - DEFAULT_CONFIG.fighterHeight);
});

test('朝向会根据对手位置更新，但攻击中不会立刻反转', () => {
  let state = createInitialState();
  state.fighters.p1.x = 500;
  state.fighters.p2.x = 420;

  state = stepGame(state, {}, 0.016);
  assert.equal(state.fighters.p1.facing, -1);

  state = stepGame(state, { p1: { light: true } }, 0.016);
  state.fighters.p2.x = 700;
  state = stepGame(state, {}, 0.016);
  assert.equal(state.fighters.p1.facing, -1);
});

test('轻击连段只能在有效窗口内推进，最多三段', () => {
  let state = createInitialState();
  state.fighters.p2.x = 800;

  state = stepGame(state, { p1: { light: true } }, 0.016);
  assert.equal(state.fighters.p1.action.name, 'light1');

  state = advance(state, { p1: { light: true } }, 0.05);
  assert.equal(state.fighters.p1.queuedLight, false);

  state = advance(state, {}, 0.09);
  state = stepGame(state, { p1: { light: true } }, 0.016);
  assert.equal(state.fighters.p1.queuedLight, true);

  state = advance(state, {}, 0.12);
  assert.equal(state.fighters.p1.action.name, 'light2');
});

test('攻击只会命中有效距离内的对手并扣血', () => {
  const farState = createInitialState();
  let state = stepGame(farState, { p1: { light: true } }, 0.06);
  assert.equal(state.fighters.p2.hp, DEFAULT_CONFIG.maxHp);

  const closeState = putInLightRange(createInitialState());
  state = stepGame(closeState, { p1: { light: true } }, 0.06);
  assert.equal(state.fighters.p2.hp, DEFAULT_CONFIG.maxHp - ACTIONS.light1.damage);
  assert.equal(state.fighters.p2.lastHit.action, 'light1');
});

test('防御只有面对攻击且处于有效状态时才成立', () => {
  let state = putInLightRange(createInitialState());
  state = stepGame(state, { p1: { light: true }, p2: { guard: true } }, 0.06);

  assert.equal(state.fighters.p2.hp, DEFAULT_CONFIG.maxHp - ACTIONS.light1.guardDamage);
  assert.equal(state.fighters.p2.lastHit.guarded, true);

  state = putInLightRange(createInitialState());
  state.fighters.p2.onGround = false;
  state.fighters.p2.y -= 28;
  state = stepGame(state, { p1: { light: true }, p2: { guard: true } }, 0.06);

  assert.equal(state.fighters.p2.hp, DEFAULT_CONFIG.maxHp - ACTIONS.light1.damage);
  assert.equal(state.fighters.p2.lastHit.guarded, false);
});

test('持续防御不会自动转身，背后攻击会破防', () => {
  let state = putInLightRange(createInitialState());
  state = stepGame(state, { p2: { guard: true } }, 0.016);

  assert.equal(state.fighters.p2.facing, -1);
  state.fighters.p1.x = 430;
  state = stepGame(state, { p1: { light: true }, p2: { guard: true } }, 0.06);

  assert.equal(state.fighters.p2.lastHit.guarded, false);
  assert.equal(state.fighters.p2.hp, DEFAULT_CONFIG.maxHp - ACTIONS.light1.damage);
});

test('命中会产生受击、击退和能量增长', () => {
  let state = putInLightRange(createInitialState());
  const attackerEnergy = state.fighters.p1.energy;
  const defenderEnergy = state.fighters.p2.energy;

  state = advance(state, { p1: { heavy: true } }, 0.15);

  assert.equal(state.fighters.p2.hp, DEFAULT_CONFIG.maxHp - ACTIONS.heavy.damage);
  assert.equal(state.fighters.p2.state, 'hurt');
  assert.ok(state.fighters.p2.vx > 0);
  assert.ok(state.fighters.p1.energy > attackerEnergy);
  assert.ok(state.fighters.p2.energy > defenderEnergy);
});

test('空中攻击只能在空中发动', () => {
  let state = putInLightRange(createInitialState());
  state = stepGame(state, { p1: { jump: true } }, 0.016);
  state = stepGame(state, { p1: { light: true } }, 0.06);

  assert.equal(state.fighters.p1.action.name, 'air');
});

test('技能和爆发会消耗灵压，灵压不足时不会发动', () => {
  let state = createInitialState();
  const initialEnergy = state.fighters.p1.energy;
  state.fighters.p1.energy = 10;

  state = stepGame(state, { p1: { skill: true } }, 0.016);
  assert.equal(state.fighters.p1.action, null);

  state.fighters.p1.energy = 30;
  state = stepGame(state, { p1: { skill: true } }, 0.016);
  assert.equal(state.fighters.p1.action.name, 'rasengan');
  assert.equal(state.fighters.p1.energy, 30 - ACTIONS.rasengan.cost);

  state = createInitialState();
  state.fighters.p2.energy = 30;
  state = stepGame(state, { p2: { skill: true } }, 0.016);
  assert.equal(state.fighters.p2.action.name, 'getsuga');
  assert.equal(state.fighters.p2.energy, 30 - ACTIONS.getsuga.cost);

  state = createInitialState();
  state.fighters.p1.energy = 70;
  state = stepGame(state, { p1: { guard: true, skill: true } }, 0.016);
  assert.equal(state.fighters.p1.action.name, 'special');
  assert.equal(state.fighters.p1.energy, 70 - ACTIONS.special.cost);
  assert.equal(initialEnergy, 30);
});

test('螺旋丸偏近身突进，月牙天冲拥有更长斩波范围', () => {
  let state = createInitialState();
  state.fighters.p1.energy = 50;
  state.fighters.p1.x = 300;
  state.fighters.p2.x = 560;

  state = advance(state, { p1: { skill: true } }, 0.11);
  assert.equal(state.fighters.p2.hp, DEFAULT_CONFIG.maxHp);

  state = createInitialState();
  state.fighters.p2.energy = 50;
  state.fighters.p1.x = 300;
  state.fighters.p2.x = 500;
  state = advance(state, { p2: { skill: true } }, 0.14);

  assert.equal(state.fighters.p1.lastHit.action, 'getsuga');
  assert.equal(state.fighters.p1.hp, DEFAULT_CONFIG.maxHp - ACTIONS.getsuga.damage);
});

test('HP 归零后结束回合，重新开始会重置状态和能量', () => {
  let state = putInLightRange(createInitialState());
  state.fighters.p2.hp = ACTIONS.heavy.damage;

  state = advance(state, { p1: { heavy: true } }, 0.15);
  assert.equal(state.round.status, 'over');
  assert.equal(state.round.winner, 'p1');
  assert.equal(state.fighters.p2.hp, 0);
  assert.equal(state.fighters.p2.state, 'ko');

  const restarted = restartGame();
  assert.equal(restarted.round.status, 'playing');
  assert.equal(restarted.round.winner, null);
  assert.equal(restarted.fighters.p1.hp, DEFAULT_CONFIG.maxHp);
  assert.equal(restarted.fighters.p2.hp, DEFAULT_CONFIG.maxHp);
  assert.equal(restarted.fighters.p1.energy, 30);
  assert.equal(restarted.fighters.p2.energy, 30);
});

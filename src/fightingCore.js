export const DEFAULT_CONFIG = Object.freeze({
  arenaWidth: 960,
  arenaHeight: 540,
  groundY: 420,
  fighterWidth: 48,
  fighterHeight: 96,
  moveSpeed: 290,
  airMoveSpeed: 210,
  jumpVelocity: -760,
  gravity: 2200,
  groundFriction: 0.82,
  airFriction: 0.94,
  maxHp: 160,
  maxEnergy: 100,
  dashSpeed: 690,
  dashDuration: 0.13,
  dashCooldown: 0.34,
  dashInvulnDuration: 0.055,
  comboWindow: 0.34,
  maxComboStep: 3,
  hitstopDuration: 0.045,
  guardRecoilDuration: 0.14,
  guardPushback: 145,
  attackEnergyGain: 3,
  hitEnergyGain: 9,
  hurtEnergyGain: 8,
  blockEnergyGain: 5
});

export const ACTIONS = Object.freeze({
  light1: freezeAction({
    name: 'light1',
    label: '一段斩',
    category: 'light',
    comboStep: 1,
    startup: 0.045,
    active: 0.075,
    recovery: 0.12,
    chainStart: 0.13,
    chainEnd: 0.23,
    damage: 7,
    guardDamage: 0,
    range: 52,
    hitboxHeight: 54,
    hitboxYOffset: 22,
    knockbackX: 155,
    knockbackY: -45,
    hitstun: 0.17
  }),
  light2: freezeAction({
    name: 'light2',
    label: '二段斩',
    category: 'light',
    comboStep: 2,
    startup: 0.055,
    active: 0.075,
    recovery: 0.15,
    chainStart: 0.14,
    chainEnd: 0.26,
    damage: 8,
    guardDamage: 1,
    range: 58,
    hitboxHeight: 56,
    hitboxYOffset: 20,
    knockbackX: 190,
    knockbackY: -55,
    hitstun: 0.19
  }),
  light3: freezeAction({
    name: 'light3',
    label: '终段斩',
    category: 'light',
    comboStep: 3,
    startup: 0.07,
    active: 0.085,
    recovery: 0.21,
    damage: 12,
    guardDamage: 2,
    range: 68,
    hitboxHeight: 62,
    hitboxYOffset: 18,
    knockbackX: 310,
    knockbackY: -125,
    hitstun: 0.27
  }),
  heavy: freezeAction({
    name: 'heavy',
    label: '重击',
    category: 'heavy',
    startup: 0.13,
    active: 0.095,
    recovery: 0.26,
    damage: 18,
    guardDamage: 4,
    range: 76,
    hitboxHeight: 66,
    hitboxYOffset: 16,
    knockbackX: 395,
    knockbackY: -105,
    hitstun: 0.34
  }),
  air: freezeAction({
    name: 'air',
    label: '空中斩',
    category: 'air',
    startup: 0.055,
    active: 0.105,
    recovery: 0.18,
    damage: 10,
    guardDamage: 1,
    range: 58,
    hitboxHeight: 56,
    hitboxYOffset: 28,
    knockbackX: 215,
    knockbackY: 45,
    hitstun: 0.22,
    airOnly: true
  }),
  rasengan: freezeAction({
    name: 'rasengan',
    label: '螺旋丸',
    category: 'skill',
    startup: 0.085,
    active: 0.13,
    recovery: 0.25,
    damage: 17,
    guardDamage: 3,
    range: 76,
    hitboxHeight: 62,
    hitboxYOffset: 18,
    knockbackX: 360,
    knockbackY: -95,
    hitstun: 0.3,
    cost: 25,
    moveSpeed: 430
  }),
  getsuga: freezeAction({
    name: 'getsuga',
    label: '月牙天冲',
    category: 'skill',
    startup: 0.12,
    active: 0.16,
    recovery: 0.29,
    damage: 16,
    guardDamage: 4,
    range: 168,
    hitboxHeight: 82,
    hitboxYOffset: 8,
    knockbackX: 430,
    knockbackY: -70,
    hitstun: 0.32,
    cost: 25
  }),
  special: freezeAction({
    name: 'special',
    label: '灵压爆发',
    category: 'special',
    startup: 0.16,
    active: 0.16,
    recovery: 0.35,
    damage: 28,
    guardDamage: 8,
    range: 138,
    hitboxHeight: 92,
    hitboxYOffset: 2,
    knockbackX: 540,
    knockbackY: -150,
    hitstun: 0.44,
    cost: 60,
    invuln: 0.09
  })
});

export function createInitialState(config = DEFAULT_CONFIG) {
  const merged = { ...DEFAULT_CONFIG, ...config };
  return {
    time: 0,
    hitstopTimer: 0,
    round: {
      status: 'playing',
      winner: null
    },
    fighters: {
      p1: createFighter('p1', 220, 1, merged),
      p2: createFighter('p2', merged.arenaWidth - 268, -1, merged)
    }
  };
}

export function restartGame(config = DEFAULT_CONFIG) {
  return createInitialState(config);
}

export function stepGame(state, rawInput = {}, deltaSeconds = 0, config = DEFAULT_CONFIG) {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  const dt = clamp(deltaSeconds, 0, 0.05);
  const next = cloneState(state);

  next.time += dt;

  if (next.hitstopTimer > 0) {
    next.hitstopTimer = Math.max(0, next.hitstopTimer - dt);
    updateStateLabels(next.fighters.p1);
    updateStateLabels(next.fighters.p2);
    return next;
  }

  if (next.round.status !== 'playing') {
    tickPassiveTimers(next.fighters.p1, dt);
    tickPassiveTimers(next.fighters.p2, dt);
    updateStateLabels(next.fighters.p1);
    updateStateLabels(next.fighters.p2);
    return next;
  }

  const input = normalizeInput(rawInput);
  updateFacing(next.fighters.p1, next.fighters.p2);
  beginQueuedActions(next.fighters.p1, input.p1, cfg);
  beginQueuedActions(next.fighters.p2, input.p2, cfg);
  updateFighter(next.fighters.p1, next.fighters.p2, input.p1, dt, cfg);
  updateFighter(next.fighters.p2, next.fighters.p1, input.p2, dt, cfg);
  preventOverlap(next.fighters.p1, next.fighters.p2, cfg);
  resolveAttacks(next, cfg);
  finishExpiredActions(next.fighters.p1, input.p1, cfg);
  finishExpiredActions(next.fighters.p2, input.p2, cfg);
  resolveRound(next);
  updateStateLabels(next.fighters.p1);
  updateStateLabels(next.fighters.p2);

  return next;
}

export function getActionDefinition(actionName) {
  return ACTIONS[actionName] ?? null;
}

export function getAttackBox(fighter) {
  const action = getActiveAction(fighter);
  if (!action) {
    return null;
  }

  const height = action.hitboxHeight;
  const y = fighter.y + action.hitboxYOffset;

  if (fighter.facing >= 0) {
    return {
      x: fighter.x + fighter.width,
      y,
      width: action.range,
      height
    };
  }

  return {
    x: fighter.x - action.range,
    y,
    width: action.range,
    height
  };
}

export function isAttackActive(fighter) {
  return Boolean(getActiveAction(fighter));
}

export function isGuardValid(defender, attacker) {
  if (!defender.guard || !defender.onGround || defender.hurtTimer > 0 || defender.action) {
    return false;
  }

  const attackerIsLeft = centerX(attacker) < centerX(defender);
  return attackerIsLeft ? defender.facing === -1 : defender.facing === 1;
}

function freezeAction(action) {
  return Object.freeze({
    total: action.startup + action.active + action.recovery,
    ...action
  });
}

function createFighter(id, x, facing, config) {
  return {
    id,
    x,
    y: config.groundY - config.fighterHeight,
    vx: 0,
    vy: 0,
    width: config.fighterWidth,
    height: config.fighterHeight,
    hp: config.maxHp,
    energy: 30,
    facing,
    onGround: true,
    state: 'idle',
    guard: false,
    action: null,
    queuedLight: false,
    comboStep: 0,
    comboTimer: 0,
    hurtTimer: 0,
    guardRecoilTimer: 0,
    dashTimer: 0,
    dashCooldownTimer: 0,
    invulnTimer: 0,
    lastHit: null
  };
}

function beginQueuedActions(fighter, input, config) {
  tickCommandQueue(fighter, input);

  if (!canAcceptNewAction(fighter)) {
    return;
  }

  if (input.skill && input.guard && fighter.energy >= ACTIONS.special.cost) {
    startAction(fighter, ACTIONS.special, config);
    return;
  }

  const skillAction = getSkillAction(fighter);
  if (input.skill && fighter.energy >= skillAction.cost) {
    startAction(fighter, skillAction, config);
    return;
  }

  if (input.heavy) {
    startAction(fighter, fighter.onGround ? ACTIONS.heavy : ACTIONS.air, config);
    return;
  }

  if (input.light) {
    startAction(fighter, fighter.onGround ? getNextLightAction(fighter, config) : ACTIONS.air, config);
  }
}

function tickCommandQueue(fighter, input) {
  if (!fighter.action || fighter.action.category !== 'light' || !input.light) {
    return;
  }

  const action = getActionDefinition(fighter.action.name);
  if (
    fighter.comboStep < 3 &&
    fighter.action.elapsed >= action.chainStart &&
    fighter.action.elapsed <= action.chainEnd
  ) {
    fighter.queuedLight = true;
  }
}

function updateFighter(fighter, opponent, input, dt, config) {
  tickPassiveTimers(fighter, dt);

  if (fighter.hp <= 0) {
    fighter.guard = false;
    fighter.vx = 0;
    fighter.vy = 0;
    return;
  }

  const isLocked = isControlLocked(fighter);
  fighter.guard = Boolean(input.guard && fighter.onGround && !isLocked && !input.left && !input.right);

  if (!isLocked && input.dash && fighter.dashCooldownTimer <= 0) {
    startDash(fighter, config);
  }

  if (!isLocked && input.jump && fighter.onGround && !fighter.guard) {
    fighter.vy = config.jumpVelocity;
    fighter.onGround = false;
    fighter.guard = false;
  }

  applyMovement(fighter, input, dt, config);
  advanceAction(fighter, dt, config);
  clampToStage(fighter, config);
}

function applyMovement(fighter, input, dt, config) {
  const action = fighter.action ? getActionDefinition(fighter.action.name) : null;

  if (fighter.dashTimer > 0) {
    fighter.vx = fighter.facing * config.dashSpeed;
  } else if (fighter.hurtTimer > 0 || fighter.guardRecoilTimer > 0) {
    const friction = fighter.onGround ? config.groundFriction : config.airFriction;
    fighter.vx *= friction;
  } else if (action) {
    fighter.vx = action.moveSpeed ? fighter.facing * action.moveSpeed : 0;
  } else if (fighter.guard) {
    fighter.vx = 0;
  } else {
    const axis = Number(input.right) - Number(input.left);
    const speed = fighter.onGround ? config.moveSpeed : config.airMoveSpeed;
    fighter.vx = axis * speed;
  }

  fighter.x += fighter.vx * dt;
  applyGravity(fighter, dt, config);
}

function applyGravity(fighter, dt, config) {
  if (!fighter.onGround || fighter.vy < 0) {
    fighter.vy += config.gravity * dt;
    fighter.y += fighter.vy * dt;

    if (fighter.y + fighter.height >= config.groundY) {
      fighter.y = config.groundY - fighter.height;
      fighter.vy = 0;
      fighter.onGround = true;
    }
  }
}

function advanceAction(fighter, dt, config) {
  if (!fighter.action) {
    return;
  }

  fighter.action.elapsed += dt;
  const action = getActionDefinition(fighter.action.name);

  if (action.invuln && fighter.action.elapsed <= action.invuln) {
    fighter.invulnTimer = Math.max(fighter.invulnTimer, action.invuln - fighter.action.elapsed);
  }

  if (action.airOnly && fighter.onGround && fighter.action.elapsed > action.startup) {
    fighter.action.elapsed = action.total;
  }
}

function finishExpiredActions(fighter, input, config) {
  if (!fighter.action) {
    return;
  }

  const action = getActionDefinition(fighter.action.name);
  if (fighter.action.elapsed < action.total) {
    return;
  }

  const shouldChain = fighter.queuedLight && fighter.comboStep < config.maxComboStep && fighter.onGround;
  fighter.action = null;
  fighter.queuedLight = false;
  fighter.comboTimer = fighter.comboStep > 0 ? config.comboWindow : 0;

  if (shouldChain) {
    startAction(fighter, getNextLightAction(fighter, config), config);
  }
}

function startAction(fighter, action, config) {
  if (action.airOnly && fighter.onGround) {
    return false;
  }

  if (action.cost) {
    if (fighter.energy < action.cost) {
      return false;
    }

    fighter.energy -= action.cost;
  } else {
    gainEnergy(fighter, config.attackEnergyGain, config);
  }

  fighter.guard = false;
  fighter.action = {
    name: action.name,
    category: action.category,
    elapsed: 0,
    hasHit: false
  };

  if (action.category === 'light') {
    fighter.comboStep = action.comboStep;
    fighter.comboTimer = 0;
  } else {
    fighter.comboStep = 0;
    fighter.comboTimer = 0;
  }

  return true;
}

function startDash(fighter, config) {
  fighter.guard = false;
  fighter.action = null;
  fighter.queuedLight = false;
  fighter.dashTimer = config.dashDuration;
  fighter.dashCooldownTimer = config.dashCooldown;
  fighter.invulnTimer = Math.max(fighter.invulnTimer, config.dashInvulnDuration);
}

function getNextLightAction(fighter, config) {
  const nextStep = fighter.comboTimer > 0 && fighter.comboStep > 0
    ? Math.min(fighter.comboStep + 1, config.maxComboStep)
    : 1;
  return ACTIONS[`light${nextStep}`];
}

function getSkillAction(fighter) {
  return fighter.id === 'p1' ? ACTIONS.rasengan : ACTIONS.getsuga;
}

function resolveAttacks(state, config) {
  resolveAttack(state, state.fighters.p1, state.fighters.p2, config);
  resolveAttack(state, state.fighters.p2, state.fighters.p1, config);
}

function resolveAttack(state, attacker, defender, config) {
  const action = getActiveAction(attacker);
  if (!action || attacker.action.hasHit || defender.hp <= 0 || defender.invulnTimer > 0) {
    return;
  }

  if (!rectsOverlap(getAttackBox(attacker), defender)) {
    return;
  }

  const guarded = isGuardValid(defender, attacker);
  attacker.action.hasHit = true;
  applyHit(state, attacker, defender, action, guarded, config);
}

function applyHit(state, attacker, defender, action, guarded, config) {
  const direction = attacker.facing >= 0 ? 1 : -1;
  const damage = guarded ? action.guardDamage : action.damage;

  defender.hp = Math.max(0, defender.hp - damage);
  defender.lastHit = {
    by: attacker.id,
    action: action.name,
    guarded,
    damage
  };

  gainEnergy(attacker, config.hitEnergyGain, config);

  if (guarded) {
    gainEnergy(defender, config.blockEnergyGain, config);
    defender.guardRecoilTimer = config.guardRecoilDuration;
    defender.vx = direction * config.guardPushback;
  } else {
    gainEnergy(defender, config.hurtEnergyGain, config);
    defender.guard = false;
    defender.hurtTimer = action.hitstun;
    defender.vx = direction * action.knockbackX;
    defender.vy = action.knockbackY;
    defender.onGround = false;
  }

  state.hitstopTimer = Math.max(state.hitstopTimer, config.hitstopDuration);
}

function resolveRound(state) {
  const { p1, p2 } = state.fighters;

  if (p1.hp > 0 && p2.hp > 0) {
    return;
  }

  state.round.status = 'over';
  p1.state = p1.hp <= 0 ? 'ko' : p1.state;
  p2.state = p2.hp <= 0 ? 'ko' : p2.state;

  if (p1.hp <= 0 && p2.hp <= 0) {
    state.round.winner = 'draw';
  } else {
    state.round.winner = p1.hp > 0 ? 'p1' : 'p2';
  }
}

function tickPassiveTimers(fighter, dt) {
  fighter.comboTimer = Math.max(0, fighter.comboTimer - dt);
  fighter.hurtTimer = Math.max(0, fighter.hurtTimer - dt);
  fighter.guardRecoilTimer = Math.max(0, fighter.guardRecoilTimer - dt);
  fighter.dashTimer = Math.max(0, fighter.dashTimer - dt);
  fighter.dashCooldownTimer = Math.max(0, fighter.dashCooldownTimer - dt);
  fighter.invulnTimer = Math.max(0, fighter.invulnTimer - dt);
}

function canAcceptNewAction(fighter) {
  return (
    fighter.hp > 0 &&
    !fighter.action &&
    fighter.hurtTimer <= 0 &&
    fighter.guardRecoilTimer <= 0 &&
    fighter.dashTimer <= 0
  );
}

function isControlLocked(fighter) {
  return (
    fighter.action ||
    fighter.hurtTimer > 0 ||
    fighter.guardRecoilTimer > 0 ||
    fighter.dashTimer > 0 ||
    fighter.hp <= 0
  );
}

function updateFacing(p1, p2) {
  if (canTurn(p1)) {
    p1.facing = centerX(p1) <= centerX(p2) ? 1 : -1;
  }

  if (canTurn(p2)) {
    p2.facing = centerX(p2) <= centerX(p1) ? 1 : -1;
  }
}

function canTurn(fighter) {
  return (
    !fighter.guard &&
    !fighter.action &&
    fighter.hurtTimer <= 0 &&
    fighter.guardRecoilTimer <= 0 &&
    fighter.dashTimer <= 0
  );
}

function preventOverlap(p1, p2, config) {
  if (!rectsOverlap(p1, p2)) {
    return;
  }

  const p1Center = centerX(p1);
  const p2Center = centerX(p2);
  const overlap = (p1.width + p2.width) / 2 - Math.abs(p1Center - p2Center);
  const push = overlap / 2;

  if (p1Center <= p2Center) {
    p1.x = clamp(p1.x - push, 0, config.arenaWidth - p1.width);
    p2.x = clamp(p2.x + push, 0, config.arenaWidth - p2.width);
  } else {
    p1.x = clamp(p1.x + push, 0, config.arenaWidth - p1.width);
    p2.x = clamp(p2.x - push, 0, config.arenaWidth - p2.width);
  }
}

function clampToStage(fighter, config) {
  fighter.x = clamp(fighter.x, 0, config.arenaWidth - fighter.width);
  fighter.y = Math.min(fighter.y, config.groundY - fighter.height);
}

function getActiveAction(fighter) {
  if (!fighter.action) {
    return null;
  }

  const action = getActionDefinition(fighter.action.name);
  const elapsed = fighter.action.elapsed;
  return elapsed >= action.startup && elapsed <= action.startup + action.active ? action : null;
}

function gainEnergy(fighter, amount, config) {
  fighter.energy = clamp(fighter.energy + amount, 0, config.maxEnergy);
}

function updateStateLabels(fighter) {
  if (fighter.hp <= 0) {
    fighter.state = 'ko';
  } else if (fighter.hurtTimer > 0) {
    fighter.state = 'hurt';
  } else if (fighter.dashTimer > 0) {
    fighter.state = 'dashing';
  } else if (fighter.action) {
    fighter.state = 'attacking';
  } else if (fighter.guard || fighter.guardRecoilTimer > 0) {
    fighter.state = 'guarding';
  } else if (!fighter.onGround) {
    fighter.state = 'jumping';
  } else if (Math.abs(fighter.vx) > 1) {
    fighter.state = 'moving';
  } else {
    fighter.state = 'idle';
  }
}

function normalizeInput(input) {
  return {
    p1: normalizeFighterInput(input.p1),
    p2: normalizeFighterInput(input.p2)
  };
}

function normalizeFighterInput(input = {}) {
  return {
    left: Boolean(input.left),
    right: Boolean(input.right),
    jump: Boolean(input.jump),
    guard: Boolean(input.guard),
    light: Boolean(input.light || input.attack),
    heavy: Boolean(input.heavy),
    skill: Boolean(input.skill),
    dash: Boolean(input.dash)
  };
}

function cloneState(state) {
  return {
    time: state.time,
    hitstopTimer: state.hitstopTimer ?? 0,
    round: { ...state.round },
    fighters: {
      p1: cloneFighter(state.fighters.p1),
      p2: cloneFighter(state.fighters.p2)
    }
  };
}

function cloneFighter(fighter) {
  return {
    ...fighter,
    action: fighter.action ? { ...fighter.action } : null,
    lastHit: fighter.lastHit ? { ...fighter.lastHit } : null
  };
}

function rectsOverlap(a, b) {
  return (
    a &&
    b &&
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function centerX(rect) {
  return rect.x + rect.width / 2;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

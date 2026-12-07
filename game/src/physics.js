// physics.js — movement, ball flight and collisions for Neon Street Cup.
// The court is walled (street soccer): the ball bounces off the boards,
// only the goal mouths let it through into the net.
export const PITCH = { x: 70, y: 150, w: 1140, h: 500 };
export const GOAL = { half: 78, depth: 26 };
export const BALL_R = 9;

export function goalCenterY() { return PITCH.y + PITCH.h / 2; }
export function goalTop() { return goalCenterY() - GOAL.half; }
export function goalBottom() { return goalCenterY() + GOAL.half; }

export function clamp(v, min, max) { return v < min ? min : v > max ? max : v; }
export function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
export function angleTo(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); }

export function makeBall() {
  return {
    x: PITCH.x + PITCH.w / 2, y: goalCenterY(), z: 0,
    vx: 0, vy: 0, vz: 0,
    owner: null, // player object holding the ball, or null when loose
    lastTouch: null, // team id of the last player to touch it
    target: null, // {x, y} a pass is travelling to, for receivers
    shotPower: 0,
    spin: 0,
  };
}

export function makePlayer(teamId, def, x, y) {
  return {
    team: teamId,
    num: def.num, name: def.name, role: def.role,
    x, y, vx: 0, vy: 0,
    homeX: x, homeY: y,
    speed: def.role === 'FW' ? 245 : def.role === 'MF' ? 235 : def.role === 'DF' ? 225 : 215,
    stamina: 100,
    sprinting: false,
    facing: teamId === 0 ? 0 : Math.PI,
    kickCd: 0,
    tackleCd: 0,
    dive: 0, // keeper dive timer, >0 while diving
    diveDir: 0,
    celebrate: 0,
    controlled: false,
    receiveTarget: null,
    frozen: false,
  };
}

// Move a player toward (tx, ty) at a fraction of top speed. Returns true on arrival.
export function steerPlayer(p, tx, ty, speedMul, dt) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { p.vx *= 0.8; p.vy *= 0.8; return true; }
  const sp = p.speed * speedMul;
  p.vx = (dx / d) * sp;
  p.vy = (dy / d) * sp;
  p.facing = Math.atan2(dy, dx);
  return false;
}

export function stepPlayer(p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.vx *= 0.86;
  p.vy *= 0.86;
  p.x = clamp(p.x, PITCH.x - 8, PITCH.x + PITCH.w + 8);
  p.y = clamp(p.y, PITCH.y - 8, PITCH.y + PITCH.h + 8);
  if (p.kickCd > 0) p.kickCd -= dt;
  if (p.tackleCd > 0) p.tackleCd -= dt;
  if (p.dive > 0) p.dive -= dt;
  if (p.celebrate > 0) p.celebrate -= dt;
}

// Soft separation so players never stack on one spot.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i], b = players[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 26;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}

// Advance a loose ball: friction, wall bounces, goal detection.
// Returns 'goal-left' | 'goal-right' | null.
export function stepBall(ball, dt) {
  if (ball.owner) {
    ball.x = ball.owner.x + Math.cos(ball.owner.facing) * 20;
    ball.y = ball.owner.y + Math.sin(ball.owner.facing) * 20;
    ball.z = 0;
    ball.vx = 0; ball.vy = 0; ball.vz = 0;
    return null;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) {
    ball.vz -= 900 * dt; // gravity pulls a chipped ball back down
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; ball.vx *= 0.72; ball.vy *= 0.72; }
  }
  const fr = ball.z > 0 ? 0.995 : 0.94; // air drag vs rolling friction
  ball.vx *= Math.pow(fr, dt * 60);
  ball.vy *= Math.pow(fr, dt * 60);
  if (Math.hypot(ball.vx, ball.vy) < 6) { ball.vx = 0; ball.vy = 0; }

  const left = PITCH.x, right = PITCH.x + PITCH.w;
  const top = PITCH.y, bottom = PITCH.y + PITCH.h;
  // Goal mouths: the ball may cross the line into the net.
  if (ball.x - BALL_R <= left && ball.y > goalTop() && ball.y < goalBottom() && ball.vx < 0) {
    if (ball.x <= left - GOAL.depth) return 'goal-left';
  } else if (ball.x - BALL_R <= left) {
    ball.x = left + BALL_R; ball.vx = Math.abs(ball.vx) * 0.62;
  }
  if (ball.x + BALL_R >= right && ball.y > goalTop() && ball.y < goalBottom() && ball.vx > 0) {
    if (ball.x >= right + GOAL.depth) return 'goal-right';
  } else if (ball.x + BALL_R >= right) {
    ball.x = right - BALL_R; ball.vx = -Math.abs(ball.vx) * 0.62;
  }
  if (ball.y - BALL_R <= top) { ball.y = top + BALL_R; ball.vy = Math.abs(ball.vy) * 0.62; }
  if (ball.y + BALL_R >= bottom) { ball.y = bottom - BALL_R; ball.vy = -Math.abs(ball.vy) * 0.62; }
  return null;
}

// Where a moving ball will be after `t` seconds (for receivers and keepers).
export function ballFuture(ball, t) {
  if (ball.owner) return { x: ball.x, y: ball.y };
  return { x: ball.x + ball.vx * t, y: ball.y + ball.vy * t };
}

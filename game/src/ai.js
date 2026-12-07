// ai.js — brains for the nine players the user is not controlling.
// Teammates support the carrier, opponents press and mark, keepers guard
// their line. Difficulty scales speed, error and keeper reflexes.
import { PITCH, goalCenterY, dist, angleTo, steerPlayer, ballFuture, clamp } from './physics.js';

function teamPlayers(players, team) { return players.filter((p) => p.team === team); }

function nearestTo(players, x, y) {
  let best = null, bd = Infinity;
  for (const p of players) {
    const d = dist(p.x, p.y, x, y);
    if (d < bd) { bd = d; best = p; }
  }
  return { p: best, d: bd };
}

function ownGoalX(team, attackDir) {
  // attackDir +1: team attacks right, defends left.
  return attackDir > 0 ? PITCH.x : PITCH.x + PITCH.w;
}
function oppGoalX(team, attackDir) {
  return attackDir > 0 ? PITCH.x + PITCH.w : PITCH.x;
}

export function decideKeeper(p, match, dt) {
  const ball = match.ball;
  const gx = ownGoalX(p.team, match.attackDir[p.team]);
  const lineX = gx + (match.attackDir[p.team] > 0 ? 26 : -26);
  const bp = ballFuture(ball, 0.25);
  // Guard the line between the ball and the centre of the goal.
  const t = clamp((bp.x - gx) / PITCH.w, 0, 1);
  const guardY = goalCenterY() + (bp.y - goalCenterY()) * (0.35 + 0.45 * t);
  const guardX = lineX + (bp.x - gx) * 0.06;
  if (p.dive > 0) {
    p.x += Math.cos(p.diveDir) * 620 * dt;
    p.y += Math.sin(p.diveDir) * 620 * dt;
    return;
  }
  // Dive at a fast incoming shot.
  if (!ball.owner && Math.hypot(ball.vx, ball.vy) > 520) {
    const toGoal = ball.vx * (gx - ball.x) > 0;
    const willBeClose = Math.abs(bp.y - goalCenterY()) < 130 && Math.abs(ball.x - gx) < 260;
    if (toGoal && willBeClose && match.rng.chance(match.difficulty.keeperSkill)) {
      p.dive = 0.45;
      p.diveDir = angleTo(p.x, p.y, ball.x + ball.vx * 0.3, ball.y + ball.vy * 0.3);
      return;
    }
  }
  steerPlayer(p, guardX, guardY, 0.9, dt);
}

// One AI outfield player, per tick. `controlled` is the user-controlled
// player of the same team (null when this team is fully AI).
export function decideOutfield(p, match, dt) {
  const { ball, players, rng } = match;
  const myTeam = teamPlayers(players, p.team);
  const oppTeam = teamPlayers(players, 1 - p.team);
  const attackDir = match.attackDir[p.team];
  const ogx = oppGoalX(p.team, attackDir);
  const hasBall = ball.owner && ball.owner.team === p.team;
  const iHaveIt = ball.owner === p;
  const carrier = ball.owner;

  if (iHaveIt) {
    // Dribble at the goal; shoot when close, pass when crowded.
    const dGoal = dist(p.x, p.y, ogx, goalCenterY());
    const nearestOpp = nearestTo(oppTeam, p.x, p.y);
    const crowded = nearestOpp.d < 70;
    if (dGoal < 300 && match.rng.chance(0.05 + (300 - dGoal) / 900)) {
      match.tryShoot(p, 0.55 + rng.range(0, 0.4));
      return;
    }
    if (crowded && rng.chance(0.06)) { match.tryPass(p); return; }
    const aimY = goalCenterY() + Math.sin(match.time * 0.7 + p.num) * 60;
    steerPlayer(p, ogx, aimY, 1.0, dt);
    // Sidestep the nearest presser.
    if (nearestOpp.d < 55) {
      p.x += Math.cos(angleTo(nearestOpp.p.x, nearestOpp.p.y, p.x, p.y)) * 60 * dt;
      p.y += Math.sin(angleTo(nearestOpp.p.x, nearestOpp.p.y, p.x, p.y)) * 60 * dt;
    }
    return;
  }

  if (hasBall) {
    // Support run: spread wide, offer a lane, or chase a loose pass.
    if (ball.target && p.receiveTarget === p) {
      steerPlayer(p, ball.target.x, ball.target.y, 1.05, dt);
      return;
    }
    const lane = p.role === 'FW' ? 0.72 : p.role === 'MF' ? 0.5 : 0.3;
    const tx = PITCH.x + PITCH.w * (attackDir > 0 ? lane : 1 - lane) + (ball.x - (PITCH.x + PITCH.w / 2)) * 0.25;
    const spread = p.homeY + (ball.y - goalCenterY()) * 0.35;
    steerPlayer(p, tx, clamp(spread, PITCH.y + 30, PITCH.y + PITCH.h - 30), 0.85, dt);
    return;
  }

  // We do not have the ball.
  if (!ball.owner) {
    // Loose ball: the closest two chase it, the rest hold shape.
    const mine = nearestTo(myTeam.filter((q) => q.role !== 'GK'), ball.x, ball.y);
    const bp = ballFuture(ball, 0.3);
    if (mine.p === p) { steerPlayer(p, bp.x, bp.y, 1.05, dt); return; }
    steerPlayer(p, p.homeX + (ball.x - (PITCH.x + PITCH.w / 2)) * 0.2,
      p.homeY + (ball.y - goalCenterY()) * 0.25, 0.8, dt);
    return;
  }

  // Opponent has it: press with the nearest, contain with the second.
  const pressers = myTeam.filter((q) => q.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, carrier.x, carrier.y) - dist(b.x, b.y, carrier.x, carrier.y));
  if (pressers[0] === p) {
    steerPlayer(p, carrier.x, carrier.y, 1.02, dt);
    if (dist(p.x, p.y, carrier.x, carrier.y) < 30 && p.tackleCd <= 0) match.tryTackle(p, carrier);
    return;
  }
  if (pressers[1] === p) {
    const mx = carrier.x + (ownGoalX(p.team, attackDir) - carrier.x) * 0.35;
    const my = carrier.y + (goalCenterY() - carrier.y) * 0.35;
    steerPlayer(p, mx, my, 0.95, dt);
    return;
  }
  // Everyone else: goal-side of their mark, shifted toward the ball.
  steerPlayer(p, p.homeX + (ball.x - (PITCH.x + PITCH.w / 2)) * 0.3,
    p.homeY + (ball.y - goalCenterY()) * 0.3, 0.8, dt);
}

// Pick the best pass target for `from`: a teammate ahead in the aim
// direction, weighted by openness and forward progress.
export function choosePassTarget(from, players, aimX, aimY, attackDir) {
  const mates = players.filter((p) => p.team === from.team && p !== from && p.role !== 'GK');
  if (!mates.length) return null;
  const aimAng = Math.atan2(aimY - from.y, aimX - from.x);
  let best = null, bestScore = -Infinity;
  for (const m of mates) {
    const d = dist(from.x, from.y, m.x, m.y);
    const ang = Math.atan2(m.y - from.y, m.x - from.x);
    let diff = Math.abs(ang - aimAng);
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    const openness = 1 - Math.min(1, nearestOppDist(m, players) / 160);
    const forward = (m.x - from.x) * attackDir;
    const score = -diff * 2.2 + openness * 1.4 + forward / 500 - d / 900;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

function nearestOppDist(m, players) {
  let bd = Infinity;
  for (const p of players) {
    if (p.team === m.team) continue;
    bd = Math.min(bd, dist(m.x, m.y, p.x, p.y));
  }
  return bd;
}

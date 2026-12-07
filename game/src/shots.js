// shots.js — deterministic staged frames for the entry screenshots.
// Each scene builds a frozen moment of a real match from the game's own
// state (positions, score, clock, particles) so the screenshots are true
// renders of the game code, reproducible from a seed.
import { PITCH, goalCenterY } from './physics.js';
import { TEAMS } from './teams.js';

function player(match, team, role) {
  return match.players.find((p) => p.team === team && p.role === role);
}
function playerByNum(match, team, num) {
  return match.players.find((p) => p.team === team && p.num === num);
}
function place(p, x, y, facing) {
  p.x = x; p.y = y; p.vx = 0; p.vy = 0;
  if (facing !== undefined) p.facing = facing;
}

export function buildShotScene(match, name) {
  const cx = PITCH.x + PITCH.w / 2;
  const cy = goalCenterY();
  match.time = 12.5;
  match.crowd = 0.7;

  if (name === 'kickoff') {
    match.phase = 'play';
    match.half = 1;
    match.clock = 0;
    match.score = [0, 0];
    match.attackDir = [1, -1];
    match.resetKickoff(0);
    match.controlled = player(match, 0, 'MF');
    match.showBanner('KICK OFF!', 'Neon Vipers vs Ember Wolves', '#e8ff47', 2.2);
    match.banner.t = 0.4;
    return;
  }

  if (name === 'attack') {
    match.phase = 'play';
    match.half = 2;
    match.clock = 63 * 60 + 12;
    match.score = [1, 1];
    match.attackDir = [1, -1];
    match.resetKickoff(0);
    const fw = playerByNum(match, 0, 10); // Nadia
    const mf = playerByNum(match, 0, 9); // Dimas
    const df1 = playerByNum(match, 1, 3);
    const df2 = playerByNum(match, 1, 5);
    const fw1 = playerByNum(match, 1, 11); // Fajar
    const mf1 = playerByNum(match, 1, 8); // Laras
    const gk = player(match, 1, 'GK');
    const winger = playerByNum(match, 0, 7);
    place(fw, 985, 372, -0.25);
    place(mf, 880, 470, -0.4);
    place(winger, 900, 250, 0.3);
    place(df1, 1035, 320, Math.PI);
    place(df2, 1020, 450, Math.PI);
    place(fw1, 1060, 250, Math.PI);
    place(mf1, 930, 540, Math.PI);
    place(gk, 1180, 385, Math.PI);
    match.ball.owner = fw;
    match.ball.lastTouch = 0;
    match.ball.x = fw.x + Math.cos(fw.facing) * 20;
    match.ball.y = fw.y + Math.sin(fw.facing) * 20;
    match.controlled = fw;
    match.charging = true;
    match.charge = 0.72;
    match.stats.shots = [7, 5];
    match.stats.onTarget = [4, 3];
    match.stats.passes = [24, 21];
    match.stats.passesOk = [20, 17];
    match.stats.possession = [1500, 1300];
    match.events = [
      { clock: "58'", text: 'GOAL — Fajar (WOL)' },
      { clock: "41'", text: 'GOAL — Nadia (VIP)' },
    ];
    return;
  }

  if (name === 'goal') {
    match.phase = 'goal';
    match.phaseT = 0.9;
    match.half = 2;
    match.clock = 78 * 60 + 41;
    match.score = [2, 1];
    match.attackDir = [1, -1];
    match.resetKickoff(0);
    const scorer = playerByNum(match, 0, 10);
    const mf = playerByNum(match, 0, 9);
    const gk = player(match, 1, 'GK');
    place(scorer, 1090, 360, 0);
    place(mf, 990, 460, -0.5);
    place(gk, 1196, 430, Math.PI);
    scorer.celebrate = 2.4;
    match.ball.owner = null;
    match.ball.x = PITCH.x + PITCH.w + 14;
    match.ball.y = cy - 18;
    match.ball.z = 0;
    match.ball.vx = 0; match.ball.vy = 0;
    match.stats.shots = [11, 8];
    match.stats.onTarget = [7, 4];
    match.stats.scorers = { Nadia: 2, Fajar: 1 };
    match.showBanner('GOAL!', 'Nadia scores for NEON VIPERS', TEAMS[0].primary, 2.6);
    match.banner.t = 0.9;
    match.burstConfetti(1000, 330, 130);
    for (let i = 0; i < 36; i++) match.updateParticles(0.016);
    match.events = [
      { clock: "78'", text: 'GOAL — Nadia (VIP)' },
      { clock: "58'", text: 'GOAL — Fajar (WOL)' },
      { clock: "41'", text: 'GOAL — Nadia (VIP)' },
    ];
    return;
  }

  if (name === 'fulltime') {
    match.phase = 'fulltime';
    match.half = 2;
    match.clock = 120;
    match.score = [3, 2];
    match.winner = 0;
    match.attackDir = [1, -1];
    match.resetKickoff(0);
    const scorer = playerByNum(match, 0, 10);
    place(scorer, 700, 480, -Math.PI / 2);
    scorer.celebrate = 2.4;
    match.stats.shots = [14, 9];
    match.stats.onTarget = [8, 5];
    match.stats.passes = [42, 38];
    match.stats.passesOk = [36, 29];
    match.stats.tackles = [11, 13];
    match.stats.saves = [3, 5];
    match.stats.possession = [2500, 2100];
    match.stats.scorers = { Nadia: 2, Fajar: 1, Dimas: 1, Laras: 1 };
    match.burstConfetti(640, 180, 160);
    for (let i = 0; i < 40; i++) match.updateParticles(0.016);
    return;
  }

  throw new Error(`unknown shot scene: ${name}`);
}

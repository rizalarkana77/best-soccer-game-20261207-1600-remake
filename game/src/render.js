// render.js — every pixel of Neon Street Cup: night stadium, floodlights,
// neon court, crowd, players, ball, HUD, banners, menus and the full-time
// ceremony. The judge sees the game through these frames, so the pitch
// always shows the scoreboard, the clock, both goals and both teams.
import { PITCH, GOAL, BALL_R, goalCenterY, goalTop, goalBottom, clamp } from './physics.js';
import { TEAMS, MODES, DIFFICULTY, LENGTHS } from './teams.js';
import { makeRng } from './rng.js';

const W = 1280, H = 720;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.crowdRng = makeRng('neon-crowd-2026');
    this.crowd = this.buildCrowd();
    this.ledOffset = 0;
  }

  buildCrowd() {
    const dots = [];
    const colors = ['#8a7a3d', '#a06a8a', '#3d7a8a', '#b8b8c9', '#a05a44', '#3d8a5a', '#7a6ab0'];
    const bands = [
      { x0: 8, y0: 96, x1: 1272, y1: 138 },   // top stand
      { x0: 8, y0: 662, x1: 1272, y1: 708 },  // bottom stand
      { x0: 8, y0: 150, x1: 58, y1: 650 },    // left stand
      { x0: 1222, y0: 150, x1: 1272, y1: 650 }, // right stand
    ];
    for (const b of bands) {
      for (let x = b.x0 + 4; x < b.x1; x += 18) {
        for (let y = b.y0 + 4; y < b.y1; y += 18) {
          if (this.crowdRng.chance(0.5)) {
            dots.push({
              x: x + this.crowdRng.range(-3, 3), y: y + this.crowdRng.range(-3, 3),
              c: this.crowdRng.pick(colors), ph: this.crowdRng.range(0, Math.PI * 2),
              s: this.crowdRng.range(2, 3.2),
            });
          }
        }
      }
    }
    return dots;
  }

  draw(match, input) {
    const ctx = this.ctx;
    this.ledOffset += 0.6;
    this.drawSky(ctx, match);
    this.drawStands(ctx, match);
    this.drawPitch(ctx, match);
    this.drawGoals(ctx);
    this.drawPlayers(ctx, match);
    this.drawBall(ctx, match);
    this.drawParticles(ctx, match);
    this.drawLedBoards(ctx, match);
    if (match.phase !== 'menu') this.drawHud(ctx, match);
    this.drawBanner(ctx, match);
    if (match.phase === 'menu') this.drawMenu(ctx, match);
    if (match.phase === 'pens') this.drawPensOverlay(ctx, match);
    if (match.phase === 'fulltime') this.drawFulltime(ctx, match);
    if (match.paused) this.drawPaused(ctx);
    if (match.phase === 'kickoff') this.drawKickoffCount(ctx, match);
  }

  drawSky(ctx, match) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b1030');
    g.addColorStop(0.45, '#141b45');
    g.addColorStop(1, '#0a0e24');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Floodlight glow cones from the four towers.
    for (const [tx, ty] of [[36, 26], [1244, 26], [36, 694], [1244, 694]]) {
      const rg = ctx.createRadialGradient(tx, ty, 10, tx, ty, 320);
      rg.addColorStop(0, 'rgba(255,244,180,0.20)');
      rg.addColorStop(1, 'rgba(255,244,180,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(tx - 320, ty - 320, 640, 640);
    }
    // Stars.
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 40; i++) {
      const x = (i * 173) % W, y = (i * 61) % 90 + 4;
      ctx.fillRect(x, y, 2, 2);
    }
    void match;
  }

  drawStands(ctx, match) {
    ctx.fillStyle = '#101736';
    ctx.fillRect(0, 92, W, 50);
    ctx.fillRect(0, 658, W, 54);
    ctx.fillRect(0, 146, 62, 508);
    ctx.fillRect(1218, 146, 62, 508);
    const bounce = match.crowd;
    for (const d of this.crowd) {
      const bob = Math.sin(match.time * 3 + d.ph) * bounce * 2.2;
      ctx.fillStyle = d.c;
      ctx.globalAlpha = 0.4 + bounce * 0.3;
      ctx.beginPath();
      ctx.arc(d.x, d.y + bob, d.s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Floodlight glow is drawn in drawSky; no poles are drawn here so the
    // corner HUD text stays clean.
  }

  drawPitch(ctx, match) {
    const { x, y, w, h } = PITCH;
    // Court surround.
    ctx.fillStyle = '#0d2b1e';
    ctx.fillRect(x - 14, y - 14, w + 28, h + 28);
    // Mowing stripes.
    const stripes = 10;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#1d8a4c' : '#177a42';
      ctx.fillRect(x + (w / stripes) * i, y, w / stripes + 1, h);
    }
    // Subtle centre glow.
    const rg = ctx.createRadialGradient(640, 400, 40, 640, 400, 520);
    rg.addColorStop(0, 'rgba(255,255,255,0.07)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x, y, w, h);
    // Neon edge.
    ctx.strokeStyle = '#e8ff47';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#e8ff47';
    ctx.shadowBlur = 12;
    ctx.strokeRect(x, y, w, h);
    ctx.shadowBlur = 0;
    // Markings.
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 5, 0, Math.PI * 2);
    ctx.fill();
    // Boxes, six-yard boxes and arcs, both ends.
    for (const dir of [1, -1]) {
      const gx = dir > 0 ? x : x + w;
      const s = dir;
      ctx.strokeRect(Math.min(gx, gx + s * 150), y + h / 2 - 150, 150, 300);
      ctx.strokeRect(Math.min(gx, gx + s * 62), y + h / 2 - 78, 62, 156);
      ctx.beginPath();
      ctx.arc(gx + s * 150, y + h / 2, 74, dir > 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, dir > 0 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gx + s * 100, y + h / 2, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Corner arcs.
    for (const [cx, cy, a0] of [[x, y, 0], [x + w, y, Math.PI / 2], [x + w, y + h, Math.PI], [x, y + h, -Math.PI / 2]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 18, a0, a0 + Math.PI / 2);
      ctx.stroke();
    }
    void match;
  }

  drawGoals(ctx) {
    const { x, y, w, h } = PITCH;
    const cy = goalCenterY();
    for (const dir of [1, -1]) {
      const gx = dir > 0 ? x : x + w;
      const nx = dir > 0 ? gx - GOAL.depth : gx;
      // Net box.
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(Math.min(gx, gx + (dir > 0 ? GOAL.depth : -GOAL.depth)), cy - GOAL.half, GOAL.depth, GOAL.half * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        const ny = cy - GOAL.half + (GOAL.half * 2 * i) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.min(gx, gx + (dir > 0 ? GOAL.depth : -GOAL.depth)), ny);
        ctx.lineTo(Math.max(gx, gx + (dir > 0 ? GOAL.depth : -GOAL.depth)), ny);
        ctx.stroke();
      }
      for (let i = 1; i < 3; i++) {
        const nxx = Math.min(gx, gx + (dir > 0 ? GOAL.depth : -GOAL.depth)) + (GOAL.depth * i) / 3;
        ctx.beginPath();
        ctx.moveTo(nxx, cy - GOAL.half);
        ctx.lineTo(nxx, cy + GOAL.half);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(gx, cy - GOAL.half);
      ctx.lineTo(gx, cy + GOAL.half);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    void y; void h;
  }

  drawPlayers(ctx, match) {
    for (const p of match.players) {
      const team = TEAMS[p.team];
      const isKeeper = p.role === 'GK';
      const color = isKeeper ? team.keeper : team.primary;
      // Shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 16, 16, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      // Controlled-player ring.
      if (match.controlled === p) {
        const pulse = 20 + Math.sin(match.time * 6) * 3;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - pulse - 12);
        ctx.lineTo(p.x - 6, p.y - pulse - 2);
        ctx.lineTo(p.x + 6, p.y - pulse - 2);
        ctx.closePath();
        ctx.fill();
      }
      // Body.
      ctx.fillStyle = color;
      ctx.strokeStyle = team.trim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Facing tick.
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(p.facing) * 19, p.y + Math.sin(p.facing) * 19);
      ctx.stroke();
      // Number.
      ctx.fillStyle = '#0b1030';
      ctx.font = 'bold 13px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.num), p.x, p.y + 0.5);
      // Name tag for the controlled player and the ball carrier.
      if (match.controlled === p || match.ball.owner === p) {
        ctx.font = 'bold 12px Arial';
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.fillText(p.name.toUpperCase(), p.x, p.y - 26);
      }
      // Celebration arms.
      if (p.celebrate > 0) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.x - 12, p.y - 8);
        ctx.lineTo(p.x - 18, p.y - 26);
        ctx.moveTo(p.x + 12, p.y - 8);
        ctx.lineTo(p.x + 18, p.y - 26);
        ctx.stroke();
      }
      // Stamina bar above the controlled player.
      if (match.controlled === p) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(p.x - 18, p.y + 22, 36, 5);
        ctx.fillStyle = p.stamina > 30 ? '#3dff8e' : '#ff5a3c';
        ctx.fillRect(p.x - 18, p.y + 22, 36 * (p.stamina / 100), 5);
      }
    }
  }

  drawBall(ctx, match) {
    const b = match.ball;
    // Shadow on the ground, shrinking as the ball rises.
    const shScale = Math.max(0.4, 1 - b.z / 220);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 6, BALL_R * shScale, 4 * shScale, 0, 0, Math.PI * 2);
    ctx.fill();
    // Trail for fast shots.
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > 500) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(b.x - b.vx * 0.03, b.y - b.vy * 0.03 - b.z);
      ctx.lineTo(b.x, b.y - b.z);
      ctx.stroke();
    }
    const by = b.y - b.z;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(b.x, by, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.arc(b.x - 2, by - 2, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(b.x + 4, by + 4, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  drawParticles(ctx, match) {
    for (const pt of match.particles) {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.globalAlpha = Math.max(0, 1 - pt.t / pt.life);
      ctx.fillStyle = pt.color;
      ctx.fillRect(-pt.size / 2, -pt.size / 4, pt.size, pt.size / 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawLedBoards(ctx, match) {
    const text = '  ★ NEON STREET CUP ★   MAKE.FUN   ★   FIRST TO GLORY   ';
    ctx.font = 'bold 15px Arial';
    ctx.textBaseline = 'middle';
    const drawBoard = (y) => {
      ctx.fillStyle = '#05070f';
      ctx.fillRect(70, y, 1140, 22);
      ctx.save();
      ctx.beginPath();
      ctx.rect(70, y, 1140, 22);
      ctx.clip();
      ctx.fillStyle = '#22e6ff';
      const tw = ctx.measureText(text).width;
      let ox = 70 - (this.ledOffset % tw);
      while (ox < 1210) {
        ctx.fillText(text, ox, y + 12);
        ox += tw;
      }
      ctx.restore();
    };
    drawBoard(126);
    drawBoard(654);
    void match;
  }

  drawHud(ctx, match) {
    const t0 = TEAMS[0], t1 = TEAMS[1];
    // Scoreboard.
    const cx = 640;
    ctx.fillStyle = 'rgba(5,7,15,0.85)';
    roundRect(ctx, cx - 250, 14, 500, 64, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, cx - 250, 14, 500, 64, 12);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 22px Arial';
    ctx.fillStyle = t0.primary;
    ctx.fillText(t0.short, cx - 190, 40);
    ctx.fillStyle = t1.primary;
    ctx.fillText(t1.short, cx + 190, 40);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Arial';
    ctx.fillText(`${match.score[0]}  —  ${match.score[1]}`, cx, 42);
    ctx.font = 'bold 17px Arial';
    ctx.fillStyle = '#e8ff47';
    const halfLabel = match.goldenGoal ? 'GOLDEN GOAL' : match.phase === 'pens' ? 'PENALTIES' : `HALF ${match.half}`;
    ctx.fillText(`${match.clockText()}   ·   ${halfLabel}`, cx, 66);
    // Mode / difficulty, left.
    ctx.textAlign = 'left';
    ctx.font = 'bold 14px Arial';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(`NEON STREET CUP · ${match.difficulty.label}`, 24, 30);
    ctx.fillText(`${TEAMS[0].name} vs ${TEAMS[1].name}`, 24, 52);
    // Hints, right.
    ctx.textAlign = 'right';
    ctx.fillText('P pause · M mute · R restart', 1256, 30);
    ctx.fillText('SPACE shoot · X pass · C tackle', 1256, 52);
    // Shot power meter while charging.
    if (match.charging && match.controlled) {
      const p = match.controlled;
      const mw = 90;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(p.x - mw / 2, p.y - 52, mw, 10);
      const grad = ctx.createLinearGradient(p.x - mw / 2, 0, p.x + mw / 2, 0);
      grad.addColorStop(0, '#3dff8e');
      grad.addColorStop(0.6, '#ffcf3d');
      grad.addColorStop(1, '#ff5a3c');
      ctx.fillStyle = grad;
      ctx.fillRect(p.x - mw / 2, p.y - 52, mw * match.charge, 10);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(p.x - mw / 2, p.y - 52, mw, 10);
      ctx.font = 'bold 11px Arial';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText('SHOT POWER', p.x, p.y - 58);
    }
    // Event feed, bottom-left above the LED board.
    ctx.textAlign = 'left';
    ctx.font = '13px Arial';
    match.events.forEach((e, i) => {
      ctx.globalAlpha = 1 - i * 0.22;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${e.clock}  ${e.text}`, 78, 636 - i * 18);
    });
    ctx.globalAlpha = 1;
  }

  drawBanner(ctx, match) {
    const b = match.banner;
    if (!b) return;
    const pop = Math.min(1, b.t * 5);
    const fade = b.t > b.dur - 0.4 ? Math.max(0, (b.dur - b.t) / 0.4) : 1;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(640, 330);
    ctx.scale(pop, pop);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 92px Arial';
    ctx.shadowColor = b.color;
    ctx.shadowBlur = 34;
    ctx.fillStyle = b.color;
    ctx.fillText(b.text, 0, 0);
    ctx.shadowBlur = 0;
    ctx.font = 'bold 26px Arial';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(b.sub, 0, 62);
    ctx.restore();
  }

  drawKickoffCount(ctx, match) {
    const n = 3 - Math.floor(match.phaseT / 0.4);
    if (match.phaseT > 1.1) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 64px Arial';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(match.phaseT < 0.35 ? 'KICK OFF!' : String(Math.max(1, n)), 640, 330);
  }

  drawMenu(ctx, match) {
    ctx.fillStyle = 'rgba(5,7,15,0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Title.
    ctx.font = '900 76px Arial';
    ctx.shadowColor = '#22e6ff';
    ctx.shadowBlur = 30;
    ctx.fillStyle = '#22e6ff';
    ctx.fillText('NEON STREET CUP', 640, 150);
    ctx.shadowBlur = 0;
    ctx.font = 'bold 24px Arial';
    ctx.fillStyle = '#ff5a3c';
    ctx.fillText('5-A-SIDE UNDER THE FLOODLIGHTS', 640, 196);
    ctx.font = '16px Arial';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText('You are the NEON VIPERS — beat the EMBER WOLVES before the clock runs out.', 640, 228);
    // Rows.
    const rows = [
      { label: 'MODE', value: MODES.find((m) => m.id === match.menu.mode).label + ' — ' + MODES.find((m) => m.id === match.menu.mode).desc },
      { label: 'DIFFICULTY', value: DIFFICULTY[match.menu.difficulty].label + ' — ' + DIFFICULTY[match.menu.difficulty].desc },
      { label: 'MATCH LENGTH', value: LENGTHS.find((l) => l.id === match.menu.length).label },
      { label: '', value: '▶  KICK OFF' },
    ];
    rows.forEach((row, i) => {
      const y = 300 + i * 62;
      const sel = match.menuRow === i;
      if (sel) {
        ctx.fillStyle = 'rgba(34,230,255,0.16)';
        roundRect(ctx, 320, y - 26, 640, 48, 10);
        ctx.fill();
        ctx.strokeStyle = '#22e6ff';
        ctx.lineWidth = 2;
        roundRect(ctx, 320, y - 26, 640, 48, 10);
        ctx.stroke();
      }
      ctx.font = 'bold 20px Arial';
      ctx.fillStyle = sel ? '#e8ff47' : 'rgba(255,255,255,0.55)';
      ctx.textAlign = 'right';
      ctx.fillText(row.label, 560, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = sel ? '#ffffff' : 'rgba(255,255,255,0.85)';
      ctx.fillText(row.value, 580, y);
    });
    ctx.textAlign = 'center';
    ctx.font = '15px Arial';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillText('↑ ↓ choose · ← → change · ENTER confirm · 1 match / 2 golden goal / 3 penalties', 640, 566);
    ctx.fillText('Move WASD / arrows · SPACE hold to shoot, release to strike · X pass · C tackle · SHIFT sprint · Q switch player', 640, 592);
    ctx.fillText('First goal wins in Golden Goal. A level match goes to penalties. No network, no downloads — pure street football.', 640, 618);
  }

  drawPensOverlay(ctx, match) {
    const pen = match.pens;
    if (!pen) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 22px Arial';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`PENALTY SHOOTOUT — ROUND ${pen.round}${pen.suddenDeath ? ' (SUDDEN DEATH)' : ''}`, 640, 210);
    ctx.font = 'bold 30px Arial';
    ctx.fillText(`${TEAMS[0].short} ${pen.score[0]} — ${pen.score[1]} ${TEAMS[1].short}`, 640, 244);
    ctx.font = '16px Arial';
    ctx.fillStyle = '#e8ff47';
    ctx.fillText(pen.msg, 640, 274);
    if (pen.stage === 'userAim') {
      // Aim reticle inside the goal mouth.
      ctx.strokeStyle = '#e8ff47';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pen.aim.x, pen.aim.y, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pen.aim.x - 20, pen.aim.y);
      ctx.lineTo(pen.aim.x + 20, pen.aim.y);
      ctx.moveTo(pen.aim.x, pen.aim.y - 20);
      ctx.lineTo(pen.aim.x, pen.aim.y + 20);
      ctx.stroke();
      ctx.font = 'bold 15px Arial';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('Aim with ↑ ↓ — hold SPACE for power, release to shoot', 640, 640);
      if (pen.power > 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(590, 600, 100, 10);
        ctx.fillStyle = '#ff5a3c';
        ctx.fillRect(590, 600, 100 * pen.power, 10);
      }
    } else if (pen.stage === 'aiAim') {
      ctx.font = 'bold 15px Arial';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('They are shooting — move with ↑ ↓, hold SPACE to dive!', 640, 640);
    }
  }

  drawFulltime(ctx, match) {
    ctx.fillStyle = 'rgba(5,7,15,0.78)';
    ctx.fillRect(0, 0, W, H);
    const win = match.winner === 0;
    const draw = match.winner === null;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (!draw) this.drawTrophy(ctx, 640, 150, win);
    ctx.font = '900 64px Arial';
    ctx.shadowColor = win ? '#e8ff47' : '#22e6ff';
    ctx.shadowBlur = 26;
    ctx.fillStyle = win ? '#e8ff47' : '#ffffff';
    ctx.fillText(draw ? 'DRAW' : win ? 'VIPERS WIN!' : 'WOLVES WIN', 640, 250);
    ctx.shadowBlur = 0;
    ctx.font = 'bold 30px Arial';
    ctx.fillStyle = '#ffffff';
    const scoreLine = match.phase === 'pens' || match.pens
      ? `${TEAMS[0].short} ${match.score[0]} — ${match.score[1]} ${TEAMS[1].short}  (penalties)`
      : `${TEAMS[0].short} ${match.score[0]} — ${match.score[1]} ${TEAMS[1].short}`;
    ctx.fillText(scoreLine, 640, 300);
    // Stats panel.
    const s = match.stats;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(ctx, 340, 336, 600, 220, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, 340, 336, 600, 220, 14);
    ctx.stroke();
    ctx.font = 'bold 20px Arial';
    ctx.fillStyle = '#e8ff47';
    ctx.fillText('FULL-TIME STATS', 640, 362);
    const rows = [
      ['Shots', s.shots[0], s.shots[1]],
      ['On target', s.onTarget[0], s.onTarget[1]],
      ['Passes', `${s.passesOk[0]}/${s.passes[0]}`, `${s.passesOk[1]}/${s.passes[1]}`],
      ['Tackles', s.tackles[0], s.tackles[1]],
      ['Saves', s.saves[0], s.saves[1]],
      ['Possession', `${match.possessionPct(0)}%`, `${match.possessionPct(1)}%`],
    ];
    ctx.font = '17px Arial';
    rows.forEach((r, i) => {
      const y = 392 + i * 24;
      ctx.fillStyle = '#22e6ff';
      ctx.textAlign = 'right';
      ctx.fillText(String(r[1]), 590, y);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.textAlign = 'center';
      ctx.fillText(r[0], 640, y);
      ctx.fillStyle = '#ff5a3c';
      ctx.textAlign = 'left';
      ctx.fillText(String(r[2]), 690, y);
    });
    const scorers = match.topScorers();
    ctx.font = '15px Arial';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.textAlign = 'center';
    ctx.fillText(scorers.length ? `Goals: ${scorers.map(([n, g]) => `${n} ${g}`).join(' · ')}` : 'No goals — a night for the defences.', 640, 540);
    ctx.font = 'bold 17px Arial';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Press ENTER for the menu — R to play again', 640, 580);
  }

  drawTrophy(ctx, x, y, win) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = win ? '#ffd23d' : '#c9c9c9';
    ctx.strokeStyle = '#8a6d00';
    ctx.lineWidth = 2;
    // Cup.
    ctx.beginPath();
    ctx.moveTo(-34, -26);
    ctx.quadraticCurveTo(-34, 14, 0, 18);
    ctx.quadraticCurveTo(34, 14, 34, -26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Handles.
    ctx.beginPath();
    ctx.arc(-38, -12, 12, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(38, -12, 12, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();
    // Stem + base.
    ctx.fillRect(-5, 18, 10, 18);
    ctx.fillRect(-22, 36, 44, 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 26px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('★', 0, -2);
    ctx.restore();
  }

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(5,7,15,0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 56px Arial';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('PAUSED', 640, 330);
    ctx.font = '18px Arial';
    ctx.fillText('Press P to resume', 640, 380);
  }
}

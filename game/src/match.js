// match.js — rules, state machine and scoring for Neon Street Cup.
// Phases: menu → kickoff → play ⇄ goal → halftime → play → fulltime,
// with golden-goal extra time and a penalty shootout when a match ends level.
import { PITCH, GOAL, BALL_R, goalCenterY, goalTop, goalBottom, makeBall, makePlayer, stepBall, stepPlayer, separatePlayers, dist, angleTo, clamp } from './physics.js';
import { TEAMS, DIFFICULTY, formationSpots } from './teams.js';
import { decideKeeper, decideOutfield, choosePassTarget } from './ai.js';
import { makeRng } from './rng.js';

export const PHASES = ['menu', 'kickoff', 'play', 'goal', 'halftime', 'fulltime', 'pens'];

export class Match {
  constructor(opts = {}) {
    this.mode = opts.mode || 'match'; // match | golden | pens
    this.difficulty = DIFFICULTY[opts.difficulty || 'pro'];
    this.difficultyId = opts.difficulty || 'pro';
    this.halfLength = opts.halfLength || 120;
    this.demo = !!opts.demo;
    this.rng = makeRng(opts.seed || (Date.now() % 2147483647));
    this.sfx = opts.sfx || null;
    this.phase = 'menu';
    this.phaseT = 0;
    this.time = 0; // wall time of the match, for idle animation
    this.half = 1;
    this.clock = 0; // seconds played in the current half
    this.goldenGoal = this.mode === 'golden';
    this.score = [0, 0];
    this.attackDir = [1, -1]; // half 1: team 0 attacks right
    this.kickoffTeam = 0;
    this.players = [];
    this.ball = makeBall();
    this.controlled = null;
    this.charge = 0;
    this.charging = false;
    this.banner = null;
    this.events = [];
    this.particles = [];
    this.crowd = 0.45;
    this.paused = false;
    this.winner = null;
    this.stats = this.freshStats();
    this.menuRow = 0;
    this.menu = { mode: this.mode, difficulty: this.difficultyId, length: this.halfLength };
    this.pens = null;
    this.buildTeams();
    this.resetKickoff(0);
  }

  freshStats() {
    return {
      shots: [0, 0], onTarget: [0, 0], passes: [0, 0], passesOk: [0, 0],
      tackles: [0, 0], possession: [0, 0], scorers: {}, saves: [0, 0],
    };
  }

  buildTeams() {
    this.players = [];
    for (let t = 0; t < 2; t++) {
      const spots = formationSpots(this.attackDir[t]);
      TEAMS[t].players.forEach((def, i) => {
        const s = spots[i];
        const x = PITCH.x + PITCH.w * s.fx;
        const y = PITCH.y + PITCH.h * s.fy;
        this.players.push(makePlayer(t, def, x, y));
      });
    }
  }

  resetKickoff(team) {
    const spots = [formationSpots(this.attackDir[0]), formationSpots(this.attackDir[1])];
    this.players.forEach((p) => {
      const s = spots[p.team][this.players.filter((q) => q.team === p.team).indexOf(p)];
      p.x = PITCH.x + PITCH.w * s.fx;
      p.y = PITCH.y + PITCH.h * s.fy;
      p.homeX = p.x; p.homeY = p.y;
      p.vx = 0; p.vy = 0;
      p.celebrate = 0; p.dive = 0;
      p.facing = this.attackDir[p.team] > 0 ? 0 : Math.PI;
    });
    // The kicking team's midfielder takes the ball at the centre spot.
    const mf = this.players.find((p) => p.team === team && p.role === 'MF');
    this.ball = makeBall();
    this.ball.owner = mf;
    this.ball.lastTouch = team;
    mf.x = PITCH.x + PITCH.w / 2 - 24 * this.attackDir[team];
    mf.y = goalCenterY();
    mf.facing = this.attackDir[team] > 0 ? 0 : Math.PI;
    this.kickoffTeam = team;
    this.charge = 0;
    this.charging = false;
    this.pickControlled();
  }

  pickControlled() {
    if (this.demo) { this.controlled = null; return; }
    if (this.ball.owner && this.ball.owner.team === 0) {
      this.controlled = this.ball.owner;
      return;
    }
    // Defending: control the outfield player nearest the ball.
    let best = null, bd = Infinity;
    for (const p of this.players) {
      if (p.team !== 0 || p.role === 'GK') continue;
      const d = dist(p.x, p.y, this.ball.x, this.ball.y);
      if (d < bd) { bd = d; best = p; }
    }
    this.controlled = best;
  }

  startMatch() {
    this.mode = this.menu.mode;
    this.difficultyId = this.menu.difficulty;
    this.difficulty = DIFFICULTY[this.menu.difficulty];
    this.halfLength = this.menu.length;
    this.goldenGoal = this.mode === 'golden';
    this.score = [0, 0];
    this.half = 1;
    this.clock = 0;
    this.attackDir = [1, -1];
    this.winner = null;
    this.stats = this.freshStats();
    this.events = [];
    this.particles = [];
    if (this.mode === 'pens') {
      this.startPens();
      return;
    }
    this.setPhase('kickoff');
    this.resetKickoff(0);
    this.sfx?.whistle();
  }

  setPhase(phase) {
    this.phase = phase;
    this.phaseT = 0;
  }

  addEvent(text) {
    this.events.unshift({ clock: this.clockText(), text });
    if (this.events.length > 4) this.events.pop();
  }

  clockText() {
    const total = Math.floor(this.clock);
    const m = Math.floor(total / 60), s = total % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  showBanner(text, sub, color, dur = 2.2) {
    this.banner = { text, sub: sub || '', color: color || '#e8ff47', t: 0, dur };
  }

  burstConfetti(x, y, n = 90) {
    const colors = ['#22e6ff', '#ff5a3c', '#e8ff47', '#ffcf3d', '#3dff8e', '#ff7ad9'];
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x, y,
        vx: this.rng.range(-260, 260), vy: this.rng.range(-420, -60),
        color: this.rng.pick(colors), size: this.rng.range(4, 9),
        rot: this.rng.range(0, Math.PI), vr: this.rng.range(-6, 6),
        life: this.rng.range(1.2, 2.4), t: 0,
      });
    }
  }

  updateParticles(dt) {
    for (const pt of this.particles) {
      pt.t += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 520 * dt;
      pt.rot += pt.vr * dt;
    }
    this.particles = this.particles.filter((pt) => pt.t < pt.life && pt.y < 760);
  }

  // ---- actions -----------------------------------------------------------
  tryShoot(p, power) {
    if (p.kickCd > 0 || this.ball.owner !== p) return false;
    const dir = this.attackDir[p.team];
    const gx = dir > 0 ? PITCH.x + PITCH.w : PITCH.x;
    const aimErr = (1 - power) * 46 + this.rng.range(-1, 1) * 26 * this.difficulty.aiError * 4;
    const aimY = goalCenterY() + (this.rng.chance(0.5) ? 1 : -1) * Math.abs(aimErr) * 0.7;
    const ang = angleTo(p.x, p.y, gx, aimY);
    const speed = 640 + power * 420;
    this.ball.owner = null;
    this.ball.vx = Math.cos(ang) * speed;
    this.ball.vy = Math.sin(ang) * speed;
    this.ball.vz = power > 0.72 ? this.rng.range(90, 170) : 0;
    this.ball.lastTouch = p.team;
    this.ball.target = null;
    p.kickCd = 0.45;
    p.facing = ang;
    this.stats.shots[p.team]++;
    if (Math.abs(aimY - goalCenterY()) < GOAL.half) this.stats.onTarget[p.team]++;
    this.sfx?.kick(power);
    return true;
  }

  tryPass(p, aimX = null, aimY = null) {
    if (p.kickCd > 0 || this.ball.owner !== p) return false;
    const ax = aimX !== null ? aimX : p.x + Math.cos(p.facing) * 200;
    const ay = aimY !== null ? aimY : p.y + Math.sin(p.facing) * 200;
    const target = choosePassTarget(p, this.players, ax, ay, this.attackDir[p.team]);
    if (!target) return false;
    const lead = 0.35;
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    const d = dist(p.x, p.y, tx, ty);
    const speed = 520 + d * 0.55;
    const ang = angleTo(p.x, p.y, tx, ty);
    this.ball.owner = null;
    this.ball.vx = Math.cos(ang) * speed;
    this.ball.vy = Math.sin(ang) * speed;
    this.ball.vz = 0;
    this.ball.lastTouch = p.team;
    this.ball.target = { x: tx, y: ty };
    target.receiveTarget = target;
    p.kickCd = 0.3;
    this.stats.passes[p.team]++;
    this.sfx?.pass();
    return true;
  }

  tryTackle(p, carrier) {
    if (p.tackleCd > 0) return;
    p.tackleCd = 0.9;
    const ok = this.rng.chance(0.58);
    this.stats.tackles[p.team]++;
    if (ok) {
      const ang = angleTo(carrier.x, carrier.y, p.x, p.y) + Math.PI;
      this.ball.owner = null;
      this.ball.vx = Math.cos(ang) * 300;
      this.ball.vy = Math.sin(ang) * 300;
      this.ball.lastTouch = p.team;
      carrier.kickCd = 0.35;
      this.sfx?.tackle();
    }
  }

  onGoal(scoringTeam, scorer) {
    this.score[scoringTeam]++;
    const name = scorer ? scorer.name : 'Own goal';
    this.stats.scorers[name] = (this.stats.scorers[name] || 0) + 1;
    this.addEvent(`${this.clockText()}  GOAL — ${name} (${TEAMS[scoringTeam].short})`);
    this.showBanner('GOAL!', `${name} scores for ${TEAMS[scoringTeam].name}`, TEAMS[scoringTeam].primary, 2.6);
    this.burstConfetti(this.ball.x, this.ball.y - 40, 130);
    this.crowd = 1;
    this.sfx?.goalJingle();
    for (const p of this.players) {
      if (p.team === scoringTeam) p.celebrate = 2.4;
    }
    this.ball.owner = null;
    this.ball.vx = 0; this.ball.vy = 0; this.ball.vz = 0;
    this.nextKickoff = 1 - scoringTeam; // the conceding team restarts
    if (this.goldenGoal) {
      this.winner = scoringTeam;
      this.setPhase('fulltime');
      this.sfx?.whistle(true);
      return;
    }
    this.setPhase('goal');
  }

  endHalf() {
    if (this.half === 1) {
      this.half = 2;
      this.clock = 0;
      this.attackDir = [-1, 1];
      this.setPhase('halftime');
      this.showBanner('HALF TIME', `${TEAMS[0].short} ${this.score[0]} — ${this.score[1]} ${TEAMS[1].short}`, '#ffffff', 3);
      this.sfx?.whistle();
    } else {
      this.finishRegulation();
    }
  }

  finishRegulation() {
    if (this.score[0] !== this.score[1]) {
      this.winner = this.score[0] > this.score[1] ? 0 : 1;
      this.setPhase('fulltime');
      this.burstConfetti(640, 200, 160);
      this.sfx?.whistle(true);
    } else if (!this.goldenGoal) {
      this.goldenGoal = true;
      this.clock = 0;
      this.setPhase('kickoff');
      this.resetKickoff(1);
      this.showBanner('GOLDEN GOAL', 'Next goal wins the Neon Cup', '#e8ff47', 3);
    } else {
      this.startPens();
    }
  }

  // ---- penalties ---------------------------------------------------------
  startPens() {
    this.setPhase('pens');
    this.pens = {
      round: 1, score: [0, 0], turn: 0,
      stage: 'aim', aim: { x: 0, y: 0 }, power: 0, t: 0,
      shooter: null, keeper: null, msg: '', kicks: [],
      suddenDeath: false,
    };
    this.setupPenKick();
  }

  penGoalX(team) {
    // Penalties are always taken at the right-hand goal.
    return PITCH.x + PITCH.w;
  }

  setupPenKick() {
    const pen = this.pens;
    const shootTeam = pen.turn;
    const defendTeam = 1 - shootTeam;
    pen.shooter = this.players.find((p) => p.team === shootTeam && p.role === 'FW');
    pen.keeper = this.players.find((p) => p.team === defendTeam && p.role === 'GK');
    pen.shooter.x = this.penGoalX() - 300;
    pen.shooter.y = goalCenterY();
    pen.shooter.facing = 0;
    pen.keeper.x = this.penGoalX() - 24;
    pen.keeper.y = goalCenterY();
    pen.keeper.dive = 0;
    this.ball.owner = null;
    this.ball.x = pen.shooter.x + 22;
    this.ball.y = pen.shooter.y;
    this.ball.z = 0;
    this.ball.vx = 0; this.ball.vy = 0; this.ball.vz = 0;
    pen.aim = { x: this.penGoalX() + 8, y: goalCenterY() };
    pen.power = 0;
    pen.stage = shootTeam === 0 ? 'userAim' : 'aiAim';
    pen.t = 0;
    pen.msg = `Round ${pen.round} — ${TEAMS[shootTeam].name} to shoot`;
  }

  resolvePenKick() {
    const pen = this.pens;
    const shootTeam = pen.turn;
    // Keeper dive zone: -1 left (up), 0 centre, 1 right (down) of the goal.
    const ballZone = pen.aim.y < goalCenterY() - 26 ? -1 : pen.aim.y > goalCenterY() + 26 ? 1 : 0;
    let keeperZone;
    if (shootTeam === 0) {
      // AI keeper: guesses the zone, better keepers guess right more often.
      keeperZone = this.rng.chance(this.difficulty.keeperSkill)
        ? ballZone
        : this.rng.pick([-1, 0, 1]);
    } else {
      keeperZone = pen.keeperZone ?? this.rng.pick([-1, 0, 1]);
    }
    const miss = this.rng.chance(shootTeam === 0 ? 0.06 : 0.10);
    let outcome;
    if (miss) outcome = 'miss';
    else if (keeperZone === ballZone) { outcome = 'save'; this.stats.saves[1 - shootTeam]++; }
    else { outcome = 'goal'; pen.score[shootTeam]++; }
    pen.kicks.push({ team: shootTeam, outcome });
    if (outcome === 'goal') {
      this.showBanner('GOAL!', `${TEAMS[shootTeam].name} score from the spot`, TEAMS[shootTeam].primary, 1.8);
      this.burstConfetti(this.ball.x, this.ball.y - 30, 60);
      this.sfx?.goalJingle();
    } else if (outcome === 'save') {
      this.showBanner('SAVED!', `What a stop by ${pen.keeper.name}`, '#3dff8e', 1.8);
      this.sfx?.save();
    } else {
      this.showBanner('OFF TARGET!', 'Wide of the post', '#ffffff', 1.8);
      this.sfx?.post();
    }
    pen.stage = 'result';
    pen.t = 0;
    pen.msg = outcome === 'goal' ? 'Goal!' : outcome === 'save' ? 'Saved!' : 'Missed!';
  }

  advancePens() {
    const pen = this.pens;
    if (pen.turn === 0) {
      pen.turn = 1;
      this.setupPenKick();
      return;
    }
    pen.turn = 0;
    pen.round++;
    const [a, b] = pen.score;
    const played = pen.round - 1;
    const remaining = 5 - played;
    if (played >= 5) {
      if (a !== b) { this.finishPens(); return; }
      pen.suddenDeath = true;
    } else if (played >= 3) {
      // Early decision: one side cannot catch up.
      if (a > b + remaining || b > a + remaining) { this.finishPens(); return; }
    }
    if (pen.suddenDeath && played >= 5 && a !== b) { this.finishPens(); return; }
    this.setupPenKick();
  }

  finishPens() {
    const [a, b] = this.pens.score;
    this.winner = a > b ? 0 : 1;
    this.score = [a, b];
    this.setPhase('fulltime');
    this.burstConfetti(640, 200, 180);
    this.sfx?.whistle(true);
  }

  // ---- per-tick update ---------------------------------------------------
  update(dt, input) {
    this.time += dt;
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t > this.banner.dur) this.banner = null;
    }
    this.updateParticles(dt);
    this.crowd = Math.max(0.4, this.crowd - dt * 0.05);

    if (this.phase === 'menu') {
      this.updateDemo(dt);
      this.handleMenu(input);
      return;
    }
    if (this.paused) {
      if (input.wasPressed('p', 'P', 'Escape')) { this.paused = false; this.sfx?.click(); }
      return;
    }
    if (input.wasPressed('p', 'P', 'Escape') && this.phase !== 'fulltime') {
      this.paused = true;
      return;
    }
    if (input.wasPressed('m', 'M')) this.sfx?.toggleMute();

    switch (this.phase) {
      case 'kickoff': {
        this.phaseT += dt;
        this.idlePlayers(dt);
        if (this.phaseT > 1.1) { this.setPhase('play'); this.sfx?.whistle(); }
        break;
      }
      case 'play': {
        this.updatePlay(dt, input);
        break;
      }
      case 'goal': {
        this.phaseT += dt;
        this.idlePlayers(dt);
        if (this.phaseT > 2.8) {
          this.setPhase('kickoff');
          this.resetKickoff(this.nextKickoff ?? 0);
        }
        break;
      }
      case 'halftime': {
        this.phaseT += dt;
        this.idlePlayers(dt);
        if (this.phaseT > 3.2) {
          this.setPhase('kickoff');
          this.resetKickoff(1);
        }
        break;
      }
      case 'pens': {
        this.updatePens(dt, input);
        break;
      }
      case 'fulltime': {
        this.idlePlayers(dt);
        if (input.wasPressed('Enter', 'r', 'R')) this.backToMenu();
        break;
      }
    }
  }

  idlePlayers(dt) {
    for (const p of this.players) stepPlayer(p, dt);
    separatePlayers(this.players);
  }

  updateDemo(dt) {
    // Attract mode behind the menu: AI vs AI, no clock pressure.
    if (this.phase !== 'menu') return;
    if (!this.demoStarted) {
      this.demoStarted = true;
      this.demo = true;
      this.setPhase('menu');
      this.resetKickoff(0);
      this.clock = 0;
    }
    this.clock += dt;
    if (this.clock > 45) { this.clock = 0; this.resetKickoff(this.rng.int(0, 1)); }
    this.runWorld(dt, null);
    if (this.ball.owner) this.stats.possession[this.ball.owner.team] += dt;
  }

  runWorld(dt, input) {
    // Players
    for (const p of this.players) {
      if (p.frozen) continue;
      if (p === this.controlled && input) this.driveControlled(p, dt, input);
      else if (p.role === 'GK') decideKeeper(p, this, dt);
      else decideOutfield(p, this, dt);
      stepPlayer(p, dt);
    }
    separatePlayers(this.players);
    // Ball pickup: a slow loose ball is trapped by the nearest player.
    if (!this.ball.owner) {
      const speed = Math.hypot(this.ball.vx, this.ball.vy);
      let best = null, bd = 18;
      for (const p of this.players) {
        if (p.dive > 0) continue;
        const d = dist(p.x, p.y, this.ball.x, this.ball.y);
        if (d < bd && (speed < 430 || p.role === 'GK')) { bd = d; best = p; }
      }
      if (best) {
        this.ball.owner = best;
        if (this.ball.target && best.receiveTarget === best) {
          this.stats.passesOk[best.team]++;
          best.receiveTarget = null;
          this.ball.target = null;
        }
        this.ball.lastTouch = best.team;
        if (!this.demo && best.team === 0) this.pickControlled();
      }
    }
    // Post rattle: a shot kissing the woodwork bounces back.
    if (!this.ball.owner) {
      const nearPost = Math.abs(this.ball.y - goalTop()) < 13 || Math.abs(this.ball.y - goalBottom()) < 13;
      if (nearPost && this.ball.x < PITCH.x + 8 && this.ball.vx < 0) {
        this.ball.vx = Math.abs(this.ball.vx) * 0.55;
        this.ball.x = PITCH.x + 12;
        this.sfx?.post();
      } else if (nearPost && this.ball.x > PITCH.x + PITCH.w - 8 && this.ball.vx > 0) {
        this.ball.vx = -Math.abs(this.ball.vx) * 0.55;
        this.ball.x = PITCH.x + PITCH.w - 12;
        this.sfx?.post();
      }
    }
    const goal = stepBall(this.ball, dt);
    if (goal === 'goal-left' || goal === 'goal-right') {
      const scoringTeam = goal === 'goal-right'
        ? (this.attackDir[0] > 0 ? 0 : 1)
        : (this.attackDir[0] > 0 ? 1 : 0);
      const scorer = this.players.find((p) => p.team === this.ball.lastTouch && p.role !== 'GK')
        || this.players.find((p) => p.team === scoringTeam);
      this.onGoal(scoringTeam, scorer);
    }
    if (this.ball.owner) this.stats.possession[this.ball.owner.team] += dt;
  }

  driveControlled(p, dt, input) {
    const axis = input.moveAxis();
    const sprint = input.sprint && p.stamina > 5;
    const speedMul = sprint ? 1.28 : 1;
    if (sprint && (axis.x || axis.y)) {
      p.stamina = Math.max(0, p.stamina - dt * 26);
      p.sprinting = true;
    } else {
      p.stamina = Math.min(100, p.stamina + dt * 14);
      p.sprinting = false;
    }
    if (axis.x || axis.y) {
      const sp = p.speed * speedMul * (this.ball.owner === p ? 0.88 : 1);
      p.vx = axis.x * sp;
      p.vy = axis.y * sp;
      p.facing = Math.atan2(axis.y, axis.x);
    } else {
      p.vx *= 0.8; p.vy *= 0.8;
    }
    if (this.ball.owner === p) {
      if (input.shootHeld) {
        this.charging = true;
        this.charge = Math.min(1, this.charge + dt / 0.55);
      } else if (this.charging && input.shootReleased) {
        this.charging = false;
        this.tryShoot(p, 0.3 + this.charge * 0.7);
        this.charge = 0;
      } else if (input.passPressed) {
        this.tryPass(p);
      } else if (input.mouse.clicked) {
        this.tryPass(p, input.mouse.clickX, input.mouse.clickY);
      }
    } else {
      if (input.tacklePressed) {
        const carrier = this.ball.owner;
        if (carrier && carrier.team !== p.team && dist(p.x, p.y, carrier.x, carrier.y) < 40) {
          this.tryTackle(p, carrier);
        }
      }
      if (input.passPressed) this.pickControlled();
    }
    if (input.wasPressed('q', 'Q')) this.cycleControlled();
  }

  cycleControlled() {
    const mates = this.players.filter((p) => p.team === 0 && p.role !== 'GK');
    const i = mates.indexOf(this.controlled);
    this.controlled = mates[(i + 1) % mates.length];
  }

  updatePlay(dt, input) {
    if (!this.goldenGoal) {
      this.clock += dt;
      if (this.clock >= this.halfLength) {
        this.endHalf();
        return;
      }
    } else {
      this.clock += dt;
      if (this.clock >= 60 && this.mode === 'golden') {
        this.startPens();
        return;
      }
      if (this.clock >= 90) { this.startPens(); return; }
    }
    this.runWorld(dt, input);
    // A lost ball cancels a half-charged shot.
    if (this.charging && (!this.controlled || this.ball.owner !== this.controlled)) {
      this.charging = false;
      this.charge = 0;
    }
    // Keep the controlled player fresh as the ball changes hands.
    if (!this.demo && this.ball.owner && this.ball.owner.team === 0 && this.controlled !== this.ball.owner) {
      this.pickControlled();
    }
    if (!this.demo && !this.ball.owner) {
      const c = this.controlled;
      if (!c || c.team !== 0) this.pickControlled();
    }
  }

  updatePens(dt, input) {
    const pen = this.pens;
    pen.t += dt;
    if (pen.stage === 'userAim') {
      const axis = input.moveAxis();
      pen.aim.y = clamp(pen.aim.y + axis.y * 320 * dt, goalTop() + 14, goalBottom() - 14);
      pen.aim.x = this.penGoalX() + 8;
      if (input.shootHeld) {
        pen.power = Math.min(1, pen.power + dt / 0.5);
      } else if (pen.power > 0 && input.shootReleased) {
        pen.stage = 'flight';
        pen.t = 0;
        this.ball.vx = 900 + pen.power * 500;
        this.ball.vy = (pen.aim.y - this.ball.y) * 2.4;
        this.sfx?.kick(pen.power);
      }
    } else if (pen.stage === 'aiAim') {
      // AI shooter picks a corner, the user keeper shuffles on the line.
      if (pen.t < 0.1) {
        const zone = this.rng.pick([-1, 0, 1]);
        pen.aim.y = goalCenterY() + zone * 52 + this.rng.range(-12, 12);
        pen.aim.x = this.penGoalX() + 8;
      }
      const axis = input.moveAxis();
      pen.keeper.x = this.penGoalX() - 24;
      pen.keeper.y = clamp(pen.keeper.y + axis.y * 300 * dt, goalTop() + 10, goalBottom() - 10);
      if (input.shootHeld && pen.keeperZone === undefined) {
        pen.keeperZone = axis.x < 0 ? -1 : axis.x > 0 ? 1 : (pen.keeper.y < goalCenterY() ? -1 : 1);
        pen.keeper.dive = 0.45;
        pen.keeper.diveDir = pen.keeperZone < 0 ? -Math.PI / 2 : pen.keeperZone > 0 ? Math.PI / 2 : 0;
      }
      if (pen.t > 1.4) {
        pen.stage = 'flight';
        pen.t = 0;
        this.ball.vx = 950;
        this.ball.vy = (pen.aim.y - this.ball.y) * 2.4;
        this.sfx?.kick(0.8);
      }
    } else if (pen.stage === 'flight') {
      this.ball.x += this.ball.vx * dt;
      this.ball.y += this.ball.vy * dt;
      if (this.ball.x >= this.penGoalX() - 4 || pen.t > 0.8) {
        this.ball.x = pen.aim.x;
        this.ball.y = pen.aim.y;
        this.resolvePenKick();
      }
    } else if (pen.stage === 'result') {
      if (pen.t > 1.9) this.advancePens();
    }
  }

  // ---- menu ---------------------------------------------------------------
  handleMenu(input) {
    if (!input) return;
    const rows = ['mode', 'difficulty', 'length', 'start'];
    if (input.wasPressed('ArrowUp', 'w', 'W')) {
      this.menuRow = (this.menuRow + rows.length - 1) % rows.length;
      this.sfx?.click();
    }
    if (input.wasPressed('ArrowDown', 's', 'S')) {
      this.menuRow = (this.menuRow + 1) % rows.length;
      this.sfx?.click();
    }
    const row = rows[this.menuRow];
    const cycle = (dir) => {
      if (row === 'mode') {
        const ids = ['match', 'golden', 'pens'];
        this.menu.mode = ids[(ids.indexOf(this.menu.mode) + dir + ids.length) % ids.length];
      } else if (row === 'difficulty') {
        const ids = ['street', 'pro', 'legend'];
        this.menu.difficulty = ids[(ids.indexOf(this.menu.difficulty) + dir + ids.length) % ids.length];
      } else if (row === 'length') {
        const ids = [60, 120, 240];
        this.menu.length = ids[(ids.indexOf(this.menu.length) + dir + ids.length) % ids.length];
      }
      this.sfx?.click();
    };
    if (input.wasPressed('ArrowLeft', 'a', 'A')) cycle(-1);
    if (input.wasPressed('ArrowRight', 'd', 'D')) cycle(1);
    if (input.wasPressed('1')) { this.menu.mode = 'match'; this.sfx?.click(); }
    if (input.wasPressed('2')) { this.menu.mode = 'golden'; this.sfx?.click(); }
    if (input.wasPressed('3')) { this.menu.mode = 'pens'; this.sfx?.click(); }
    if (input.wasPressed('Enter', ' ')) {
      if (row === 'start') { this.demo = false; this.startMatch(); }
      else cycle(1);
    }
  }

  backToMenu() {
    this.demo = true;
    this.demoStarted = false;
    this.phase = 'menu';
    this.phaseT = 0;
    this.score = [0, 0];
    this.half = 1;
    this.clock = 0;
    this.goldenGoal = this.mode === 'golden';
    this.winner = null;
    this.pens = null;
    this.banner = null;
    this.attackDir = [1, -1];
    this.buildTeams();
    this.resetKickoff(0);
  }

  topScorers() {
    return Object.entries(this.stats.scorers)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);
  }

  possessionPct(team) {
    const total = this.stats.possession[0] + this.stats.possession[1];
    if (total < 1) return 50;
    return Math.round((this.stats.possession[team] / total) * 100);
  }
}

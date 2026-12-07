// boot.js — entry point for Neon Street Cup.
// Normal play runs a requestAnimationFrame loop with a live match and a
// menu (attract mode plays AI vs AI behind it). With ?shot=<scene> the game
// renders one deterministic frozen frame for the entry screenshots.
import { Match } from './match.js';
import { Renderer } from './render.js';
import { SoundFX } from './audio.js';
import { Input } from './input.js';
import { buildShotScene } from './shots.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = params.get('seed') || 'neon-cup-2026';

const sfx = new SoundFX();
const input = new Input(canvas);
const renderer = new Renderer(canvas);
const match = new Match({ mode: 'match', difficulty: 'pro', halfLength: 120, seed, sfx, demo: true });
window.__match = match;

function enableAudio() { sfx.ensure(); }
window.addEventListener('keydown', enableAudio, { once: true });
window.addEventListener('mousedown', enableAudio, { once: true });

if (shot) {
  // Frozen screenshot frame: no loop, no clock, fully deterministic.
  match.demo = false;
  buildShotScene(match, shot);
  renderer.draw(match, input);
  window.__shotReady = true;
} else {
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    match.update(dt, input);
    renderer.draw(match, input);
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

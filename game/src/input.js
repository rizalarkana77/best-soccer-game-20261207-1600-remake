// input.js — keyboard + mouse input for Neon Street Cup.
// Tracks held keys, edge-triggered presses, and the mouse position in
// canvas coordinates so aiming and click-to-pass work on any desktop.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.released = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false, clickX: 0, clickY: 0 };
    this.anyKey = false;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!this.keys.has(e.key)) this.pressed.add(e.key);
      this.keys.add(e.key);
      this.anyKey = true;
    });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.key); this.released.add(e.key); });
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    });
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.down = true;
      this.mouse.clicked = true;
      this.mouse.clickX = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.clickY = (e.clientY - r.top) * (canvas.height / r.height);
    });
    window.addEventListener('mouseup', () => { this.mouse.down = false; });
  }

  held(...names) { return names.some((n) => this.keys.has(n)); }

  wasPressed(...names) { return names.some((n) => this.pressed.has(n)); }

  endFrame() {
    this.pressed.clear();
    this.released.clear();
    this.mouse.clicked = false;
    this.anyKey = false;
  }

  // Movement axis from WASD or arrow keys, normalized.
  moveAxis() {
    let x = 0, y = 0;
    if (this.held('ArrowLeft', 'a', 'A')) x -= 1;
    if (this.held('ArrowRight', 'd', 'D')) x += 1;
    if (this.held('ArrowUp', 'w', 'W')) y -= 1;
    if (this.held('ArrowDown', 's', 'S')) y += 1;
    if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    return { x, y };
  }

  get sprint() { return this.held('Shift'); }
  get shootHeld() { return this.held(' '); }
  get shootReleased() { return this.released.has(' '); }
  get passPressed() { return this.wasPressed('x', 'X', 'k', 'K'); }
  get tacklePressed() { return this.wasPressed('c', 'C', 'j', 'J'); }
}

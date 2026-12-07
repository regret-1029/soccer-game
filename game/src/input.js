// input.js — keyboard + mouse input for Golden Boot Derby.
// Produces one plain input object per frame: { move:{x,y}, sprint,
// shoot (edge), pass (edge), passDir:{x,y} }. Edges are consumed by the
// caller each tick so a held key does not fire twice.
export function createInput() {
  return {
    keys: new Set(),
    move: { x: 0, y: 0 },
    sprint: false,
    shootQueued: false,
    passQueued: false,
    passDir: null,
    mouse: { x: 0, y: 0 },
  };
}

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
};

export function attachInput(input, canvas, callbacks) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    input.keys.add(e.code);
    if (e.code === 'Space') input.shootQueued = true;
    if (e.code === 'KeyX') input.passQueued = true;
    if (e.code === 'Enter' && callbacks.onEnter) callbacks.onEnter();
    if (e.code === 'KeyR' && callbacks.onRestart) callbacks.onRestart();
    if (e.code === 'KeyP' && callbacks.onPause) callbacks.onPause();
    if (e.code === 'KeyM' && callbacks.onMute) callbacks.onMute();
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.code));
  window.addEventListener('blur', () => input.keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    const mx = (e.clientX - r.left) * (canvas.width / r.width);
    const my = (e.clientY - r.top) * (canvas.height / r.height);
    input.mouse.x = mx; input.mouse.y = my;
    if (callbacks.onClick) callbacks.onClick(mx, my);
  });
}

// Read the current movement vector from held keys.
export function pollMove(input) {
  let x = 0; let y = 0;
  for (const code of input.keys) {
    const dir = KEYMAP[code];
    if (dir === 'up') y -= 1;
    if (dir === 'down') y += 1;
    if (dir === 'left') x -= 1;
    if (dir === 'right') x += 1;
  }
  const mag = Math.hypot(x, y) || 1;
  input.move.x = x / mag;
  input.move.y = y / mag;
  input.sprint = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
}

// Take the edge-triggered actions for this tick and clear them.
export function takeActions(input) {
  const out = {
    shoot: input.shootQueued,
    pass: input.passQueued,
    passDir: input.passDir,
  };
  input.shootQueued = false;
  input.passQueued = false;
  input.passDir = null;
  return out;
}

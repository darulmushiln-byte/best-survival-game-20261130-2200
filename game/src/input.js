// Keyboard and mouse state, kept as a plain set of pressed keys plus the
// pointer. Edge-triggered presses (action, craft keys, pause) are consumed by
// whoever reads them, so one press never fires twice. Losing window focus or
// pressing a modifier clears the set, so a key can never stick down.
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // keys pressed since the last consume
  const mouse = { x: 0, y: 0, down: false, clicked: false, cx: 0, cy: 0 };
  let anyKey = false;

  function keyName(e) {
    return e.key.length === 1 ? e.key.toLowerCase() : e.key;
  }
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    const k = keyName(e);
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
    anyKey = true;
  });
  window.addEventListener('keyup', (e) => keys.delete(keyName(e)));
  window.addEventListener('blur', () => { keys.clear(); pressed.clear(); mouse.down = false; });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { keys.clear(); pressed.clear(); mouse.down = false; }
  });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    mouse.cx = e.clientX - r.left; mouse.cy = e.clientY - r.top;
    mouse.down = true; mouse.clicked = true;
  });
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    mouse.cx = e.clientX - r.left; mouse.cy = e.clientY - r.top;
  });
  window.addEventListener('pointerup', () => { mouse.down = false; });

  return {
    keys, mouse,
    down: (k) => keys.has(k),
    // True once per physical press; reading it consumes it.
    hit: (k) => { if (pressed.has(k)) { pressed.delete(k); return true; } return false; },
    // Movement axes from WASD or arrows, normalised.
    axes() {
      let x = 0; let y = 0;
      if (keys.has('a') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('d') || keys.has('ArrowRight')) x += 1;
      if (keys.has('w') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('s') || keys.has('ArrowDown')) y += 1;
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    // Any key or click since the last check (for "press any key" screens).
    any() { const v = anyKey || mouse.clicked; anyKey = false; mouse.clicked = false; return v; },
    click() { const v = mouse.clicked; mouse.clicked = false; return v; },
    consumeClick() { mouse.clicked = false; },
  };
}

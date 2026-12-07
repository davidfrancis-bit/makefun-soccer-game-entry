// Pocket Pitch — keyboard and mouse input: a key set plus click targets the
// game registers each frame (menu buttons, pass-to-teammate clicks).

export function makeInput() {
  return {
    keys: new Set(),
    pressed: new Set(), // keys pressed since the last frame was consumed
    mouseX: 0,
    mouseY: 0,
    clicked: false, // a mouse click waiting to be consumed
    clickX: 0,
    clickY: 0,
  };
}

const KEY_ALIASES = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'shoot',
  KeyX: 'pass',
  KeyZ: 'tackle',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  KeyP: 'pause',
  KeyR: 'restart',
  Enter: 'confirm',
  Escape: 'escape',
};

export function attachInput(input, canvas) {
  window.addEventListener('keydown', (event) => {
    const action = KEY_ALIASES[event.code];
    if (!action) return;
    if (['up', 'down', 'left', 'right', 'shoot'].includes(action)) event.preventDefault();
    if (!event.repeat) input.pressed.add(action);
    input.keys.add(action);
  });
  window.addEventListener('keyup', (event) => {
    const action = KEY_ALIASES[event.code];
    if (action) input.keys.delete(action);
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.clickX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.clickY = ((event.clientY - rect.top) / rect.height) * canvas.height;
    input.clicked = true;
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.pressed.clear();
  });
}

export function consumePressed(input) {
  const pressed = new Set(input.pressed);
  input.pressed.clear();
  return pressed;
}

export function consumeClick(input) {
  if (!input.clicked) return null;
  input.clicked = false;
  return { x: input.clickX, y: input.clickY };
}

export function moveVector(input) {
  let x = 0;
  let y = 0;
  if (input.keys.has('left')) x -= 1;
  if (input.keys.has('right')) x += 1;
  if (input.keys.has('up')) y -= 1;
  if (input.keys.has('down')) y += 1;
  const m = Math.hypot(x, y);
  if (m > 0) { x /= m; y /= m; }
  return { x, y };
}

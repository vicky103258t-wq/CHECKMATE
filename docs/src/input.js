export const input = {
  keys: {},
  mouseDown: false,
  lastX: 0, lastY: 0,
  dx: 0, dy: 0,
  wheel: 0,
};

export function initInput(dom) {
  dom.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', (e) => {
    input.keys[e.code] = true;
    if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { input.keys[e.code] = false; });
  // clear in place — replacing the object would orphan every live reference
  window.addEventListener('blur', () => { for (const k in input.keys) input.keys[k] = false; });

  dom.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    input.mouseDown = true;
    input.lastX = e.clientX; input.lastY = e.clientY;
  });
  window.addEventListener('pointerup', () => { input.mouseDown = false; });
  window.addEventListener('pointermove', (e) => {
    if (!input.mouseDown) return;
    input.dx += e.clientX - input.lastX;
    input.dy += e.clientY - input.lastY;
    input.lastX = e.clientX; input.lastY = e.clientY;
  });
  dom.addEventListener('wheel', (e) => {
    input.wheel += e.deltaY;
  }, { passive: true });
}

export function consumeMouse() {
  const d = { dx: input.dx, dy: input.dy, wheel: input.wheel };
  input.dx = 0; input.dy = 0; input.wheel = 0;
  return d;
}

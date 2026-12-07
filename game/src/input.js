// Keyboard and mouse state, in canvas coordinates. The game reads this one
// object each frame; nothing else touches the DOM events.
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // keys hit since the last frame was consumed
  let mouse = { x: 0, y: 0, clicked: false, inside: false };

  const code = (event) => event.code;
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(code(event));
    keys.add(code(event));
  });
  window.addEventListener('keyup', (event) => keys.delete(code(event)));
  window.addEventListener('blur', () => {
    keys.clear();
    pressed.clear();
  });

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse = {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
      clicked: mouse.clicked,
      inside: true,
    };
  });
  canvas.addEventListener('mouseleave', () => {
    mouse.inside = false;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) mouse.clicked = true;
  });

  function axis(negatives, positives) {
    let value = 0;
    for (const key of negatives) if (keys.has(key)) value -= 1;
    for (const key of positives) if (keys.has(key)) value += 1;
    return value;
  }

  return {
    /** Normalised move vector from WASD or the arrow keys. */
    move() {
      const x = axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']);
      const y = axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']);
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length };
    },
    sprint: () => keys.has('ShiftLeft') || keys.has('ShiftRight'),
    shootHeld: () => keys.has('Space') || keys.has('KeyJ'),
    passPressed: () => pressed.has('KeyX') || pressed.has('KeyK'),
    confirmPressed: () => pressed.has('Enter') || pressed.has('Space'),
    restartPressed: () => pressed.has('KeyR'),
    mouseClicked: () => mouse.clicked,
    mouse() {
      return mouse;
    },
    /** Call once per frame after the game has read the inputs. */
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
    },
  };
}

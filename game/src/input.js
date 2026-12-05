// Keyboard and mouse. Held keys drive the ship; freshly pressed keys are edge-read
// once per frame, and clicks are turned into screen coordinates for course markers.

const BLOCK_DEFAULT = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Tab',
]);

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.just = new Set();
    this.mouse = { x: 0, y: 0, clicked: false, inside: false };
    this.bind();
  }

  bind() {
    window.addEventListener('keydown', (event) => {
      if (BLOCK_DEFAULT.has(event.code)) event.preventDefault();
      if (event.repeat) return;
      this.keys.add(event.code);
      this.just.add(event.code);
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => this.keys.clear());

    const toLocal = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = event.clientX - rect.left;
      this.mouse.y = event.clientY - rect.top;
    };
    this.canvas.addEventListener('mousemove', (event) => {
      toLocal(event);
      this.mouse.inside = true;
    });
    this.canvas.addEventListener('mouseleave', () => {
      this.mouse.inside = false;
    });
    this.canvas.addEventListener('mousedown', (event) => {
      if (event.button !== 0) return;
      toLocal(event);
      this.mouse.clicked = true;
      this.mouse.inside = true;
    });
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  down(code) {
    return this.keys.has(code);
  }

  pressed(code) {
    return this.just.has(code);
  }

  anyPressed(codes) {
    return codes.some((code) => this.just.has(code));
  }

  /** The control values the ship reads each step. */
  controls() {
    return {
      thrust: this.down('KeyW') || this.down('ArrowUp'),
      retro: this.down('KeyS') || this.down('ArrowDown'),
      left: this.down('KeyA') || this.down('ArrowLeft'),
      right: this.down('KeyD') || this.down('ArrowRight'),
    };
  }

  endFrame() {
    this.just.clear();
    this.mouse.clicked = false;
  }
}

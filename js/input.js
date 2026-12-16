// Keyboard, touch buttons and gamepad merged into one control state.

const KEYMAP = {
  ArrowUp: 'gas',
  KeyW: 'gas',
  ArrowDown: 'brake',
  KeyS: 'brake',
  Space: 'brake',
  ArrowLeft: 'back',
  KeyA: 'back',
  ArrowRight: 'fwd',
  KeyD: 'fwd',
};

export class Input {
  constructor(touchRoot) {
    this.keys = new Set();
    this.touch = new Set();
    this.onAction = () => {};
    this.any = false;

    window.addEventListener('keydown', (e) => {
      const k = KEYMAP[e.code];
      if (k) {
        this.keys.add(k);
        this.any = true;
        e.preventDefault();
      }
      if (!e.repeat) {
        if (e.code === 'KeyR' || e.code === 'Enter') this.onAction('restart');
        if (e.code === 'Escape' || e.code === 'KeyP') this.onAction('pause');
        if (e.code === 'KeyM') this.onAction('mute');
      }
    });
    window.addEventListener('keyup', (e) => {
      const k = KEYMAP[e.code];
      if (k) this.keys.delete(k);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.touch.clear();
    });

    // touch buttons: track each pointer so sliding between buttons works
    const pointers = new Map();
    const buttons = [...touchRoot.querySelectorAll('button[data-key]')];
    const refresh = () => {
      this.touch.clear();
      for (const k of pointers.values()) if (k) this.touch.add(k);
      for (const b of buttons) b.classList.toggle('active', this.touch.has(b.dataset.key));
    };
    const keyAt = (x, y) => {
      const el = document.elementFromPoint(x, y);
      return el && el.dataset ? el.dataset.key : null;
    };
    for (const b of buttons) {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.releasePointerCapture?.(e.pointerId);
        pointers.set(e.pointerId, b.dataset.key);
        this.any = true;
        refresh();
      });
    }
    window.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, keyAt(e.clientX, e.clientY));
      refresh();
    });
    const up = (e) => {
      if (pointers.delete(e.pointerId)) refresh();
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    touchRoot.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  has(k) {
    return this.keys.has(k) || this.touch.has(k);
  }

  read() {
    let gas = this.has('gas') ? 1 : 0;
    let brake = this.has('brake') ? 1 : 0;
    let lean = (this.has('fwd') ? 1 : 0) - (this.has('back') ? 1 : 0);
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      const ax = p.axes[0] || 0;
      if (Math.abs(ax) > 0.25) lean = ax;
      if (p.buttons[7]?.value > 0.1 || p.buttons[0]?.pressed) gas = Math.max(gas, p.buttons[7]?.value || 1);
      if (p.buttons[6]?.value > 0.1 || p.buttons[1]?.pressed) brake = Math.max(brake, p.buttons[6]?.value || 1);
      if (gas || brake || lean) this.any = true;
    }
    return { gas, brake, lean };
  }
}

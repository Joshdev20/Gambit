const TICK_INTERVAL = 100;

export class GameClock {
  constructor({ onTick, onFlag }) {
    this.onTick = onTick;
    this.onFlag = onFlag;
    this.base = 0;
    this.increment = 0;
    this.remaining = { w: 0, b: 0 };
    this.active = null;
    this.running = false;
    this.interval = null;
    this.last = 0;
    this.flagged = false;
    this.enabled = false;
    this.started = false;
  }

  configure(baseMs, incrementMs) {
    this.stop();
    this.base = baseMs;
    this.increment = incrementMs;
    this.remaining = { w: baseMs, b: baseMs };
    this.enabled = baseMs > 0;
    this.active = 'w';
    this.flagged = false;
    this.started = false;
    this.emit();
  }

  emit() {
    if (this.onTick) this.onTick(this.snapshot());
  }

  snapshot() {
    return {
      enabled: this.enabled,
      running: this.running,
      active: this.active,
      remaining: { ...this.remaining },
      flagged: this.flagged,
    };
  }

  ensureStarted(color) {
    if (!this.enabled || this.running) return;
    this.active = color;
    this.start();
  }

  start() {
    if (!this.enabled || this.running) return;
    this.running = true;
    this.started = true;
    this.last = performance.now();
    this.interval = setInterval(() => this.tick(), TICK_INTERVAL);
    this.emit();
  }

  tick() {
    if (!this.running || !this.active) return;
    const now = performance.now();
    const delta = now - this.last;
    this.last = now;
    this.remaining[this.active] = Math.max(0, this.remaining[this.active] - delta);
    if (this.remaining[this.active] <= 0 && !this.flagged) {
      this.flagged = true;
      const color = this.active;
      this.stop();
      this.emit();
      if (this.onFlag) this.onFlag(color);
      return;
    }
    this.emit();
  }

  press(color, nextColor) {
    if (!this.enabled) {
      this.active = nextColor;
      this.emit();
      return;
    }
    if (!this.running) {
      this.active = color;
      this.start();
    } else {
      this.tick();
    }
    if (this.flagged) return;
    this.remaining[color] = Math.min(this.base + this.increment * 200, this.remaining[color] + this.increment);
    this.active = nextColor;
    this.last = performance.now();
    this.emit();
  }

  pause() {
    if (!this.running) return;
    this.tick();
    this.running = false;
    clearInterval(this.interval);
    this.interval = null;
    this.emit();
  }

  resume() {
    if (!this.enabled || this.running || this.flagged || !this.active || !this.started) return;
    this.start();
  }

  stop() {
    this.running = false;
    clearInterval(this.interval);
    this.interval = null;
    this.emit();
  }

  setActive(color) {
    this.active = color;
    this.emit();
  }
}

export function formatClock(ms, enabled = true) {
  if (!enabled) return '∞';
  const clamped = Math.max(0, ms);
  if (clamped < 20000) {
    const seconds = clamped / 1000;
    return seconds < 10 ? seconds.toFixed(1) : Math.ceil(seconds).toString();
  }
  const totalSeconds = Math.ceil(clamped / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

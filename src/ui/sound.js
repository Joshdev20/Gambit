export class SoundManager {
  constructor(enabled = true) {
    this.enabled = enabled;
    this.context = null;
    this.noiseBuffer = null;
  }

  setEnabled(enabled) {
    this.enabled = enabled;
  }

  ensureContext() {
    if (this.context) return this.context;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    this.context = new AudioContext();
    const length = Math.floor(this.context.sampleRate * 0.2);
    this.noiseBuffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
    return this.context;
  }

  unlock() {
    const context = this.ensureContext();
    if (context && context.state === 'suspended') context.resume();
  }

  tone({ frequency = 440, endFrequency = null, duration = 0.08, type = 'sine', gain = 0.05, delay = 0 }) {
    const context = this.ensureContext();
    if (!context) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const amp = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), start + duration);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(amp).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  noise({ duration = 0.09, gain = 0.06, delay = 0 }) {
    const context = this.ensureContext();
    if (!context || !this.noiseBuffer) return;
    const start = context.currentTime + delay;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const amp = context.createGain();
    source.buffer = this.noiseBuffer;
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.9;
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter).connect(amp).connect(context.destination);
    source.start(start);
    source.stop(start + duration + 0.02);
  }

  play(event) {
    if (!this.enabled) return;
    this.unlock();
    switch (event) {
      case 'move':
        this.noise({ duration: 0.035, gain: 0.025 });
        this.tone({ frequency: 300, endFrequency: 200, duration: 0.055, type: 'triangle', gain: 0.06 });
        break;
      case 'capture':
        this.noise({ gain: 0.055 });
        this.tone({ frequency: 150, endFrequency: 90, duration: 0.1, type: 'sine', gain: 0.07 });
        break;
      case 'castle':
        this.tone({ frequency: 300, endFrequency: 220, duration: 0.05, type: 'triangle', gain: 0.045 });
        this.tone({ frequency: 260, endFrequency: 190, duration: 0.06, type: 'triangle', gain: 0.04, delay: 0.07 });
        break;
      case 'check':
        this.tone({ frequency: 620, duration: 0.09, type: 'sine', gain: 0.045 });
        this.tone({ frequency: 880, duration: 0.12, type: 'sine', gain: 0.04, delay: 0.09 });
        break;
      case 'promote':
        [523, 659, 784, 1047].forEach((frequency, index) =>
          this.tone({ frequency, duration: 0.12, type: 'triangle', gain: 0.04, delay: index * 0.06 }),
        );
        break;
      case 'gameEnd':
        [392, 494, 587].forEach((frequency, index) =>
          this.tone({ frequency, duration: 0.5, type: 'sine', gain: 0.035, delay: index * 0.08 }),
        );
        break;
      case 'illegal':
        this.tone({ frequency: 110, endFrequency: 80, duration: 0.12, type: 'sawtooth', gain: 0.025 });
        break;
      case 'notify':
        this.tone({ frequency: 880, duration: 0.07, type: 'sine', gain: 0.03 });
        break;
      default:
        break;
    }
  }
}

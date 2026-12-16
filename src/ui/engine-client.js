export class EngineClient {
  constructor({ onUnavailable } = {}) {
    this.worker = null;
    this.requests = new Map();
    this.seq = 0;
    this.available = false;
    this.onUnavailable = onUnavailable;
    this.spawn();
  }

  spawn() {
    try {
      this.worker = new Worker(new URL('../ai/worker.js', import.meta.url), { type: 'module' });
      this.worker.addEventListener('message', (event) => this.handleMessage(event.data));
      this.worker.addEventListener('error', (event) => {
        console.warn('Engine worker error', event.message);
        this.failAll(new Error(event.message || 'Engine worker failed'));
        this.available = false;
        if (this.onUnavailable) this.onUnavailable();
      });
      this.available = true;
    } catch (error) {
      console.warn('Unable to start engine worker', error);
      this.available = false;
      if (this.onUnavailable) this.onUnavailable();
    }
  }

  handleMessage(data) {
    if (!data || data.id === undefined) return;
    const request = this.requests.get(data.id);
    if (!request) return;
    if (data.type === 'info') {
      if (request.onInfo) request.onInfo(data);
      return;
    }
    if (data.type === 'result') {
      this.requests.delete(data.id);
      request.resolve(data);
      return;
    }
    if (data.type === 'error') {
      this.requests.delete(data.id);
      request.reject(new Error(data.message || 'Engine error'));
    }
  }

  failAll(error) {
    for (const request of this.requests.values()) request.reject(error);
    this.requests.clear();
  }

  request(command, payload, { onInfo } = {}) {
    if (!this.worker) return Promise.reject(new Error('Engine unavailable'));
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.requests.set(id, { resolve, reject, onInfo });
      this.worker.postMessage({ id, command, ...payload });
    });
  }

  search(payload, options) {
    return this.request('search', payload, options);
  }

  analyze(payload, options) {
    return this.request('analyze', payload, options);
  }

  stop() {
    if (this.worker) this.worker.postMessage({ command: 'stop' });
  }

  restart() {
    if (this.worker) this.worker.terminate();
    this.failAll(new Error('Engine restarted'));
    this.worker = null;
    this.spawn();
  }

  destroy() {
    if (this.worker) this.worker.terminate();
    this.worker = null;
    this.failAll(new Error('Engine disposed'));
  }
}

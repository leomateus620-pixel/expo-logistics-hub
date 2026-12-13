// One mono 50 ms packet. Integrate across frame boundaries, including 44.1 kHz devices.
class FenasojaInput extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.elapsed = this.index = this.sum = this.square = 0;
    this.packet = new Int16Array(800);
  }
  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    for (const sample of input) {
      let left = 1;
      while (left > 1e-7) {
        const dt = Math.min(this.ratio - this.elapsed, left);
        this.sum += sample * dt;
        this.elapsed += dt;
        left -= dt;
        if (this.elapsed + 1e-7 < this.ratio) continue;
        const x = Math.max(-1, Math.min(1, this.sum / this.ratio));
        this.packet[this.index++] = Math.round(x * (x < 0 ? 32768 : 32767));
        this.square += x * x;
        this.elapsed = this.sum = 0;
        if (this.index === this.packet.length) {
          const bytes = this.packet.buffer;
          this.port.postMessage({ bytes, rms: Math.sqrt(this.square / this.index) }, [bytes]);
          this.packet = new Int16Array(800);
          this.index = this.square = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('fenasoja-input', FenasojaInput);

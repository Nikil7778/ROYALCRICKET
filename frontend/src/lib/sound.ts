class RoyalSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = localStorage.getItem('rcda_muted') === 'true';

  isMuted() {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    localStorage.setItem('rcda_muted', String(this.muted));
    return this.muted;
  }

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'triangle', gainVal = 0.08, delay = 0) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playCardFlip() {
    this.tone(520, 0.09, 'sine', 0.05, 0);
    this.tone(780, 0.11, 'triangle', 0.04, 0.04);
  }

  playCardPick() {
    this.tone(440, 0.18, 'triangle', 0.09, 0);
    this.tone(554.37, 0.18, 'triangle', 0.08, 0.06);
    this.tone(659.25, 0.25, 'sine', 0.1, 0.12);
    this.tone(880, 0.35, 'sine', 0.07, 0.18);
  }

  playPass() {
    this.tone(320, 0.14, 'sine', 0.06, 0);
    this.tone(240, 0.18, 'sine', 0.05, 0.07);
  }

  playCategoryTransition() {
    this.tone(392, 0.22, 'triangle', 0.09, 0);
    this.tone(493.88, 0.22, 'triangle', 0.09, 0.1);
    this.tone(587.33, 0.35, 'triangle', 0.1, 0.2);
    this.tone(783.99, 0.55, 'sine', 0.1, 0.32);
  }

  playTeamSubmit() {
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99];
    notes.forEach((f, idx) => {
      this.tone(f, 0.45, idx % 2 === 0 ? 'triangle' : 'sine', 0.08, idx * 0.09);
    });
  }
}

export const soundEngine = new RoyalSoundEngine();


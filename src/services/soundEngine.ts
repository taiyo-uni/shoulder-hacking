/**
 * Web Audio API によるプロシージャル音源エンジン。
 * 外部音声ファイルを使わずにタイピング音・心拍音・警告音・各種SEを生成する。
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private typingTimerId: number | null = null;
  private heartbeatTimerId: number | null = null;
  private isMuted = false;

  /**
   * ユーザー操作（初回タップ）のタイミングで呼び出して AudioContext を有効化する
   */
  public unlock(): void {
    if (typeof window === 'undefined') return;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (muted) {
      this.stopAllLoops();
    }
  }

  public startTypingLoop(): void {
    this.stopTypingLoop();
    if (this.isMuted || !this.ctx) return;

    const scheduleNext = () => {
      if (this.isMuted || !this.ctx) return;
      this.playTypingClick();
      // ランダムな打鍵間隔で自然なタイピング音を演出
      const nextDelay = 85 + Math.random() * 145;
      this.typingTimerId = window.setTimeout(scheduleNext, nextDelay);
    };

    scheduleNext();
  }

  public stopTypingLoop(): void {
    if (this.typingTimerId !== null) {
      window.clearTimeout(this.typingTimerId);
      this.typingTimerId = null;
    }
  }

  public startHeartbeatLoop(bpm: number): void {
    this.stopHeartbeatLoop();
    if (this.isMuted || !this.ctx) return;

    const intervalMs = Math.max(320, Math.round(60000 / bpm));

    const beat = () => {
      if (this.isMuted || !this.ctx) return;
      this.playHeartbeatPulse();
      this.heartbeatTimerId = window.setTimeout(beat, intervalMs);
    };

    beat();
  }

  public stopHeartbeatLoop(): void {
    if (this.heartbeatTimerId !== null) {
      window.clearTimeout(this.heartbeatTimerId);
      this.heartbeatTimerId = null;
    }
  }

  public stopAllLoops(): void {
    this.stopTypingLoop();
    this.stopHeartbeatLoop();
  }

  public playTurnAlert(): void {
    if (this.isMuted || !this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.14);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playCaughtAlarm(): void {
    this.stopAllLoops();
    if (this.isMuted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // 2段の警告ブザー
    [0, 0.18].forEach((offset, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      const baseFreq = idx === 0 ? 880 : 620;
      osc.frequency.setValueAtTime(baseFreq, now + offset);
      osc.frequency.linearRampToValueAtTime(baseFreq * 0.72, now + offset + 0.16);

      gain.gain.setValueAtTime(0.14, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.19);
    });
  }

  public playCharRevealed(): void {
    if (this.isMuted || !this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1174, now + 0.045);

    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playBonusChime(isCloseCall: boolean): void {
    if (this.isMuted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = isCloseCall ? [988, 1318, 1568] : [784, 1046];

    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.19);
    });
  }

  public playClearFanfare(): void {
    this.stopAllLoops();
    if (this.isMuted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.085;
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  public playTimeoutSound(): void {
    this.stopAllLoops();
    if (this.isMuted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [392, 330, 261.63];

    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + i * 0.12;
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  private playTypingClick(): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1700 + Math.random() * 900, now);
    filter.Q.setValueAtTime(2.6, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.04 + Math.random() * 0.025, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.03);
  }

  private playHeartbeatPulse(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // 1拍目（ドク）と2拍目（クン）
    [
      { offset: 0, freq: 72, peak: 0.22, dur: 0.14 },
      { offset: 0.16, freq: 58, peak: 0.15, dur: 0.13 },
    ].forEach(({ offset, freq, peak, dur }) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(34, now + offset + dur);

      gain.gain.setValueAtTime(peak, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.02);
    });
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const length = Math.floor(this.ctx.sampleRate * 0.05);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  public dispose(): void {
    this.stopAllLoops();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

/**
 * Web Audio API によるプロシージャル音源エンジン。
 * - ATTACK SAFE中: タイピング音
 * - 予兆 / AIハッカー覗き見時: 微かな衣擦れ音（警告電子音は使わない）
 * - 解析率75%以上（ATTACK）: 予兆とは無関係にうっすら鳴る緊張心拍音
 * - DEFEND中: ノードタップ音・空振り音・フェイント音
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private rustleBuffer: AudioBuffer | null = null;
  private typingTimerId: number | null = null;
  private heartbeatTimerId: number | null = null;
  private isMuted = false;

  public unlock(): void {
    if (typeof window === 'undefined') return;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.createNoiseBuffers();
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
      const nextDelay = 85 + Math.random() * 140;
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

  public startTensionHeartbeatLoop(bpm: number): void {
    this.stopTensionHeartbeatLoop();
    if (this.isMuted || !this.ctx) return;

    const intervalMs = Math.max(380, Math.round(60000 / bpm));

    const beat = () => {
      if (this.isMuted || !this.ctx) return;
      this.playSoftHeartbeatPulse();
      this.heartbeatTimerId = window.setTimeout(beat, intervalMs);
    };

    beat();
  }

  public stopTensionHeartbeatLoop(): void {
    if (this.heartbeatTimerId !== null) {
      window.clearTimeout(this.heartbeatTimerId);
      this.heartbeatTimerId = null;
    }
  }

  public stopAllLoops(): void {
    this.stopTypingLoop();
    this.stopTensionHeartbeatLoop();
  }

  public playClothRustle(volume = 0.065): void {
    if (this.isMuted || !this.ctx || !this.rustleBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.rustleBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(840, now + 0.14);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.28);
    filter.Q.setValueAtTime(1.1, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.29);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.31);
  }

  /**
   * 防衛側フェイント時の短い咳払い・身じろぎ音
   */
  public playFeintCough(): void {
    if (this.isMuted || !this.ctx || !this.rustleBuffer) return;
    const now = this.ctx.currentTime;

    [
      { offset: 0, freq: 380, peak: 0.11, dur: 0.12 },
      { offset: 0.14, freq: 440, peak: 0.08, dur: 0.11 },
    ].forEach(({ offset, freq, peak, dur }) => {
      if (!this.ctx || !this.rustleBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.rustleBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq, now + offset);
      filter.Q.setValueAtTime(2.2, now + offset);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(peak, now + offset + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now + offset);
      src.stop(now + offset + dur + 0.02);
    });
  }

  public playNodeTap(): void {
    if (this.isMuted || !this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.045);

    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playWhiffSound(): void {
    if (this.isMuted || !this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.24);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playCaughtAlarm(): void {
    this.stopAllLoops();
    if (this.isMuted || !this.ctx) return;
    const now = this.ctx.currentTime;

    [0, 0.18].forEach((offset, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      const baseFreq = idx === 0 ? 880 : 620;
      osc.frequency.setValueAtTime(baseFreq, now + offset);
      osc.frequency.linearRampToValueAtTime(baseFreq * 0.72, now + offset + 0.16);

      gain.gain.setValueAtTime(0.13, now + offset);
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

    gain.gain.setValueAtTime(0.055, now);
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

      gain.gain.setValueAtTime(0.085, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.19);
    });
  }

  public playVictoryFanfare(): void {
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

      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  public playDefeatSound(): void {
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
    filter.frequency.setValueAtTime(1650 + Math.random() * 900, now);
    filter.Q.setValueAtTime(2.6, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.042 + Math.random() * 0.025, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.03);
  }

  private playSoftHeartbeatPulse(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    [
      { offset: 0, freq: 68, peak: 0.08, dur: 0.14 },
      { offset: 0.16, freq: 54, peak: 0.05, dur: 0.13 },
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

  private createNoiseBuffers(): void {
    if (!this.ctx) return;

    const clickLen = Math.floor(this.ctx.sampleRate * 0.05);
    const clickBuf = this.ctx.createBuffer(1, clickLen, this.ctx.sampleRate);
    const clickData = clickBuf.getChannelData(0);
    for (let i = 0; i < clickLen; i += 1) {
      clickData[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = clickBuf;

    const rustleLen = Math.floor(this.ctx.sampleRate * 0.34);
    const rustleBuf = this.ctx.createBuffer(1, rustleLen, this.ctx.sampleRate);
    const rustleData = rustleBuf.getChannelData(0);
    for (let i = 0; i < rustleLen; i += 1) {
      const prev = i > 0 ? rustleData[i - 1] : 0;
      rustleData[i] = prev * 0.55 + (Math.random() * 2 - 1) * 0.45;
    }
    this.rustleBuffer = rustleBuf;
  }

  public dispose(): void {
    this.stopAllLoops();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

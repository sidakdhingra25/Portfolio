/**
 * Procedural Web Audio paper synthesizer combining a soft paper-flex friction
 * bed with irregular high-frequency crease snaps for realistic unfold/crumple foley.
 */
class PaperAudio {
  private ctx: AudioContext | null = null
  private muted = false
  private noiseBuffer: AudioBuffer | null = null
  private masterBus: GainNode | null = null

  setMuted(muted: boolean) {
    this.muted = muted
    if (muted && this.masterBus && this.ctx) {
      this.masterBus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02)
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx()
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume()
      }
      if (!this.masterBus) {
        this.masterBus = this.ctx.createGain()
        this.masterBus.gain.value = 1
        this.masterBus.connect(this.ctx.destination)
      }
      if (!this.noiseBuffer) {
        const len = Math.floor(this.ctx.sampleRate * 2.0)
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
        const data = buf.getChannelData(0)
        // Slightly warm pink-ish noise for natural paper fiber texture
        let b0 = 0
        let b1 = 0
        let b2 = 0
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1
          b0 = 0.997 * b0 + white * 0.029
          b1 = 0.985 * b1 + white * 0.032
          b2 = 0.95 * b2 + white * 0.048
          data[i] = (b0 + b1 + b2 + white * 0.52) * 0.65
        }
        this.noiseBuffer = buf
      }
      return this.ctx
    } catch {
      return null
    }
  }

  private scheduleSnap(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    duration: number,
    freq: number,
    q: number,
    peakGain: number
  ) {
    if (!this.noiseBuffer) return

    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const offset = Math.random() * Math.max(0.1, this.noiseBuffer.duration - duration - 0.05)

    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.setValueAtTime(900, startTime)

    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(freq, startTime)
    bp.frequency.exponentialRampToValueAtTime(Math.max(700, freq * 0.65), startTime + duration)
    bp.Q.value = q

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, startTime)
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.003)
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)

    src.connect(hp)
    hp.connect(bp)
    bp.connect(gain)
    gain.connect(dest)

    src.start(startTime, offset, duration)
  }

  private schedulePaperBed(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    duration: number,
    startFreq: number,
    endFreq: number,
    peakGain: number
  ) {
    if (!this.noiseBuffer) return

    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const offset = Math.random() * Math.max(0.1, this.noiseBuffer.duration - duration - 0.05)

    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(startFreq, startTime)
    bp.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration)
    bp.Q.value = 0.85

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, startTime)
    gain.gain.linearRampToValueAtTime(peakGain, startTime + duration * 0.25)
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)

    src.connect(bp)
    bp.connect(gain)
    gain.connect(dest)

    src.start(startTime, offset, duration)
  }

  playRustle() {
    const ctx = this.ensureContext()
    if (!ctx || !this.masterBus) return

    this.masterBus.gain.setValueAtTime(1, ctx.currentTime)
    const now = ctx.currentTime

    // Crisp, airy paper rustle shared for both discarding and restoring
    this.schedulePaperBed(ctx, this.masterBus, now, 0.5, 1300, 2900, 0.042)
    const popTimes = [0.02, 0.1, 0.21, 0.33]
    popTimes.forEach((delay, idx) => {
      this.scheduleSnap(
        ctx,
        this.masterBus!,
        now + delay,
        0.022 + Math.random() * 0.014,
        2400 + idx * 320 + Math.random() * 450,
        1.7,
        0.046 - idx * 0.006
      )
    })
  }

  playFreshSheet() {
    const ctx = this.ensureContext()
    if (!ctx || !this.masterBus) return

    this.masterBus.gain.setValueAtTime(1, ctx.currentTime)
    const now = ctx.currentTime
    // Soft paper-glide brush when sliding a new blank sheet onto the desk
    this.schedulePaperBed(ctx, this.masterBus, now, 0.22, 950, 2200, 0.024)
  }
}

export const paperAudio = new PaperAudio()

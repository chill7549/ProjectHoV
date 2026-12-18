type Cue = 'click' | 'start' | 'station' | 'hit' | 'miss' | 'flute' |
  'score' | 'win' | 'lose' | 'blend' | 'scan' | 'swing'

/** All samples are synthesized locally. The audio context is created on a gesture. */
export class Sound {
  private context?: AudioContext
  private output?: GainNode
  private air?: AudioBuffer
  private track?: AudioBuffer
  private rolling?: { source: AudioBufferSourceNode, volume: GainNode }
  private inTrain = false
  private enabled = false

  enable(on: boolean) {
    if (on && !this.context) {
      if (typeof AudioContext === 'undefined') return
      try {
        const ctx = this.context = new AudioContext()
        this.output = ctx.createGain()
        this.output.gain.value = 0
        this.output.connect(ctx.destination)
        this.air = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .6), ctx.sampleRate)
        const samples = this.air.getChannelData(0)
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
      } catch {
        // Audio device access is optional, including in embedded browsers.
        return
      }
    }
    const ctx = this.context
    if (!ctx || !this.output) return
    if (on && ctx.state !== 'running') void ctx.resume().catch(() => {})
    this.enabled = on
    this.output.gain.setTargetAtTime(on ? .46 : 0, ctx.currentTime, .009)
    this.train(this.inTrain)
  }

  private railBed(ctx: AudioContext) {
    // Five wheel beats per loop, each with a softer second tap. Integer cycles
    // keep the motor's two low harmonics continuous across the loop boundary.
    const buffer = ctx.createBuffer(1, 6 * ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    const tau = Math.PI * 2
    let rumble = 0, hiss = 0
    for (let i = 0; i < data.length; i++) {
      const t = i / ctx.sampleRate
      const white = Math.random() * 2 - 1
      rumble += (white - rumble) * .024
      hiss += (white - hiss) * .23
      const sway = Math.sin(tau * t / 3)
      const beat = t % 1.2
      const click = Math.exp(-beat * 36) + (beat > .137 ? .68 * Math.exp(-36 * (beat - .137)) : 0)
      data[i] = rumble * (.97 + .12 * sway) + hiss * (.045 + click * .52)
        + .038 * Math.sin(tau * 73 * t + sway)
        + .025 * Math.sin(tau * 146 * t + 2 * sway)
        + click * .084 * Math.sin(tau * 116 * t)
    }
    return buffer
  }

  train(on: boolean) {
    this.inTrain = on
    const ctx = this.context
    if (!ctx || !this.output) return
    if (!on || !this.enabled) {
      if (this.rolling) {
        const { source, volume } = this.rolling
        volume.gain.setTargetAtTime(0, ctx.currentTime, .041)
        source.stop(ctx.currentTime + .28)
        this.rolling = undefined
      }
      return
    }
    if (this.rolling) return
    const source = ctx.createBufferSource()
    source.buffer = this.track ??= this.railBed(ctx)
    source.loop = true
    const volume = ctx.createGain()
    volume.gain.value = 0
    volume.gain.setTargetAtTime(.29, ctx.currentTime, .32)
    source.connect(volume).connect(this.output)
    source.start()
    this.rolling = { source, volume }
  }

  play(cue: Cue) {
    const ctx = this.context, output = this.output
    if (!this.enabled || !ctx || !output) return
    const now = ctx.currentTime + .004
    const envelope = (at: number, length: number, peak: number, attack: number) => {
      const node = ctx.createGain()
      node.gain.setValueAtTime(0, at)
      node.gain.linearRampToValueAtTime(peak, at + attack)
      node.gain.exponentialRampToValueAtTime(.0001, at + length)
      node.connect(output)
      return node
    }
    const tone = (hz: number, delay: number, length: number, peak: number,
      wave: OscillatorType = 'sine', end = hz, attack = .006) => {
      const at = now + delay
      const osc = ctx.createOscillator()
      osc.type = wave
      osc.frequency.setValueAtTime(hz, at)
      if (hz !== end) osc.frequency.exponentialRampToValueAtTime(end, at + length * .78)
      osc.connect(envelope(at, length, peak, attack))
      osc.start(at)
      osc.stop(at + length + .005)
    }
    const air = (low: number, high: number, delay: number, length: number, peak: number) => {
      const at = now + delay
      const source = ctx.createBufferSource()
      source.buffer = this.air!
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = .86
      filter.frequency.setValueAtTime(low, at)
      filter.frequency.exponentialRampToValueAtTime(high, at + length * .75)
      source.connect(filter).connect(envelope(at, length, peak, length * .2))
      source.start(at)
      source.stop(at + length)
    }
    const chime = (notes: number[], spacing: number, length: number) => {
      notes.forEach((hz, i) => {
        const at = i * spacing
        tone(hz, at, length, .235)
        tone(hz * 2.008, at, length * .48, .046)
        tone(hz / 2, at, length * .75, .065, 'triangle')
      })
    }
    switch (cue) {
      case 'click':
        tone(680, 0, .072, .17, 'triangle', 960)
        tone(1260, .018, .045, .075)
        break
      case 'start':
        chime([392, 523.25, 659.25, 1046.5], .086, .42)
        break
      case 'station':
        chime([659.25, 880, 739.99, 1108.73], .18, .86)
        break
      case 'hit':
        air(2600, 320, 0, .115, .56)
        tone(225, 0, .19, .55, 'sine', 53)
        tone(495, .025, .094, .18, 'triangle', 191)
        tone(1046, .067, .215, .155)
        break
      case 'miss':
        air(1400, 400, 0, .17, .24)
        tone(370, 0, .141, .21, 'triangle', 239)
        tone(248, .105, .28, .24, 'triangle', 139)
        break
      case 'flute':
        air(980, 2800, 0, .22, .17)
        tone(705, 0, .09, .158, 'sine', 1300, .025)
        tone(1295, .043, .243, .217, 'sine', 910, .023)
        tone(2580, .046, .18, .031, 'sine', 1820, .018)
        break
      case 'score':
        chime([987.77, 1318.51], .067, .305)
        break
      case 'win':
        chime([523.25, 659.25, 783.99, 1046.5, 1318.51], .116, .81)
        tone(392, .464, .95, .19, 'triangle')
        tone(523.25, .464, 1, .17)
        break
      case 'lose':
        chime([493.88, 440, 369.99, 246.94], .173, .5)
        tone(185, .515, .78, .23, 'triangle', 163)
        break
      case 'blend':
        air(2400, 480, 0, .35, .27)
        tone(826, 0, .33, .19, 'sine', 310, .04)
        tone(1235, .041, .32, .1, 'sine', 465, .04)
        break
      case 'scan':
        tone(485, 0, .226, .175, 'sine', 1260, .046)
        tone(1480, .159, .36, .165)
        tone(1480, .257, .36, .065)
        break
      case 'swing':
        air(470, 3200, 0, .127, .57)
        air(3200, 530, .044, .163, .32)
        tone(260, .007, .135, .175, 'triangle', 91, .027)
        break
    }
  }
}

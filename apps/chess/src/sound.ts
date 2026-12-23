import { get } from './store.ts'
let ctx: AudioContext | null = null
/** A soft wooden tap for a step, two for a jump. */
export function tap(kind: 'step' | 'jump' | 'good' | 'bad') {
  if (!get().settings.sound) return
  try {
    ctx ??= new AudioContext()
    const notes = { step: [220], jump: [220, 165], good: [392, 523], bad: [147] }[kind]
    notes.forEach((f, i) => {
      const t = ctx!.currentTime + i * 0.09
      const o = ctx!.createOscillator()
      const g = ctx!.createGain()
      o.type = 'triangle'
      o.frequency.setValueAtTime(f, t)
      o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.1)
      g.gain.setValueAtTime(0.12, t)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14)
      o.connect(g).connect(ctx!.destination)
      o.start(t)
      o.stop(t + 0.16)
    })
  } catch { /* No sound is fine. */ }
}

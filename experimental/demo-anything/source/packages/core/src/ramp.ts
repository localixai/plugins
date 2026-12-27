/**
 * A value that moves in eased steps: a start value plus, for each step, its change spread over
 * [start, end] by an easing curve. Steps never overlap, so the value is continuous and each step
 * starts where the last one ended. The same ramp is evaluated here (to plan and to test) and
 * printed as an ffmpeg expression (to render), flat, with no nesting that could run deep.
 */
const EASINGS = ['cubic', 'smoother', 'linear'] as const
type Easing = (typeof EASINGS)[number]

export interface RampStep {
  readonly start: number
  readonly end: number
  readonly delta: number
}

export interface Ramp {
  readonly initial: number
  readonly easing: Easing
  readonly steps: readonly RampStep[]
}

const clip01 = (u: number): number => Math.min(1, Math.max(0, u))

/** Each curve as a function and as the same formula in ffmpeg's expression language. */
const CURVES: {
  readonly [K in Easing]: {
    readonly at: (u: number) => number
    readonly expr: (u: string) => string
  }
} = {
  cubic: {
    at: (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2),
    expr: (u) => `if(lt(${u},0.5),4*pow(${u},3),1-pow(2-2*${u},3)/2)`,
  },
  smoother: {
    at: (u) => u * u * u * (u * (u * 6 - 15) + 10),
    expr: (u) => `pow(${u},3)*(${u}*(${u}*6-15)+10)`,
  },
  linear: { at: (u) => u, expr: (u) => u },
}

export const ease = (easing: Easing, u: number): number => CURVES[easing].at(clip01(u))

const progress = (step: RampStep, t: number): number =>
  step.end <= step.start ? (t >= step.start ? 1 : 0) : (t - step.start) / (step.end - step.start)

export const rampAt = (ramp: Ramp, t: number): number =>
  ramp.steps.reduce(
    (value, step) => value + step.delta * ease(ramp.easing, progress(step, t)),
    ramp.initial,
  )

const fixed = (n: number): string => {
  const text = n.toFixed(4).replace(/\.?0+$/, '')
  return text === '-0' ? '0' : text
}

/**
 * The ramp as an ffmpeg expression of `time` (an expression in seconds, such as `t` or
 * `in/60`); `factor` scales every value, and `ms` says the ramp's times are milliseconds.
 */
export const rampExpr = (ramp: Ramp, time: string, factor = 1): string => {
  const terms = ramp.steps
    .filter((step) => step.delta !== 0)
    .map((step) => {
      const start = step.start / 1000
      const length = Math.max((step.end - step.start) / 1000, 0.001)
      const u = `clip((${time}-${fixed(start)})/${fixed(length)},0,1)`
      return `${fixed(step.delta * factor)}*(${CURVES[ramp.easing].expr(u)})`
    })
  return [fixed(ramp.initial * factor), ...terms].join('+').replaceAll('+-', '-')
}

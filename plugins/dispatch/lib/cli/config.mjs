// `dispatch config`: the settings in effect, where each came from, and how to change them.
import { OPTIONS } from '../settings.mjs'
import { readState } from '../state.mjs'

export function cmdConfig(ctx, _opts, out) {
  const { values, sources } = ctx.settings
  out('dispatch settings (change them in /config, or: claude plugin configure dispatch@localix-lab):')
  for (const [name, spec] of Object.entries(OPTIONS)) out(`- ${spec.key} = ${values[name]}  (${sources[name]})`)
  const own = ctx.sid ? readState(ctx.data, ctx.sid).max : 0
  if (own) out(`this session's own limit: ${own} (\`dispatch max default\` returns it to max_agents)`)
  out(`data: ${ctx.data}`)
}

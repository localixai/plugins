// Rules about which model runs where, and how hard it thinks.
import { DOCS, SCOPES, WRITABLE, effective, listNames, mainModel, mainParsed, modelFamily, truthy } from './common.mjs'

const costly = (family) => family === 'opus' || family === 'fable'

export const modelRules = [
  {
    id: 'explore-default-model',
    since: '2.1.251',
    run(s) {
      if ([...s.agents.user, ...s.agents.project].some((a) => a.name === 'Explore')) return null
      if (truthy(s.env.CLAUDE_CODE_DISABLE_EXPLORE_PLAN_AGENTS)) return null
      if (truthy(s.env.CLAUDE_CODE_SUBAGENT_MODEL_FORCE)) return null
      // Explore takes the main conversation's model; under Fable it runs on Opus or stays on Fable.
      const family = mainParsed(s)?.family ?? null
      if (family && !costly(family)) return null
      const main = mainModel(s) ?? 'your plan’s default'
      return {
        severity: 'info',
        title: 'Built-in Explore agent has no override',
        detail:
          `The built-in Explore agent runs on the main conversation's model (${main}) for read-only search. ` +
          'When the main model is Fable, Explore runs on Opus with a Claude subscription, a Console account ' +
          'or a gateway on ANTHROPIC_BASE_URL, and stays on Fable on the cloud providers. ' +
          'A user or project agent named Explore overrides it; the shipped template pins Haiku ' +
          'and read-only tools. Skip this if your search quality needs a stronger model.',
        doc: `${DOCS.subagents}#built-in-subagents`,
        fixes: [{ scope: 'user', template: 'Explore' }],
      }
    },
  },
  {
    id: 'subagent-model-force',
    since: '2.1.257',
    run(s) {
      if (!truthy(s.env.CLAUDE_CODE_SUBAGENT_MODEL_FORCE)) return null
      return {
        severity: 'warn',
        title: 'Every subagent is forced onto one model',
        detail:
          `CLAUDE_CODE_SUBAGENT_MODEL_FORCE ignores each agent's own model, including agents that ` +
          `need to reason (Plan, reviewers). Forced model: ${s.env.CLAUDE_CODE_SUBAGENT_MODEL ?? 'the main model'}. ` +
          'Prefer pinning cheap models on search and test agents through their frontmatter.',
        doc: `${DOCS.subagents}#run-every-subagent-on-one-model`,
      }
    },
  },
  {
    id: 'subagent-model-unset',
    since: '2.1.251',
    run(s) {
      if (s.env.CLAUDE_CODE_SUBAGENT_MODEL) return null
      const family = modelFamily(mainModel(s))
      if (family === 'sonnet' || family === 'haiku') return null
      return {
        severity: 'info',
        title: 'Subagents inherit the main model',
        detail:
          `The main model is ${mainModel(s) ?? 'the default'}, so general-purpose subagents run on it too. ` +
          'Setting CLAUDE_CODE_SUBAGENT_MODEL (for example to sonnet) in the `env` block of ' +
          'settings.json moves them down without forcing agents that name their own model. On its own it ' +
          'does not move the built-in Explore and Plan agents: CLAUDE_CODE_SUBAGENT_MODEL_FORCE does, for ' +
          'every subagent, and an agent file named Explore replaces that one.',
        doc: `${DOCS.subagents}#choose-a-model`,
        fixes: [{ scope: 'user', ops: [{ op: 'set', key: 'env.CLAUDE_CODE_SUBAGENT_MODEL', value: 'sonnet' }] }],
      }
    },
  },
  {
    id: 'agents-inherit-model',
    run(s) {
      // Order (sub-agents.md#choose-a-model): the call's model, the agent's `model` (`inherit` is the
      // main model), then CLAUDE_CODE_SUBAGENT_MODEL; the FORCE variable overrides all of them and has
      // its own rule.
      if (truthy(s.env.CLAUDE_CODE_SUBAGENT_MODEL_FORCE)) return null
      const fallback = s.env.CLAUDE_CODE_SUBAGENT_MODEL && s.env.CLAUDE_CODE_SUBAGENT_MODEL !== 'inherit'
        ? s.env.CLAUDE_CODE_SUBAGENT_MODEL
        : null
      const agents = [...s.agents.user, ...s.agents.project]
      const onMain = agents.filter((a) => a.model === 'inherit' || (!a.model && !fallback)).map((a) => a.name)
      const onFallback = costly(modelFamily(fallback)) ? agents.filter((a) => !a.model).map((a) => a.name) : []
      if (!onMain.length && !onFallback.length) return null
      const parts = []
      if (onMain.length) {
        parts.push(`${listNames(onMain)} ${onMain.length === 1 ? 'runs' : 'run'} on the main conversation's model ` +
          `(${mainModel(s) ?? 'the default'}): \`model: inherit\`${fallback ? '' : ', or no `model` while CLAUDE_CODE_SUBAGENT_MODEL is unset'}.`)
      }
      if (onFallback.length) {
        parts.push(`${listNames(onFallback)} set${onFallback.length === 1 ? 's' : ''} no \`model\`, so ` +
          `CLAUDE_CODE_SUBAGENT_MODEL puts ${onFallback.length === 1 ? 'it' : 'them'} on ${fallback}.`)
      }
      return {
        severity: 'info',
        title: onFallback.length && !onMain.length
          ? `Custom agents run on ${fallback} through CLAUDE_CODE_SUBAGENT_MODEL`
          : 'Custom agents run on the main model',
        detail:
          `${parts.join(' ')} Pin \`model: haiku\` or \`sonnet\` on agents that only search, run commands ` +
          'or summarise; leave reasoning-heavy agents on the larger model.',
        doc: `${DOCS.subagents}#choose-a-model`,
      }
    },
  },
  {
    id: 'main-model-expensive',
    run(s) {
      if (!costly(modelFamily(mainModel(s)))) return null
      return {
        severity: 'info',
        title: `The default model is ${mainModel(s)}`,
        detail:
          'The docs name Opus left as the default as a usual cause of unexpectedly high spend. For most ' +
          'coding work Sonnet is enough (`/model sonnet`, or `model` in settings). ' +
          'Keep the larger model if the work needs it throughout.',
        doc: `${DOCS.costs}#choose-the-right-model`,
      }
    },
  },
  {
    id: 'fast-mode-enabled',
    run(s) {
      const fast = effective(s, (sc) => s.settings[sc].fastMode)
      const optIn = effective(s, (sc) => s.settings[sc].fastModePerSessionOptIn).value === true
      if (fast.value !== true || optIn) return null
      return {
        severity: 'warn',
        title: 'Fast mode starts on in every session',
        detail:
          `\`fastMode: true\` is saved in ${fast.scope} settings. Fast mode costs more per token (on the ` +
          'Anthropic API it runs on Fable 5.2, Opus 5.5 and Opus 5), so every session on those models pays ' +
          'that rate whether or not it needs the speed. Opus 5.6 has no fast mode there: a session that would ' +
          'start on it starts on Opus 5.5 instead. `fastModePerSessionOptIn: true` keeps the saved ' +
          'setting but makes you run /fast in the sessions where you want it.',
        doc: `${DOCS.reference}#fastmodepersessionoptin`,
        fixes: WRITABLE.includes(fast.scope) ? [{ scope: fast.scope, ops: [{ op: 'set', key: 'fastModePerSessionOptIn', value: true }] }] : undefined,
      }
    },
  },
  {
    id: 'thinking-tokens-env',
    run(s) {
      const raw = s.env.MAX_THINKING_TOKENS
      if (!truthy(raw)) return null
      return {
        severity: 'info',
        title: '`MAX_THINKING_TOKENS` only applies to fixed-budget models',
        detail:
          `Set to ${raw}. Adaptive-reasoning models ignore a nonzero budget, and Opus and Sonnet from 5.5 on, ` +
          'Haiku 5.5 and the Fable models cannot turn thinking off. On those, lower the effort level ' +
          'with /effort or modelSettings instead.',
        doc: `${DOCS.costs}#adjust-extended-thinking`,
      }
    },
  },
  {
    id: 'adaptive-thinking-off',
    run(s) {
      if (!truthy(s.env.CLAUDE_CODE_DISABLE_ADAPTIVE_THINKING) || truthy(s.env.MAX_THINKING_TOKENS)) return null
      // It acts only on Opus 4.6 and Sonnet 4.6; every later model always reasons adaptively.
      const main = mainParsed(s)
      if (main?.version != null && !(main.version === 406 && ['opus', 'sonnet'].includes(main.family))) return null
      return {
        severity: 'info',
        title: 'Adaptive thinking is off with no thinking budget',
        detail:
          'CLAUDE_CODE_DISABLE_ADAPTIVE_THINKING puts Opus 4.6 and Sonnet 4.6 on a fixed thinking budget, and ' +
          'with MAX_THINKING_TOKENS unset that budget is the cap: one token below the request’s max output ' +
          'tokens. Set MAX_THINKING_TOKENS to the budget you want, or unset the variable. Fable, Sonnet 5 ' +
          'and later, Haiku 5.5 and Opus 4.7 and later ignore it.',
        doc: DOCS.env,
      }
    },
  },
  {
    id: 'effort-max-in-settings',
    run(s) {
      const scopes = SCOPES.filter((sc) => s.settings[sc].effortLevel === 'max')
      if (!scopes.length) return null
      return {
        severity: 'warn',
        title: '`effortLevel: "max"` is not accepted in settings',
        detail:
          `Found in ${scopes.join(', ')} settings. The \`effortLevel\` key accepts low, medium, high ` +
          'and xhigh; max works only per session (/effort max or --effort max) or through CLAUDE_CODE_EFFORT_LEVEL.',
        doc: `${DOCS.model}#set-the-effort-level`,
        fixes: scopes.filter((sc) => WRITABLE.includes(sc)).map((scope) => ({ scope, inPlace: true, ops: [{ op: 'set', key: 'effortLevel', value: 'xhigh' }] })),
      }
    },
  },
  {
    id: 'effort-env-high',
    run(s) {
      const level = String(s.env.CLAUDE_CODE_EFFORT_LEVEL ?? '').toLowerCase()
      if (level !== 'max' && level !== 'xhigh') return null
      const scopes = WRITABLE.filter((sc) => String(s.settings[sc].env?.CLAUDE_CODE_EFFORT_LEVEL ?? '').toLowerCase() === level)
      return {
        severity: 'info',
        title: `Every session is held at ${level} effort`,
        detail:
          `CLAUDE_CODE_EFFORT_LEVEL=${level}. The variable takes precedence over /effort, --effort, modelSettings ` +
          'and effortLevel, and over the `effort` of skills and subagents, so nothing runs at a lower level and ' +
          'every turn spends that much reasoning. A default in `effortLevel` (up to xhigh) can be lowered per ' +
          'session with /effort, and /effort max is there for the sessions that need it.',
        doc: `${DOCS.model}#set-the-effort-level`,
        fixes: scopes.map((scope) => ({
          scope,
          inPlace: true,
          ops: [{ op: 'unset', key: 'env.CLAUDE_CODE_EFFORT_LEVEL' }, { op: 'set', key: 'effortLevel', value: 'xhigh' }],
        })),
      }
    },
  },
  {
    id: 'opusplan-cache',
    run(s) {
      if (mainModel(s) !== 'opusplan') return null
      return {
        severity: 'info',
        title: 'opusplan switches models on every plan-mode toggle',
        detail:
          '`opusplan` runs Opus in plan mode and Sonnet otherwise. Each model has its own prompt cache, so every ' +
          'toggle reads the whole conversation uncached on the model it switches to. Cheap early in a session, ' +
          'costly in a long one: plan in a fresh session, or pick one model.',
        doc: `${DOCS.caching}#switching-models`,
      }
    },
  },
  {
    id: 'skill-model-switch',
    run(s) {
      // With no model set the default depends on the plan, so only a known main model is compared.
      const main = modelFamily(mainModel(s))
      if (!main) return null
      const switching = (s.skills?.models ?? []).filter((k) => !k.fork && modelFamily(k.model) !== main)
      if (!switching.length) return null
      return {
        severity: 'info',
        title: `${switching.length} skill(s) switch the model when used`,
        detail:
          `${switching.map((k) => `${k.name} (model: ${k.model})`).join(', ')}. A skill whose frontmatter names another model ` +
          'is a model switch for that turn: each model has its own prompt cache, so the request reads the whole ' +
          'conversation uncached. With `context: fork` the skill runs as a subagent on that model and the main ' +
          'conversation keeps its cache; or drop `model` to stay on the session’s.',
        doc: `${DOCS.caching}#switching-models`,
      }
    },
  },
]

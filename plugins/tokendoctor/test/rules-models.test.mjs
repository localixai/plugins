import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pairingProblem, parseModel } from '../lib/rules.mjs'
import { clean, ids, only } from './rules-fixture.mjs'

test('Explore takes the main model: an override is suggested only under Opus, Fable or an unknown default', () => {
  const s = clean({ agents: { user: [], project: [] } })
  assert.ok(!ids(s).includes('explore-default-model'), 'on Sonnet, Explore runs on Sonnet')
  s.settings.user.model = 'opus'
  const f = only(s, 'explore-default-model')
  assert.equal(f.fixes[0].template, 'Explore')
  assert.match(f.detail, /main conversation's model \(opus\)/)
  assert.doesNotMatch(f.detail, /runs on Opus, the most expensive/)
  s.settings.user.model = 'fable'
  assert.match(only(s, 'explore-default-model').detail, /Fable, Explore runs on Opus/)
  delete s.settings.user.model
  assert.ok(ids(s).includes('explore-default-model'))
  const p = clean({ agents: { user: [], project: [{ name: 'Explore', model: 'haiku' }] } })
  p.settings.user.model = 'opus'
  assert.ok(!ids(p).includes('explore-default-model'))
})

test('no Explore finding when the built-in agents are off or every subagent is forced', () => {
  const s = clean({ agents: { user: [], project: [] } })
  s.settings.user.model = 'opus'
  s.env.CLAUDE_CODE_DISABLE_EXPLORE_PLAN_AGENTS = '1'
  assert.ok(!ids(s).includes('explore-default-model'))
})

test('forcing one subagent model warns and names the model', () => {
  const s = clean()
  s.env.CLAUDE_CODE_SUBAGENT_MODEL_FORCE = '1'
  const f = only(s, 'subagent-model-force')
  assert.equal(f.severity, 'warn')
  assert.match(f.detail, /sonnet/)
})

test('subagent model hint appears only when the main model is expensive, and says Explore and Plan stay', () => {
  const s = clean()
  s.settings.user.model = 'opus'
  delete s.env.CLAUDE_CODE_SUBAGENT_MODEL
  assert.match(only(s, 'subagent-model-unset').detail, /does not move the built-in Explore and Plan/)
  s.settings.user.model = 'sonnet'
  assert.ok(!ids(s).includes('subagent-model-unset'))
})

test('thinking budget variable and max effort in settings are flagged', () => {
  const s = clean()
  s.env.MAX_THINKING_TOKENS = '8000'
  s.settings.project.effortLevel = 'max'
  assert.ok(ids(s).includes('thinking-tokens-env'))
  const f = only(s, 'effort-max-in-settings')
  assert.deepEqual(f.fixes[0], { scope: 'project', inPlace: true, ops: [{ op: 'set', key: 'effortLevel', value: 'xhigh' }] })
  s.env.MAX_THINKING_TOKENS = '0'
  assert.ok(!ids(s).includes('thinking-tokens-env'))
})

test('CLAUDE_CODE_EFFORT_LEVEL at max or xhigh holds every session there, with a fix where it is set', () => {
  const s = clean()
  s.settings.project.env = { CLAUDE_CODE_EFFORT_LEVEL: 'max' }
  s.env.CLAUDE_CODE_EFFORT_LEVEL = 'max'
  const f = only(s, 'effort-env-high')
  assert.match(f.detail, /precedence over \/effort/)
  assert.deepEqual(f.fixes, [{ scope: 'project', inPlace: true, ops: [{ op: 'unset', key: 'env.CLAUDE_CODE_EFFORT_LEVEL' }, { op: 'set', key: 'effortLevel', value: 'xhigh' }] }])
  s.env.CLAUDE_CODE_EFFORT_LEVEL = 'high'
  assert.ok(!ids(s).includes('effort-env-high'))
})

test('adaptive thinking off with no budget is flagged where it acts', () => {
  const s = clean({ env: { CLAUDE_CODE_DISABLE_ADAPTIVE_THINKING: '1' } })
  s.settings.user.model = 'claude-opus-4-6'
  assert.match(only(s, 'adaptive-thinking-off').detail, /cap/)
  s.env.MAX_THINKING_TOKENS = '16000'
  assert.ok(!ids(s).includes('adaptive-thinking-off'))
  delete s.env.MAX_THINKING_TOKENS
  s.settings.user.model = 'sonnet'
  assert.ok(!ids(s).includes('adaptive-thinking-off'), 'Sonnet 5.5 ignores the variable')
})

test('fast mode saved as a default is flagged with today’s models and a per-session opt-in fixes it', () => {
  const s = clean()
  s.settings.user.fastMode = true
  const f = only(s, 'fast-mode-enabled')
  assert.equal(f.severity, 'warn')
  assert.match(f.detail, /Fable 5\.2, Opus 5\.5 and Opus 5/)
  assert.doesNotMatch(f.detail, /only on Opus/)
  assert.deepEqual(f.fixes[0], { scope: 'user', ops: [{ op: 'set', key: 'fastModePerSessionOptIn', value: true }] })
  s.settings.user.fastModePerSessionOptIn = true
  assert.ok(!ids(s).includes('fast-mode-enabled'))
  assert.ok(!ids(clean()).includes('fast-mode-enabled'))
  const off = clean()
  off.settings.user.fastMode = true
  off.settings.local.fastMode = false
  assert.ok(!ids(off).includes('fast-mode-enabled'), 'local wins over user')
})

test('an expensive default model and inheriting agents', () => {
  const s = clean({ agents: { user: [{ name: 'Explore', model: 'haiku' }, { name: 'reviewer', model: 'inherit' }], project: [] } })
  s.settings.user.model = 'claude-opus-5-5'
  assert.match(only(s, 'main-model-expensive').title, /claude-opus-5-5/)
  assert.match(only(s, 'agents-inherit-model').detail, /reviewer/)
})

test('agents without a model follow CLAUDE_CODE_SUBAGENT_MODEL, inherit ones the main model', () => {
  const s = clean({ agents: { user: [{ name: 'worker', model: null }, { name: 'scout', model: 'haiku' }], project: [] } })
  assert.ok(!ids(s).includes('agents-inherit-model'), 'sonnet fallback: nothing to say')
  s.env.CLAUDE_CODE_SUBAGENT_MODEL = 'opus'
  let f = only(s, 'agents-inherit-model')
  assert.match(f.title, /on opus through CLAUDE_CODE_SUBAGENT_MODEL/)
  assert.match(f.detail, /^worker sets no `model`, so CLAUDE_CODE_SUBAGENT_MODEL puts it on opus\./)
  s.agents.project = [{ name: 'tester', model: 'inherit' }]
  f = only(s, 'agents-inherit-model')
  assert.equal(f.title, 'Custom agents run on the main model')
  assert.match(f.detail, /tester runs on the main conversation's model \(sonnet\)/)
  delete s.env.CLAUDE_CODE_SUBAGENT_MODEL
  assert.match(only(s, 'agents-inherit-model').detail, /^worker, tester run on the main conversation's model/)
  s.env.CLAUDE_CODE_SUBAGENT_MODEL = 'inherit'
  assert.match(only(s, 'agents-inherit-model').detail, /^worker, tester run on the main/)
  s.env.CLAUDE_CODE_SUBAGENT_MODEL_FORCE = '1'
  assert.ok(!ids(s).includes('agents-inherit-model'), 'the force rule speaks instead')
})

test('a skill naming another model is flagged unless it runs as a fork', () => {
  const skills = (models) => clean({ skills: { total: 2, autoLoaded: 2, names: [], models } })
  assert.match(only(skills([{ name: 'cheap', model: 'haiku', fork: false }]), 'skill-model-switch').detail, /cheap \(model: haiku\)/)
  assert.equal(only(skills([{ name: 'cheap', model: 'haiku', fork: true }]), 'skill-model-switch'), undefined)
  assert.equal(only(skills([{ name: 'same', model: 'claude-sonnet-5-5', fork: false }]), 'skill-model-switch'), undefined)
})

test('an advisor that cannot run is reported with the reason', () => {
  const telemetry = clean()
  telemetry.settings.user.advisorModel = 'opus'
  telemetry.env.DISABLE_TELEMETRY = '1'
  assert.match(only(telemetry, 'advisor-inactive').detail, /DISABLE_TELEMETRY/)
  const below = clean()
  below.settings.user.model = 'opus'
  below.settings.user.advisorModel = 'sonnet'
  assert.match(only(below, 'advisor-inactive').detail, /Sonnet 5\.6 is not an accepted advisor for Opus 5\.6/)
  const ok = clean()
  ok.settings.user.advisorModel = 'opus'
  assert.ok(!ids(ok).includes('advisor-inactive'))
})

test('the advisor pairing follows the docs’ table per version, not family rank', () => {
  const p = (main, adv, v = '2.1.310') => pairingProblem(parseModel(main), parseModel(adv), v)
  assert.equal(p('claude-opus-4-7', 'claude-sonnet-5-5'), null, 'Sonnet 5.5 may advise Opus 4.7')
  assert.match(p('claude-opus-4-7', 'claude-sonnet-5-5', '2.1.280'), /2\.1\.287/)
  assert.equal(p('claude-sonnet-4-6', 'claude-haiku-5-5'), null, 'Haiku 5.5 may advise Sonnet 4.6')
  assert.match(p('claude-opus-5', 'claude-sonnet-5-5'), /not an accepted advisor/)
  assert.equal(p('claude-sonnet-5-5', 'claude-sonnet-5-6'), null)
  assert.match(p('claude-sonnet-5-6', 'claude-sonnet-5-5'), /Sonnet 5\.5 is not an accepted advisor for Sonnet 5\.6/)
  assert.match(p('claude-fable-5-2', 'claude-opus-5-5'), /not an accepted advisor/)
  assert.equal(p('claude-fable-5', 'claude-fable-5-1'), null)
  assert.equal(p('claude-haiku-4-5', 'fable'), null)
  assert.match(p('claude-sonnet-4-5', 'opus'), /does not support Sonnet 4\.5/)
  assert.equal(p('my-gateway-model', 'sonnet'), null, 'unknown names are not judged')
})

test('every variable that blocks feature flags is named for the advisor', () => {
  for (const [k, v] of [['DO_NOT_TRACK', '1'], ['DISABLE_GROWTHBOOK', 'true'], ['CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC', '0'], ['CLAUDE_CODE_DISABLE_FEATURE_FLAGS', '1']]) {
    const s = clean()
    s.settings.user.advisorModel = 'opus'
    s.env[k] = v
    assert.match(only(s, 'advisor-inactive').detail, new RegExp(k))
  }
  const off = clean()
  off.settings.user.advisorModel = 'opus'
  off.env.DO_NOT_TRACK = '0'
  assert.ok(!ids(off).includes('advisor-inactive'))
})

test('on Bedrock the advisor is unavailable; on Claude Platform on AWS it needs no flag fetch', () => {
  const bedrock = clean({ env: { CLAUDE_CODE_USE_BEDROCK: '1' } })
  bedrock.settings.user.advisorModel = 'opus'
  assert.match(only(bedrock, 'advisor-inactive').detail, /not available on Amazon Bedrock/)
  const aws = clean({ env: { CLAUDE_CODE_USE_ANTHROPIC_AWS: '1', DISABLE_TELEMETRY: '1' } })
  aws.settings.user.advisorModel = 'opus'
  aws.settings.user.model = 'claude-sonnet-4-6'
  assert.ok(!ids(aws).includes('advisor-inactive'))
})

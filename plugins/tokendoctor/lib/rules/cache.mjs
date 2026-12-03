// Rules about the prompt cache: whether it is on and how long it lives.
import { DOCS, WRITABLE, effective, truthy } from './common.mjs'

export const cacheRules = [
  {
    id: 'prompt-caching-disabled',
    run(s) {
      const set = Object.keys(s.env).filter((k) => k.startsWith('DISABLE_PROMPT_CACHING') && truthy(s.env[k]))
      if (!set.length) return null
      return {
        severity: 'warn',
        title: 'Prompt caching is switched off',
        detail:
          `${set.join(', ')} set. Without the cache every request reprocesses the whole conversation ` +
          'at the full input rate. The docs describe these variables as a debugging aid; leave caching ' +
          'on for normal use.',
        doc: `${DOCS.caching}#disable-prompt-caching`,
      }
    },
  },
  {
    id: 'prompt-cache-ttl-forced-short',
    since: '2.1.242',
    run(s) {
      if (!truthy(s.env.FORCE_PROMPT_CACHING_5M)) return null
      return {
        severity: 'info',
        title: 'Cache lifetime is forced to five minutes',
        detail:
          'FORCE_PROMPT_CACHING_5M overrides every other TTL control. After a break longer than five ' +
          'minutes the next message re-reads the full context uncached. The docs recommend it for ' +
          'debugging or comparing TTLs; on a plan that grants one hour it removes that benefit.',
        doc: `${DOCS.caching}#choose-the-ttl-yourself`,
      }
    },
  },
  {
    // Only the main conversation: everything else (subagents, compaction) gets five minutes by default
    // on every plan, so `subagentPromptCacheTtl: "5m"` changes nothing (prompt-caching.md#which-ttl-each-request-gets).
    id: 'prompt-cache-ttl-5m',
    since: '2.1.242',
    run(s) {
      if (truthy(s.env.FORCE_PROMPT_CACHING_5M) || s.apiBilling) return null
      const env = s.env.CLAUDE_CODE_PROMPT_CACHE_TTL
      const ttl = env ?? effective(s, (sc) => s.settings[sc].promptCacheTtl).value
      if (ttl !== '5m') return null
      const scopes = WRITABLE.filter((sc) => s.settings[sc].promptCacheTtl === '5m' || s.settings[sc].env?.CLAUDE_CODE_PROMPT_CACHE_TTL === '5m')
      return {
        severity: 'info',
        title: 'The main conversation’s cache lifetime is set to five minutes',
        detail:
          `${env !== undefined ? 'CLAUDE_CODE_PROMPT_CACHE_TTL' : '`promptCacheTtl`'} is 5m. On a Claude subscription within ` +
          'plan usage the main conversation gets a one-hour cache by default; with five minutes, a pause ' +
          'longer than that re-reads the whole conversation uncached. With an API key, usage credits or a ' +
          'cloud provider five minutes is already the default and this changes nothing.',
        doc: `${DOCS.caching}#which-ttl-each-request-gets`,
        fixes: scopes.map((scope) => ({
          scope,
          inPlace: true,
          ops: [
            ...(s.settings[scope].promptCacheTtl === '5m' ? [{ op: 'unset', key: 'promptCacheTtl' }] : []),
            ...(s.settings[scope].env?.CLAUDE_CODE_PROMPT_CACHE_TTL === '5m' ? [{ op: 'unset', key: 'env.CLAUDE_CODE_PROMPT_CACHE_TTL' }] : []),
          ],
        })),
      }
    },
  },
]

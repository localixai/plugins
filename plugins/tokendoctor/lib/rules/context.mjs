// Rules about what sits in the context window: instruction files, skill descriptions, tool output
// limits, and files a model can read that it rarely should.
import { DOCS, SCOPES, effective, truthy } from './common.mjs'

const READ_LIMIT = 25000
const readDenies = (s) => SCOPES.flatMap((sc) => s.settings[sc].permissions?.deny ?? []).map(String).filter((d) => d.startsWith('Read('))
// What a Read deny does and does not reach (permissions.md#read-and-edit), said once for both rules.
const DENY_REACH =
  'A `Read` deny rule keeps Claude’s file tools out; Grep and Glob honour it best-effort, and so do cat, ' +
  'head, tail and sed in a Bash command Claude Code can analyze, but not every way of reading through Bash. ' +
  'It also blocks Edit and Write on the same paths, including creating a file there.'

export const contextRules = [
  {
    id: 'instructions-long',
    run(s) {
      const long = s.instructionFiles.filter((f) => f.lines > 200)
      if (!long.length) return null
      return {
        severity: 'info',
        title: 'Instruction files are long',
        detail:
          long.map((f) => `${f.path}: ${f.lines} lines`).join('; ') +
          '. These load into every session and into every subagent except Explore and Plan and ' +
          'agents that set omitClaudeMd. ' +
          'The docs suggest staying under about 200 lines. What cuts the cost is moving ' +
          'workflow-specific text into skills (loaded only when used) or into `.claude/rules/*.md` ' +
          'files with a `paths:` frontmatter (loaded only when Claude works on matching files). ' +
          '@imports do not reduce it, because imported files load with the file that imports them. ' +
          'Block-level HTML comments are stripped before injection, so maintainer notes are free.',
        doc: `${DOCS.costs}#move-instructions-from-claudemd-to-skills`,
      }
    },
  },
  {
    id: 'compact-instructions-missing',
    run(s) {
      if (!s.instructionFiles.length || s.instructionFiles.some((f) => f.compactInstructions)) return null
      return {
        severity: 'info',
        title: 'No "Compact instructions" section',
        detail:
          'A `# Compact instructions` section in CLAUDE.md tells compaction what to keep (failing test ' +
          'output, files changed, decisions) and what to drop, so a summary does not lose the thread. ' +
          'It is written for your project, so there is no automatic fix.',
        doc: `${DOCS.costs}#manage-context-proactively`,
      }
    },
  },
  {
    id: 'context-surface',
    run(s) {
      const { skills, enabledPlugins, mcpServers } = s
      const parts = []
      // Counted after `disable-model-invocation` and `skillOverrides` (collect.mjs).
      if (skills.autoLoaded > 15) parts.push(`${skills.autoLoaded} skills whose descriptions load every session`)
      if (enabledPlugins > 6) parts.push(`${enabledPlugins} enabled plugins`)
      if (mcpServers > 5) parts.push(`${mcpServers} MCP servers`)
      if (!parts.length) return null
      return {
        severity: 'info',
        title: 'Large always-on context surface',
        detail:
          `${parts.join(', ')}. Skill descriptions are part of every request; ` +
          '`disable-model-invocation: true` keeps a skill out of context until you run it, and a ' +
          'plugin can be disabled per project in .claude/settings.local.json; `skillOverrides` ' +
          'hides your own skill (`user-invocable-only`) or lists it by name alone (`name-only`) ' +
          'without editing it (it does not apply to plugin skills: manage ' +
          'those through /plugin). MCP tool definitions are deferred by default (only ' +
          'names and server instructions are loaded until a tool is used), so a long MCP list ' +
          'costs less than it used to; /mcp disables a server you are not using. Run /context to ' +
          'see what actually costs the most.',
        doc: DOCS.skills,
      }
    },
  },
  {
    // Grep skips gitignored paths, so a heavy directory git ignores costs little: Glob still lists its
    // files (100 paths at most a call) and Read opens only a file named to it (tools-reference.md).
    id: 'heavy-dirs-not-denied',
    run(s) {
      const deny = readDenies(s)
      const open = s.heavyDirs.filter((d) => !d.ignored && !deny.some((rule) => rule.includes(`${d.name}/`)))
      if (!open.length) return null
      const names = [...new Set(open.map((d) => d.name))]
      return {
        severity: 'info',
        title: 'Large generated directories are searched',
        detail:
          open.map((d) => `${d.path} (${Math.round(d.bytes / 1e6)} MB)`).join('; ') +
          '. Git does not ignore them, so Grep searches them (it skips only gitignored files) and Glob ' +
          `lists them. Adding them to .gitignore takes them out of Grep. ${DENY_REACH} For build output that ` +
          'is what you want; there is no separate ignore file.',
        doc: `${DOCS.permissions}#read-and-edit`,
        fixes: [{ scope: 'project', ops: [{ op: 'add', key: 'permissions.deny', values: names.map((n) => `Read(./**/${n}/**)`) }] }],
      }
    },
  },
  {
    id: 'large-lockfile-readable',
    run(s) {
      const deny = readDenies(s)
      const open = s.lockfiles.filter((l) => !l.ignored && !deny.some((rule) => rule.includes(l.name)))
      if (!open.length) return null
      return {
        severity: 'info',
        title: 'Large lockfiles can be read and searched',
        detail:
          open.map((l) => `${l.name} (${Math.round(l.bytes / 1000)} KB)`).join('; ') +
          `. One Read of it returns up to ${READ_LIMIT.toLocaleString('en')} tokens by default ` +
          '(CLAUDE_CODE_FILE_READ_MAX_OUTPUT_TOKENS), and Grep searches it because git tracks it: content ' +
          `that is rarely worth the context. ${DENY_REACH} Package managers write it through Bash, which ` +
          'the rule does not stop.',
        doc: `${DOCS.permissions}#read-and-edit`,
        fixes: [{ scope: 'project', ops: [{ op: 'add', key: 'permissions.deny', values: open.map((l) => `Read(./${l.name})`) }] }],
      }
    },
  },
  {
    id: 'duplicate-skills',
    run(s) {
      const project = new Set(s.projectSkillNames.map((n) => n.toLowerCase()))
      const dup = s.userSkillNames.filter((n) => project.has(n.toLowerCase()))
      if (!dup.length) return null
      return {
        severity: 'info',
        title: 'The same skill exists at user and project level',
        detail:
          `${dup.join(', ')}. Only one copy loads: a personal skill wins over a project skill of the same ` +
          'name, so the project copy never runs for you while the personal one exists. Remove or rename ' +
          'the copy you do not mean to use.',
        doc: `${DOCS.skills}#resolve-skills-that-share-a-name`,
      }
    },
  },
  {
    id: 'mcp-output-limit-raised',
    run(s) {
      const n = Number(s.env.MAX_MCP_OUTPUT_TOKENS)
      if (!Number.isFinite(n) || n <= 50000) return null
      return {
        severity: 'info',
        title: 'MCP tool output limit is raised',
        detail:
          `MAX_MCP_OUTPUT_TOKENS is ${n.toLocaleString('en')}. A single tool result can add that much ` +
          'to the context, and it is re-read on every later request. Raise it only for a server that ' +
          'needs it.',
        doc: DOCS.env,
      }
    },
  },
  {
    id: 'file-read-limit-raised',
    run(s) {
      const n = Number(s.env.CLAUDE_CODE_FILE_READ_MAX_OUTPUT_TOKENS)
      if (!Number.isFinite(n) || n <= READ_LIMIT) return null
      return {
        severity: 'info',
        title: 'The Read limit is raised',
        detail:
          `CLAUDE_CODE_FILE_READ_MAX_OUTPUT_TOKENS is ${n.toLocaleString('en')} (default ${READ_LIMIT.toLocaleString('en')}). ` +
          'Every Read of a large file can now put that much into the context, where it is re-sent with every ' +
          'later request. Without it Claude reads a large file in pages, or whole with `allow_large` when it ' +
          'needs to (Claude Code 2.1.296 and later).',
        doc: `${DOCS.tools}#large-files`,
      }
    },
  },
  {
    id: 'tool-search-off',
    run(s) {
      if (String(s.env.ENABLE_TOOL_SEARCH ?? '').toLowerCase() !== 'false') return null
      return {
        severity: s.mcpServers ? 'warn' : 'info',
        title: 'MCP tool search is off',
        detail:
          'ENABLE_TOOL_SEARCH=false loads every MCP tool definition into every request instead of ' +
          `deferring them until used${s.mcpServers ? ` (${s.mcpServers} MCP servers configured)` : ''}. ` +
          'Unset it, or use `auto` to defer once definitions pass 10% of the window.',
        doc: 'https://code.claude.com/docs/en/mcp.md#configure-tool-search',
      }
    },
  },
  {
    id: 'experimental-betas-off',
    run(s) {
      if (!truthy(s.env.CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS)) return null
      return {
        severity: s.mcpServers ? 'warn' : 'info',
        title: 'Pre-release API features are stripped, MCP tool search with them',
        detail:
          'CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS removes beta tool-schema fields such as `defer_loading`, ' +
          'which turns MCP tool search off: every MCP tool definition loads into every request' +
          `${s.mcpServers ? ` (${s.mcpServers} MCP servers configured)` : ''}. It is meant for a gateway that ` +
          'rejects beta headers; unset it if yours does not.',
        doc: 'https://code.claude.com/docs/en/llm-gateway-protocol.md#disable-pre-release-capabilities',
      }
    },
  },
  {
    // BASH_MAX_OUTPUT_LENGTH sizes only the read-back window, not what reaches Claude inline
    // (tools-reference.md#output-limits), so only the setting is a context cost.
    id: 'bash-output-raised',
    since: '2.1.261',
    run(s) {
      const value = Number(effective(s, (sc) => s.settings[sc].bashOutputMaxChars).value)
      if (!(value > 30000)) return null
      return {
        severity: 'info',
        title: 'Bash output limit is raised',
        detail:
          `bashOutputMaxChars is ${Math.min(value, 128000)} (default 30,000 characters, clamped to 4,000 to 128,000). ` +
          'A successful command’s output up to that size arrives inline, stays in context for the rest of the ' +
          'conversation and is re-sent with every request; past it Claude gets a preview and a file to search.',
        doc: `${DOCS.tools}#output-limits`,
      }
    },
  },
  {
    id: 'code-intelligence-missing',
    run(s) {
      const have = (s.enabledPluginNames ?? []).map((n) => n.split('@')[0])
      const missing = (s.languageMarkers ?? []).filter((p) => !have.includes(p))
      if (!missing.length) return null
      return {
        severity: 'info',
        title: 'No language server plugin for this project',
        detail:
          'The project has files for a language with an official code intelligence plugin: ' +
          missing.map((p) => `/plugin install ${p}@claude-plugins-official`).join('; ') +
          '. A language server gives Claude go-to-definition and type errors after each edit, so ' +
          'it reads fewer candidate files and catches mistakes without running a compiler. The ' +
          'plugin needs the language server binary on your PATH. It does not work in cloud sessions.',
        doc: 'https://code.claude.com/docs/en/plugins/code-intelligence.md',
      }
    },
  },
]

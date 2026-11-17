<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo.svg">
    <img src="docs/logo-light.svg" width="72" height="72" alt="tokendoctor">
  </picture>
</p>

<h1 align="center">tokendoctor</h1>

<p align="center">
  <strong>The same Claude Code for up to 38% less</strong>
</p>

<p align="center">
  See what your Claude Code use overpays, fix it, undo it any time. Runs on your machine.
</p>

<p align="center">
  <a href="https://tokendoctor.localix.ai">Website</a> ·
  <a href="#install">Install</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <img src="docs/demo.gif" alt="tokendoctor in a real Claude Code session: /tokendoctor:sessions, then the daily trend" width="880">
</p>

| Measured on its author's six weeks of real use | |
|---|---|
| Main-thread cost per request at API list prices, the month before against the week after a 400K window and Sonnet for subagents | **−38%** |
| Context per request | **412K → 219K** |
| The same sessions replayed at a 400K window: only the window changed | **−33%** of the main thread, **−20%** of all spend |
| The slide against a summary, the same day of work ([bench](bench/README.md)) | **−19% cost, −33% time** |
| A week of work in [bench](bench/README.md) (27 steps), Claude Code as it ships against every fix applied and the slide | **−11 to −21% cost** (medians of 2 and 3 runs; single runs −40% to +17%), all tests pass |

**There is no one pill.** If your sessions rarely pass 400K tokens, the window changes nothing for
you; a summary that lands just before you finish can cost more than it saves; your models, effort
and work all move the number. So tokendoctor shows you yours first: `/tokendoctor:sessions` replays
your own sessions at smaller windows before anything changes.

<table>
  <tr>
    <td width="25%" valign="top">
      <strong>See</strong><br>
      <code>/tokendoctor:sessions</code> replays your own sessions at smaller windows and says what each would have saved, then where the tokens went.
    </td>
    <td width="25%" valign="top">
      <strong>Fix</strong><br>
      <code>/tokendoctor:optimize</code> runs 38 checks against the docs and applies the changes you pick, each shown as a diff first.
    </td>
    <td width="25%" valign="top">
      <strong>Slide</strong><br>
      <code>/tokendoctor slide on</code>: where Claude Code would summarize, old tool outputs go instead. No pause, the conversation stays word for word.
    </td>
    <td width="25%" valign="top">
      <strong>Undo</strong><br>
      <code>/tokendoctor undo</code> lists every change tokendoctor made and puts any one back. No model call, no tokens.
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/dashboard.png" alt="The author's tokendoctor dashboard: 57% of the spend was Claude re-reading the conversation" width="880"><br>
  <sub><code>/tokendoctor:dashboard</code>: every token by day, model, effort, main thread and each subagent, context size and project. One local file; this is the author's own.</sub>
</p>

## Install

```bash
claude plugin marketplace add localixai/tokendoctor
claude plugin install tokendoctor@tokendoctor
```

Update with `claude plugin marketplace update tokendoctor` and `claude plugin update tokendoctor@tokendoctor`, then restart Claude Code. To try it without installing, clone the repository and run `claude --plugin-dir /path/to/tokendoctor`.

## Use

| Command | What it does |
| --- | --- |
| `/tokendoctor:sessions [days]` | What a smaller window would have saved you (your sessions replayed), then where tokens went over the last 30 days (or `days`), with findings. Read-only. |
| `/tokendoctor:audit` | Setting checks by severity, each linked to the docs, a read of your memory and CLAUDE.md, then the usage dashboard. Read-only. |
| `/tokendoctor:dashboard [days]` | Builds and opens a local dashboard of every session on this machine: spend by day, kind of token, model, reasoning effort, main thread and each subagent type, context size, project and hour, with filters. One HTML file, no network. |
| `/tokendoctor:optimize [focus]` | Proposes up to five changes from your numbers and applies the ones you pick. |
| `/tokendoctor [name] [value]` | Shows the main settings, explains one or changes it. No model call, no tokens. |
| `/tokendoctor fix <finding-id>` | Applies one audit fix after showing it, with a backup of the file. |
| `/tokendoctor undo [n]` | Lists the changes tokendoctor made, newest first, and puts change `n` back. |

`/tokendoctor` is answered by the plugin itself, so it costs nothing. Tab completes the names
(`window`, `slide`, `cache`, `effort`, `model`, `subagents`, and `/tokendoctor all` for the rest) and
their values; `/tokendoctor window 400k` applies as typed, `/tokendoctor window reset` goes back to the
default, `--project` or `--local` writes there instead of your user settings. A model name must be an
alias (`opus`, `sonnet`, `haiku`) or a `claude-…` id.

`optimize` changes only settings on [the tunable list](lib/tunables.mjs) and `/config` rows. Every change opens a dialog that shows it and runs only on **Apply**; with no one to ask, as in a `-p` run, nothing changes. Hooks and permissions are never on the list.

<details>
<summary><strong>From a shell</strong></summary>

The plugin's `bin/` directory is on the Bash tool's PATH while it is enabled:

```bash
tokendoctor-audit [--project <dir>] [--json]
tokendoctor-sessions [--days <n>] [--project <dir>] [--by day|week] [--json]
tokendoctor-set --list | <key> <value>|--unset [--scope user|project|local] [--write]
tokendoctor-apply <finding-id> [--scope user|project|local] [--project <dir>] [--write]
tokendoctor-undo [--json] | <n> [--write]
tokendoctor-replay [--days <n>] [--window 200k,400k] [--json]   # what a smaller window would have saved
tokendoctor-org-install [--write] [--uninstall]                # the slide under a Team/Enterprise login (see below)
tokendoctor-selfcheck [--log <file>] [--json]                  # what really loaded, from a debug log (one small Haiku request, or a log you have)
```

</details>

<details>
<summary><strong>What it costs to keep installed</strong></summary>

The skills are user-invoked only (`disable-model-invocation`). `claude plugin details
tokendoctor@tokendoctor` estimates about 235 tokens of always-on cost for the five of them. The
plugin has no MCP server. Its hooks module adds the optimize tools (`mcp__tokendoctor__*`) behind
ToolSearch, so only their names are listed until `/tokendoctor:optimize` loads them. `/tokendoctor`
and the slide run in the hooks module too, with no model call, so they add no tokens. Its one command
hook runs `tokendoctor-record` in the background when a session starts. The hook is `async` and
prints nothing, so it adds no tokens. It appends each finished day's totals to
`~/.claude/tokendoctor/history.jsonl`, so the trend outlives Claude Code's transcript cleanup.

</details>

<details>
<summary><strong>The 38 setting checks</strong></summary>

Errors are settings that are wrong or ignored, warnings are likely to cost real money, and info is worth a look. Rules that depend on a Claude Code release are skipped on older versions.

| Finding | Severity | What it catches |
| --- | --- | --- |
| `settings-unreadable` | error | A settings file that exists but is not valid JSON, so nothing in it applies. |
| `compact-threshold-undocumented` | error | `autoCompactThreshold` is not a Claude Code setting; the real key is `autoCompactWindow`. Fix removes it. |
| `compact-env-bare-number` | error | `CLAUDE_CODE_AUTO_COMPACT_WINDOW` below 100,000 (a bare number is tokens, not thousands). |
| `compact-window-unset` | warn | Models with a native 1M window compact only near 967K by default. Fix sets 400,000. |
| `compact-window-small` | warn | A window so small that frequent compaction breaks the prompt cache. |
| `prompt-caching-disabled` | warn | A `DISABLE_PROMPT_CACHING*` variable is set. |
| `subagent-model-force` | warn | Every subagent, including reasoning ones, is forced onto one model. |
| `effort-max-in-settings` | warn | `effortLevel: "max"` is not accepted in settings. Fix uses `xhigh`. |
| `advisor-inactive` | warn | An advisor that will silently not run (telemetry or feature-flag fetching off, advisor below the main model, tool disabled). |
| `fast-mode-enabled` | warn | `fastMode: true` saved as a default, so every session pays the higher fast-mode rate. Fix sets `fastModePerSessionOptIn`. |
| `auto-compact-off` | warn | `DISABLE_AUTO_COMPACT` or `autoCompactEnabled: false`: history grows until the model window fills. Fix unsets the setting. |
| `tool-search-off` | warn/info | `ENABLE_TOOL_SEARCH=false` loads every MCP tool definition into every request. |
| `explore-default-model` | info | The built-in Explore agent runs on Opus on many accounts. Fix installs a Haiku, read-only override. |
| `subagent-model-unset` | info | General-purpose subagents inherit an expensive main model. Fix sets `CLAUDE_CODE_SUBAGENT_MODEL=sonnet`. |
| `main-model-expensive` | info | Opus or Fable as the default; suggests Sonnet. |
| `agents-inherit-model` | info | Custom agents with no `model` run on the main model. |
| `heavy-dirs-not-denied` | info | Large `target/`, `dist/`, `build/`, `coverage/`, `.turbo/` directories not excluded from reads. Fix adds `permissions.deny` rules. |
| `large-lockfile-readable` | info | Lockfiles over 200 KB that a model can open in full. Fix adds a deny rule. |
| `instructions-long` | info | `CLAUDE.md` plus its `@imports` over 200 lines. Path-scoped `.claude/rules` and skills cut the cost; imports do not. |
| `compact-instructions-missing` | info | No `# Compact instructions` section to steer summaries. |
| `context-surface` | info | Many skills, plugins or MCP servers loaded in every session. |
| `duplicate-skills` | info | The same skill at user and project level. |
| `thinking-tokens-env` | info | `MAX_THINKING_TOKENS` is ignored on adaptive-reasoning models. |
| `prompt-cache-ttl-forced-short` | info | `FORCE_PROMPT_CACHING_5M` removes the one-hour cache some plans get. |
| `agent-teams-enabled` | info | Agent teams multiply token use per teammate. |
| `mcp-output-limit-raised` | info | A raised `MAX_MCP_OUTPUT_TOKENS`. |
| `every-tool-hooks` | info | Hooks matching `*` on a tool event (Pre/PostToolUse, PostToolUseFailure, PermissionRequest) start a process per call. Latency, not tokens. Fix drops them after a dry run; read the warning first if a tool shows agent status from them. |
| `idle-compaction-off` | info | `idleCompaction: false`: a long conversation is not compacted before its one-hour cache expires. Fix unsets it. |
| `bash-output-raised` | info | `bashOutputMaxChars` or `BASH_MAX_OUTPUT_LENGTH` above the 30,000 default. |
| `code-intelligence-missing` | info | The project has files for a language with an official language-server plugin (`typescript-lsp`, `pyright-lsp`, `gopls-lsp`, …) and it is not enabled. |
| `settings-key-undocumented` | warn | A settings key that is not in today's settings reference: misspelled or removed, so it does nothing. |
| `env-undocumented` | info | A `CLAUDE_…`/`ANTHROPIC_…`-style variable under `env` that today's docs do not list. |
| `setting-needs-newer-version` | warn | A key or variable the docs say needs a newer Claude Code than the one installed. |
| `slide-blocked-by-guard` | warn | The slide is on, but Claude Code's built-in guard sends compaction past the mods you install (a Team or Enterprise login, or managed settings), so it summarizes instead. Says to run `tokendoctor-org-install`. |
| `compact-pct-override` | info/warn/error | `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE`: where it puts the compaction point; a warning below 50%, an error when it is not a percent. |
| `skill-model-switch` | info | A skill whose frontmatter names another model: each use reads the conversation uncached on that model. `context: fork` avoids it. |
| `opusplan-cache` | info | `opusplan` switches models, and so caches, on every plan-mode toggle. |
| `no-statusline` | info | No status line. Fix installs `tokendoctor-statusline.sh` and points `statusLine` at it (needs `jq`). One quiet line: `Opus 5.5 · api main* · 120k/367k · cache 1h · 5h 51% · week 35% · $24`. Tokens are shown against the point where Claude Code compacts; `cache 1h` is how long the prompt cache stays warm; a limit adds `→ 100% in 48m` only when, at the recent pace (5h: the last hour, week: the last day), it runs out before it resets. The finding also mentions the `token-weather` mod from [anthropics/claude-code-playground](https://github.com/anthropics/claude-code-playground/tree/main/claude-code/mods/token-weather) as an alternative (needs Claude Code 2.1.287+, shared as-is). |

`templates/statusline.sh` is the status line script the fix installs into your Claude config folder.
`templates/agents/` holds three generic subagents (`Explore`, `test-runner`, `docs-lookup`), each
pinned to a small model with read-only or narrow tools. A plugin cannot override a built-in agent
or ship `settings.json` keys such as `autoCompactWindow`, `env` or `permissions`, so the apply step
copies the template into `~/.claude/agents/` or `.claude/agents/` and edits your settings files
itself, with a backup.

</details>

<details>
<summary><strong>Checked against today's docs and what really loaded</strong></summary>

Claude Code changes every few days, so the audit does not trust a list frozen into the plugin:

- It reads the current settings reference and environment variable list from code.claude.com, as
  Markdown (every docs page is served at `…/docs/en/<page>.md`, indexed for models at
  [llms.txt](https://code.claude.com/docs/llms.txt); a mirror such as context7 re-indexes on its own
  schedule). Cached a day in `~/.claude/tokendoctor/docs`; `--offline` uses the cache only. Only those
  public pages are fetched; nothing is sent. It flags settings keys Claude Code does not document
  (`settings-key-undocumented`: a misspelled or removed key does nothing), variables of Claude Code's
  own families it does not know (`env-undocumented`), and keys that need a newer release than yours
  (`setting-needs-newer-version`).
- It reads a `claude --debug` log of the last day, if you have one, and `tokendoctor-selfcheck` makes
  one (one `claude -p` request on Haiku with no saved session; `--log <file>` reads one you have, at
  no cost): which copy of tokendoctor loaded and in which tier, whether the built-in guard was seated,
  the order of the mods on compaction, hooks that were skipped, the window Claude Code really
  compacts at, and a skill listing over its budget (descriptions cut short).
- The `/tokendoctor:audit` and `/tokendoctor:optimize` skills read a finding's doc page before they
  explain or recommend it.
- For whoever maintains tokendoctor, `npm run docs:check` checks every settings key and variable it
  names against the current docs.

</details>

<details>
<summary><strong>What the session report finds</strong></summary>

| Finding | Severity | What it catches |
| --- | --- | --- |
| `late-compaction` | warn | Over 30% of main-thread cost spent with more than 400K tokens in context. |
| `subagents-on-top-model` | warn | Subagents on Opus or Fable making over 5% of all cost. Forks always run on the main model. |
| `long-sessions` | info | Sessions of 500+ turns, with their share of cost. |
| `idle-cache-rebuilds` | info | The prompt cache rebuilt after it expired during a break. |
| `images-read-repeatedly` | info | The same image read three or more times. |
| `rereads-after-compaction` | info | Files read before a summary and read again within the next 10 requests: what the summary lost. Shown against slides when there are some. |

</details>

<details>
<summary><strong>Slide the window instead of compacting</strong></summary>

Off by default. With `/tokendoctor slide on` (or `tokendoctor-set tokendoctor.slide true --write`, or
`/tokendoctor:optimize`), where Claude Code would compact, the plugin's hooks module elides old tool
outputs into short pointers instead of summarizing, the way [llx](https://github.com/localixai/localix-cli)
does. Every prompt, answer and decision stays word for word, and there is no summary pause.

- What goes first: reads made stale by a later read or edit of the same file, then what edits wrote
  (it is on disk), then the oldest outputs. The recent tail, outputs the model has not answered yet
  and Agent results stay.
- It frees down to `tokendoctor.slideTo` percent (default 25) of where Claude Code compacts, so slides
  are rare. Each one re-sends the context once, as a summary does; a pointer is never touched again.
- `/compact` still summarizes, and so does a slide that cannot free enough. Set a smaller window with
  `autoCompactWindow` (for example 400000) and the slide works from it.
- It takes idle compaction too (before the hour's cache expires); `/compact` and a plugin's
  `$.session.compact` still summarize.
- **Team and Enterprise logins, and machines with managed settings.** There Claude Code seats its
  built-in guard, `cc-plugin-sec-default`, ahead of the mods you install, and it sends compaction past
  them: the slide cannot run, and the audit and `/tokendoctor slide` say so. `tokendoctor-org-install`
  installs tokendoctor as the machine's own mod, which runs after the guard: a root-owned copy in
  the system folder and `managed-settings.d/50-tokendoctor.json` with `appendPlugins` (dry run first,
  then one `sudo` command; `--uninstall` undoes it). Where your organization delivers its own managed
  settings, files are ignored and only an administrator can add it.

In one real session, at the same size: Claude Code's summary took 367K to 35K in **65.3 s**; the slide
took 368K to 36K in **0.04 s**. Summaries in the author's real sessions take 79 s on average (109 of them, 22 September to 1 November).

On [bench/](bench/README.md), Claude Code doing a TypeScript project against fixed acceptance tests,
Haiku 5.5, a 100K window so that it compacts several times (medians). A short task with one
compaction gains time but not money; the longer the work, the more the slide saves:

| Task | Arm | Tests passed | Cost | Time | Waiting on compactions |
| --- | --- | --- | --- | --- | --- |
| a day of work (7 requests, 307 tests), 2 runs | summary | 307/307 | $0.186 | 1141 s | 103–137 s |
| | slide | 307/307 | $0.151 (**−19%**) | 763 s (**−33%**) | under 1 s |
| evalkit (an eval harness, 238 tests), 5 and 3 runs | summary | 238/238 | $0.149 | 656 s | about 50 s |
| | slide | 238/238 | $0.096 (**−35%**) | 472 s (**−28%**) | under 1 s |
| fixkit (12 bugs to find, 238 tests), 5 runs | summary | 238/238 | $0.037 | 154 s | about 16 s |
| | slide | 238/238 | $0.039 (+6%) | 128 s (**−17%**) | under 1 s |

The earlier, smaller runs of `node bench/window.mjs` (60 files of 300 lines read one by one, then a
follow-up in the same session, 200K window) cost the same both ways:

| Model | Arm | Cost | Compactions | Answers right |
| --- | --- | --- | --- | --- |
| Haiku 5.5 (3 runs) | summary | $0.581 | 3 | 5/5 |
| Haiku 5.5 (3 runs) | slide to 25% | $0.580 | 3.7 | 5/5 |
| Sonnet 5.5 (1 run) | summary | $2.93 | 3 | 5/5 |
| Sonnet 5.5 (1 run) | slide to 25% | $2.99 | 3 | 5/5 |

What a summary loses, measured with `--task recall`: the session starts with five decisions from the
person, the files are deleted after reading, and the follow-up asks for the decisions and eight KEYs the
model noted. Claude Code's summary kept them all: 6/6 and 8/8 in every run on both models. The slide
did the same on Haiku 5.5 (3 runs, 2% dearer); on Sonnet 5.5 (1 run) it missed one KEY, which the
model skipped noting in its first reply after a slide. So far no test shows the slide answering better,
or worse: it saves time and money, not quality.

</details>

<details>
<summary><strong>Limits</strong></summary>

- It reads user, project and local settings files, `~/.claude.json` (the MCP server names, to count
  them, and the plan type, to tell whether Claude Code's guard is seated), the managed settings files
  in the system folder and the cached server-managed ones (only to find the guard and its own machine
  copy), and your skill and agent folders. Managed settings it does not check against the rules.
- The audit fetches two public pages of Claude Code's docs once a day (`--offline` to skip); nothing
  else goes over the network, and nothing of yours is sent.
- Whether a rule helps depends on your plan and workload. Findings explain the trade-off and link
  to the documentation; decide for yourself.
- Deny rules in `permissions.deny` are best-effort for search tools and do not stop a read through
  Bash.
- Costs are dollars at each model's [Claude API list price](https://platform.claude.com/docs/en/about-claude/pricing)
  (`lib/prices.mjs`: cache reads at 0.05x input on Opus 5.5 and Sonnet 5.5, 0.025x on Fable 5.1,
  Haiku 5.5 priced by prompt length, fast mode, US-only inference, web search). On a Pro or Max plan
  that is what the same work would cost on the API: Anthropic does not publish how plan limits weigh
  each kind of token.
- Claude Code bills some requests it does not write into transcripts: a summary compaction's own
  request, titles, the small model that reads a page for WebFetch. Their cost is Claude Code's own
  session total (its `cost-state` lines) minus the responses in the transcripts, where that total
  holds; else the summaries are estimated from the context they read. Against the cost Claude Code
  reported on [bench](bench/README.md)'s 78 runs: equal to the cent on 77, 7.7% over on one.
- Sessions on other machines and transcripts Claude Code has already cleaned up are not counted,
  except for days already in the history file.

</details>

<details>
<summary><strong>Develop</strong></summary>

```bash
npm test               # node's built-in test runner, no dependencies
npm run test:mod       # the hooks module's tests (claude plugin test)
claude plugin validate .
bun bench/run.ts --task fixkit --window 100000 --arm factory --arm factory+slide   # see bench/README.md
```

`test/private.test.mjs` fails if anything git would commit holds an API key or token, a home folder
path or a temporary folder of the machine: benchmark results come from runs on someone's account, so
only their summaries are committed and the transcripts stay local.

The landing page lives in `site/` (`cd site && npm install && npm run dev`; `npm run build` prerenders
it, `node scripts/og.mjs` redraws the social card). The demo is a real session recorded with
asciinema; `site/scripts/RECORDING.md` says how to record it again.

Rules are pure functions over a snapshot (`lib/rules.mjs`); reading the disk lives in
`lib/collect.mjs` and writing in `lib/apply.mjs`. Adding a rule means adding one entry and its test.
Session analysis is in `lib/sessions.mjs` and `lib/history.mjs`, the settings `tokendoctor-set` may
change in `lib/tunables.mjs`, the `/tokendoctor` command in `lib/console.mjs`, the replay in
`lib/replay.mjs`, the slide in `hooks/window.ts`, and the optimize tools in `hooks/register.ts`.

</details>

## License

MIT
# Changelog

## Unreleased

- **The repository moved to github.com/localixai/tokendoctor**, with the rest of Localix Lab's
  tools. Install with `claude plugin marketplace add localixai/tokendoctor`; the plugin is still
  `tokendoctor@tokendoctor`. The old address, and a marketplace already added from it, redirect.

## 0.6.0

- **Transcripts of any size.** `sessions`, `replay`, `dashboard` and the history hook read each
  transcript whole as one string, and a long session's passes the longest string Node makes
  (`0x1fffffe8` characters, about 512 MiB): a 782 MB transcript stopped every report with `Cannot create
  a string longer than 0x1fffffe8 characters`, and the SessionStart hook stopped recording history
  without a word. Now a transcript is read a line at a time and each row keeps only what is counted
  (`lib/transcript.mjs`). A line over 64 MiB is skipped: only a tool output or an attachment gets that
  long, never a response with usage. A file that cannot be read is left out with a line on stderr, not
  the whole report. The audit and `tokendoctor-selfcheck --log` read a debug log the same way, and the
  hook says why it failed on stderr (seen in verbose mode, never by Claude). On the author's 371 sessions
  (5.5 GB) every report is byte for byte the same as before, in half the time and 0.55 GB of memory
  instead of 2.7 to 3.2 GB; an 800 MB transcript reads in under a second.
- **The slide under a Team or Enterprise login.** Where Claude Code seats its built-in guard
  (`cc-plugin-sec-default`: any machine with managed settings, or a Team or Enterprise `/login`), the
  guard sends compaction past the mods a person installs (`on('session.compact', … next.to(e,
  'append'))` in anthropics/claude-code `mods/sec-default`), so the slide never ran and Claude Code
  summarized with no word. No other mod event can rewrite rows already in the conversation. Now:
  - the audit warns (`slide-blocked-by-guard`), `/tokendoctor` and `/tokendoctor slide` say why, and
    a session that starts with the slide on shows a toast;
  - `tokendoctor-org-install` installs tokendoctor as the machine's own mod, which runs after the
    guard: a root-owned copy in the system folder, a marketplace that loads it in place and
    `managed-settings.d/50-tokendoctor.json` with `appendPlugins` (an existing managed-settings.json
    is not touched). Dry run by default, one `sudo` command, `--uninstall` undoes it. Where the
    organization delivers server-managed settings or an MDM profile, files are ignored and it says to
    ask an administrator. The machine copy reads the options `/tokendoctor` writes.
  - Checked live on a Team login with the guard seated (Haiku 5.5, a 100K window, 40 files read):
    the machine copy's hook ran on every compaction; 5 of 6 slid in 4 to 9 ms (66K → 34K and the
    like) and one, with too little left to elide, fell back to a summary (12 s). The answer was right.
    A first probe with 14 large files never slid: at a 100K window each output was too big a share,
    and the slide handed every compaction to the summary, as it should.
- The slide also takes the compactions Claude Code starts on its own besides the threshold (idle
  compaction before the hour's cache expires); `/compact` and a plugin's `$.session.compact` still
  summarize.
- `/tokendoctor:sessions` counts the files read before a compaction and read again within the next
  10 requests, by kind: `rereads-after-compaction`. On the author's last 60 days: 1.31 files after a
  summary (32), 0.97 after a slide (349); at least one re-read after 28% of summaries and 19% of slides.
  Different sessions and work, not a controlled test.
- New checks: `compact-pct-override` (`CLAUDE_AUTOCOMPACT_PCT_OVERRIDE`: where it sets the point, a
  warning below half, an error when not a percent), `skill-model-switch` (a skill whose frontmatter
  names another model reads the conversation uncached; `context: fork` avoids it), `opusplan-cache`
  (every plan-mode toggle is a model switch). `auto-compact-off` covers `DISABLE_COMPACT`;
  `compact-window-unset` stays quiet under `CLAUDE_CODE_DISABLE_1M_CONTEXT`; the main model falls back
  to `ANTHROPIC_DEFAULT_MODEL`.
- **Today's docs, not a frozen list.** The audit reads Claude Code's current settings reference and
  variable list from code.claude.com as Markdown (a day's cache, `--offline`), and flags keys the docs
  do not have (`settings-key-undocumented`), Claude-Code-style variables they do not list
  (`env-undocumented`) and keys newer than the installed release (`setting-needs-newer-version`). The
  audit and optimize skills read a finding's page before explaining it. `npm run docs:check` checks
  every name tokendoctor uses against the docs (27 keys and 29 variables today, all present).
- **What really loaded.** `tokendoctor-selfcheck` reads a debug log (one `claude -p` on Haiku with no
  saved session, or `--log <file>`): the tier tokendoctor loaded in, the guard, the mods on
  compaction in order, skipped hooks, the effective window, a skill listing over its budget. The
  audit reads a `claude --debug` log of the last day when there is one.
- `/tokendoctor` changes `idle-compact-at` (`CLAUDE_CODE_IDLE_COMPACT_MIN_TOKENS`), `compact-at`
  (`CLAUDE_AUTOCOMPACT_PCT_OVERRIDE`) and `max-effort` (`maxEffortLevel`); `window-env` takes `1m`.

## 0.5.1

- Costs are dollars at each model's Claude API list price (`lib/prices.mjs`, from
  platform.claude.com/docs/en/about-claude/pricing, read 2026-11-04), in the dashboard, `sessions`,
  the replay, the findings and the daily history. Before, every model was weighed alike in
  input-token equivalents with cache reads at 0.1x, while Opus 5.5 and Sonnet 5.5 read the cache at
  0.05x and Fable 5.1 at 0.025x, and a Haiku token counted as much as an Opus one. On the author's
  history that overstated cache reads (75% of the spend; at list prices 57%) and understated output
  (10%; 16%). Thanks to the Reddit commenter who checked the weights against the pricing page.
- Requests Claude Code bills but does not write into transcripts (a summary compaction's own
  request, titles, WebFetch page reads) are counted: Claude Code's own session total from its
  `cost-state` lines, minus the transcripts' responses, where that total holds (it falls on a
  restart, and after /clear it can carry the session before); else the summaries are estimated. The
  dashboard shows them as "Not in transcripts" (6% on the author's history). Checked against the
  cost Claude Code reported on bench's 78 runs: equal to the cent on 77.
- Agents run by a workflow, whose transcripts sit one folder down in `subagents/workflows/`, are
  counted. They were missed before: 1,028 transcripts, 9% of the spend on the author's history.
- The published figures, measured again at list prices on the same UTC days: main-thread cost per
  request after a 400K window and Sonnet for subagents −38% (was −43% in the old weights; −40% with
  subagents); the month before replayed at 400K −33% of the main thread and −20% of all spend (was
  −27 to −40%). The headline is "up to 38% less" (was 40%). Context per request (412K → 219K) and
  the bench results, which use the cost Claude Code reports, do not change. The landing's day table
  now has all of 1 November, which was measured that afternoon.
- A summary compaction in the author's sessions takes 79 s on average, not 73 s: the earlier mean
  counted slides, which take no time, as summaries.
- The daily history file is measured again in dollars for every day whose transcripts remain; the
  old file is kept beside it as `history.jsonl.before-0.5.1`.

## 0.5.0

- The README and the landing show the dashboard: the top of the author's own, captured at 1440×900;
  on the landing it is step 2, enlarged on a click.
- `/tokendoctor:dashboard` and `tokendoctor-dashboard [--days n] [--open]`: a local dashboard of
  every session on this machine, opened in the browser. It leads with what most of the spend was (on
  the author's history: 75% was the conversation read back from the cache), then spend by day, by
  kind of token, model, reasoning effort, main thread and each subagent type, main-thread context
  size, project, weekday and hour, and the largest sessions, with filters for period, thread and
  project. One HTML file with its fonts inside, no network; it reads usage figures, never message
  text. `/tokendoctor:audit` builds and opens it as its last step.
- Tried and dropped: a decision model (Jev, or Haiku without a key) that picks each subagent's model
  and effort from its brief. Replayed on 30 days of the author's sessions (452 subagents), it would
  have saved under 1%: the expensive subagents had heavy work, and Jev kept them on Opus at high
  effort. Against 74 of those briefs labeled by Opus, Jev agreed 31 times and Haiku 59. A brief alone
  is too little to judge from; this needs finer tuning (the lead agent's own context, escalating
  after a failure, what past runs needed) before it comes back. The code is on the local branch
  `experiment/agents-by-task`.
- The slide treats a Bash command that only prints files (`cat`, `sed -n '1,40p'`, `head`, `tail`,
  `nl`) as a read of them: once a later read or edit of the same file makes it stale, it goes first,
  as a stale Read does, and its pointer names the files. Turning such commands away to Read instead
  was measured and dropped: on `workday` (Haiku 5.5, 100K window, 2 runs) each refusal cost a
  request, +24% cost and +19% time against the slide alone (bench/results/2026-11-03_2214-workday).
- `tokendoctor-sessions --json` adds `usage`: calls and output per tool (main thread and subagents
  apart), Bash calls that only printed a file or slept, the files read most, and how large subagent
  runs grew. `/tokendoctor:sessions` and `/tokendoctor:optimize` draw their own recommendations from
  it, as a `/tokendoctor <name> <value>` line or a few lines for the project's memory or CLAUDE.md.
- `/tokendoctor:audit` also reads the project's memory and instruction files and points out what makes
  Claude spend more than the work needs, contradicts the settings, is stale or is unsafe to keep.

- `/tokendoctor`: the settings by short name, answered by the plugin with no model call. Alone it shows
  the main six and the audit's fixes; `/tokendoctor <name>` explains one, `/tokendoctor <name> <value>`
  applies it as typed (`400k`, `on`, `5m`, `reset`), `--project` or `--local` picks the file. Tab
  completes names, values and fix ids.
- `/tokendoctor fix <id>` replaces `/tokendoctor:apply`, which still works in this release.
- `/tokendoctor undo` lists the settings changes tokendoctor wrote (kept in
  `~/.claude/tokendoctor/changes.jsonl`), and `/tokendoctor undo <n>` puts one back, key by key, unless
  that key changed again since. `tokendoctor-undo` does the same from a shell.
- `model`, `advisorModel` and `env.CLAUDE_CODE_SUBAGENT_MODEL` take only a model alias or a `claude-…`
  id; any other word used to be written as the model name.
- `tokendoctor.slide` (off by default): where Claude Code compacts, old tool outputs are elided into
  pointers instead of summarizing the conversation, down to `tokendoctor.slideTo` percent (default 25)
  of where it compacts. Stale reads go first, then what edits wrote, then the oldest outputs; outputs
  the model has not answered yet stay. On a day of work at a 100K window (`bench/`, Haiku 5.5) it
  cost 19% less and took 33% less time than Claude Code's summary (evalkit: 35% and 28% less), with
  every test passing both ways; a summary pauses about 73 s, a slide under 1 s.
- The slide counts screenshots and thinking: a slid conversation carries neither, so what they took
  counts as freed (Haiku's answers can think 40–60K tokens each). Before, a session full of screenshots (the localix-desk tools) found too little
  text to elide and fell back to a summary. A slide now has to leave the context under 60% of where
  Claude Code compacts, and after a summary the next compaction slides again; before, one summary
  made every compaction after it a summary.
- `npm run test:mod` runs the hooks module's tests on a copy without `bench/`, whose task projects
  hold acceptance tests of their own.
- `tokendoctor-replay` replays your past sessions as if Claude Code had compacted at a smaller
  window and says what share of the cost it would have saved. It is an upper bound: it cannot see
  the work a model does again after a summary (a live run had 27 files read again after one).
- `/tokendoctor:sessions` opens with the replay: what a smaller window would have saved you.
- README and landing: one claim (the same Claude Code for up to 40% less), the numbers it rests on, and
  where it does not hold.
- `test/private.test.mjs`: fails if anything git would commit holds a key, a token or a machine path.
- `bench/`: a benchmark in the style of llx's. Claude Code does TypeScript projects against fixed
  acceptance tests in a config folder of its own, as it ships (`factory`) and after every fix the
  audit offers (`advised`), with or without the slide; results and history kept in git.
- `tokendoctor-set` and the `settings` tool know the plugin's own options
  (`pluginConfigs.tokendoctor@tokendoctor.options`).
- `metrics` reports the compaction window and whether the slide is on.

## 0.4.1

- A compact status line, no bar: `Opus 5.5 · api main* · 120k/367k · cache 1h · 5h 51% · week 35% · $24`.
  Tokens are shown against where Claude Code actually compacts (the window less about 33K), coloured
  from half full. `cache 1h` is how long the prompt cache stays warm, `cache cold in 3m` in its last
  minutes, `cache cold, resend 350k` once cold. A limit adds `→ 100% in 48m` only when, at the recent
  pace (5h: the last hour, week: the last day; kept in `~/.claude/tokendoctor/pace.log`), it runs out
  before it resets.
- The `no-statusline` fix sets `refreshInterval: 30` so the countdowns move while you are idle.

## 0.4.0

- `/tokendoctor:optimize`: an agent that measures, proposes and applies setting changes through five
  tools from the plugin's hooks module (`metrics`, `settings`, `config_list`, `config_set`,
  `set_setting`). Changes run only after the person picks Apply in a dialog that shows the diff.
- `tokendoctor-set` changes any setting on the tunable list (`lib/tunables.mjs`), dry run first.
- `/tokendoctor:sessions` and `tokendoctor-sessions`: measure where tokens went from the local
  transcripts, with findings `late-compaction`, `subagents-on-top-model`, `long-sessions`,
  `idle-cache-rebuilds` and `images-read-repeatedly`. Read-only; never reads message text.
- `tokendoctor-sessions --by day|week` shows the trend. An async SessionStart hook records each finished
  day to `~/.claude/tokendoctor/history.jsonl`, so the trend outlives transcript cleanup.
- New findings: `auto-compact-off`, `idle-compaction-off`, `tool-search-off`, `bash-output-raised`.
- `advisor-inactive` also names `DO_NOT_TRACK`, `DISABLE_GROWTHBOOK` and
  `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`, which turn off the feature-flag fetch the advisor needs.
- `instructions-long` says Explore and Plan start without CLAUDE.md; `context-surface` says
  `skillOverrides` does not apply to plugin skills.
- The status line reads `CLAUDE_CODE_AUTO_COMPACT_WINDOW` (`400k` form too) and
  `modelSettings.<model>.autoCompactWindow`, shows 5h and 7d rate limits on Pro and Max, and shows `--`
  right after /compact instead of a stale count.
- The status line counts the tokens in context from `current_usage` (cache reads and writes included),
  falling back to `total_input_tokens`, and reads every field in one `jq` pass.
- `main-model-expensive` no longer suggests running Sonnet with an Opus advisor.
- `compact-window-unset` now sets `autoCompactWindow` to 400,000 instead of 300,000.

## 0.3.0

- Renamed to `tokendoctor`, matching the repository and the domain. Install with
  `claude plugin marketplace add rsaryev/tokendoctor` and `claude plugin install tokendoctor@tokendoctor`.
  The skills are `/tokendoctor:audit` and `/tokendoctor:apply`; the shell commands are `tokendoctor-audit`
  and `tokendoctor-apply`; the status line script installs as `tokendoctor-statusline.sh` and backups end
  in `.tokendoctor-<timestamp>.bak`.
- This changes the plugin's id: remove `token-doctor` (`claude plugin marketplace remove token-doctor`)
  and install again.

## 0.2.3

- The repository moved to github.com/rsaryev/tokendoctor. Install with
  `claude plugin marketplace add rsaryev/tokendoctor`; the plugin is still `token-doctor@token-doctor`.
  The old address redirects.

## 0.2.2

- The dry run for `every-tool-hooks` lists what is removed (`remove 1 "*" hook from PreToolUse: <command>`)
  instead of stray lines of JSON.

## 0.2.1

- The `no-statusline` finding also points at the `token-weather` mod from anthropics/claude-code-playground,
  with its requirements and the fact that it is shared as-is.

## 0.2.0

- `no-statusline` now has a fix: it installs a small status line script (context bar against your
  auto-compact window, cache hit rate with a cold marker, session cost) and points `statusLine` at it.
- New rule `fast-mode-enabled`: fast mode saved as a default; the fix makes it a per-session opt-in.
- New rule `code-intelligence-missing`: a typed project without the matching language server plugin.
- `every-tool-hooks` also covers PostToolUseFailure and PermissionRequest and can drop the `*` hooks
  after a dry run.
- Sharper advice: `instructions-long` names path-scoped rules and skills (imports do not reduce
  context) and `context-surface` notes that MCP tool definitions are deferred by default.
- 27 rules.

## 0.1.1

- The plugin's homepage is now https://tokendoctor.dev, with a landing page in `site/`.
- The changelog and README state the right rule count (25).

## 0.1.0

First release.

- `/token-doctor:audit` and `/token-doctor:apply` skills, plus `token-doctor-audit` and
  `token-doctor-apply` commands for the shell.
- 25 rules covering compaction, caching, subagent and default models, advisor, instruction files,
  skills, plugins, MCP, hooks and generated directories, each linked to its documentation page.
- Fixes are dry-run first, back the old file up, and never overwrite an existing agent.
- Three generic subagent templates: `Explore`, `test-runner`, `docs-lookup`.
# Contributing

```sh
npm test                  # lib/ and bin/, on Node 20 or newer
npm run test:mod          # the hooks module (needs claude on PATH)
npm run docs:check        # every settings key and variable against Claude Code's docs (network)
claude --plugin-dir .     # the working tree in a real session, without installing it
```

## What a change has to keep

- **Read-only until approved.** `sessions`, `audit`, `replay` and `dashboard` never write a setting.
  Only `apply` writes, and only the diff the person picked.
- **Everything can be undone.** What `apply` writes, `/tokendoctor undo` lists and puts back. A new
  kind of change comes with its undo and a test of both in `test/apply.test.mjs`.
- **Nothing leaves the machine.** The one network call is Claude Code's docs for the audit
  (`lib/docs.mjs`, cached a day). Nothing the repository holds may name a person's machine or carry a
  secret: `test/private.test.mjs` fails on a key, a token or a home folder path, benchmark results
  included.
- **Names from the docs.** A settings key or variable the audit names must be in Claude Code's
  current docs: `npm run docs:check` says which are not.
- **Transcripts of any size.** A transcript is read a line at a time (`lib/transcript.mjs`), never
  whole into one string.

## Figures

No number in the README or on the site is typed by hand. Each comes from a run: `bench/` for the
work Claude Code does, `tokendoctor-replay` for a person's own sessions. Change the run, then copy
the figure, and say in the pull request which run it is. A benchmark run is always recorded in
`bench/results/` and `bench/HISTORY.md`, a failed or stopped one too.

## The site

`site/` is tokendoctor.localix.ai. `npm run check` in it before a push that touches it; a push to `main`
publishes it.

## Releases

Bump `version` in `package.json` and `.claude-plugin/plugin.json` together and move the changelog's
**Unreleased** under that version, then tag `v<version>`.
# Benchmark

Does tokendoctor help Claude Code on real work? Claude Code does a TypeScript project for Bun
against acceptance tests written in advance, which it may not change: as it ships, and after taking
tokendoctor's advice. The tests score the work, so a run is judged by what passes, not by what the
model says. Run it after a change to the advice or the slide (`hooks/window.ts`) and read the rows of
[HISTORY.md](HISTORY.md). The setup follows [llx's benchmark](https://github.com/localixai/localix-cli).

Two questions, two kinds of run:

Claude Code without tokendoctor does not change between our versions, so it is measured once and
kept as a baseline: `baselines.json` names the reference run of each task, model and window. By
default `run.ts` runs only tokendoctor's arm (`advised+slide`, or `factory+slide` with `--window`)
and its `summary.md` compares it with the baseline. Run a baseline again (`--arm factory`,
`--arm advised`) only when Claude Code or the model changes, then point `baselines.json` at it.

- **Before and after the advice** (`--arm factory --arm advised --arm advised+slide`):
  Claude Code as it ships against the same Claude Code after `tokendoctor-apply` applied every fix
  the audit offers it. Most of the advice pays off in long sessions, so this wants `week`.
- **A summary against a slide** (`--window 100000 --arm factory --arm factory+slide`): the smallest
  window Claude Code takes, so even a short task compacts.

For sessions you already had, `tokendoctor-replay` estimates what a smaller window would have saved
(no model calls; it cannot see the work a model does again after a summary, which these runs do).

## The tasks

- `tasks/week` (307 tests, 27 steps in one session): `workday`, then two more days in which a
  colleague's branch is merged over the code (the reference implementation of some modules, with
  bugs in it) and the model fixes it. Grows to the sizes where a compaction window matters.
  `node bench/scripts/make-week.mjs` builds it; its bugs are mutants of the reference that its tests
  just catch (each alone fails 1 to 8), chosen by a fixed seed.
- `tasks/workday` (307 tests, 7 steps in one session): shopkit's six modules and evalkit's four,
  asked for one request after another, as a day of work; about 250K of context at the end.
  `node bench/scripts/make-workday.mjs` builds it.
- `tasks/fixkit` (238 tests, the default): four finished libraries (an expression language, a
  SQL-like query, unified diffs and patches, cron schedules) with twelve bugs put in, three a module;
  40 tests fail. Finding them means reading most of the code and the 34K-character spec, so the
  context fills. `node bench/scripts/make-fixkit.mjs` builds it from evalkit's reference and checks
  that each bug alone fails a test.
- `tasks/evalkit` (238 tests): the same libraries from stubs. Longer and harder.
- `tasks/shopkit` (69 tests): six small modules. A quick check that nothing broke.

`evalkit` and `shopkit` come from llx's benchmark. Each task has `project/`, what Claude Code is
given, `ref/`, a reference that passes every test and is never given, and `task.json`, the prompt.
`bun bench/run.ts --task <task> --check` checks a task: the reference passes everything, and the
project as given passes next to nothing (stubs) or fails some tests (bugs).

## A run

```bash
claude setup-token        # once; put it in .env as CLAUDE_CODE_OAUTH_TOKEN=... (.env is git-ignored)
bun bench/run.ts --task week --repeat 2 --note "what this run is for"   # advised+slide against the baselines
bun bench/run.ts --task fixkit --window 100000 --arm factory --arm factory+slide --repeat 5
bun bench/run.ts --task week --model claude-sonnet-5-5
bun bench/run.ts --arm base=advised+slide@/tmp/tokendoctor-0.4.1 --arm new=advised+slide  # two versions
```

`--arm [label=]profile[+slide[:percent]][@folder]` names an arm: `factory` (Claude Code as it
ships) or `advised` (after every fix tokendoctor's audit offers it, applied with `tokendoctor-apply`),
and `+slide` for tokendoctor loaded with `--plugin-dir`, its slide on, down to `percent` (25 by
default); tokendoctor from this repository or a folder, with a label where two of a kind run
together. Each run copies `project/` into a fresh git repository in a temporary directory and runs
`claude -p` there, one request a step, each resumed from the last:

- in a Claude Code of its own: a fresh, empty config folder (`CLAUDE_CONFIG_DIR`) signed in with the
  token in `.env`, so none of your settings, CLAUDE.md, memory, plugins or sessions take part, and
  nothing of yours is written; `--strict-mcp-config` (no MCP servers). It shares your plan's rate
  limits, so `--parallel` is 2 by default;
- every effect allowed (`--permission-mode bypassPermissions`) but an edit of `test/`,
  `package.json` and `tsconfig.json`, and no subagents: the work stays in one context, where
  compaction happens (with them, the model gave each module to a subagent, no context filled, and
  the kind of subagent it picked decided the cost);
- `--window N` sets `autoCompactWindow` for every arm, over the profile's own (factory has none,
  advised has what the audit sets: 400000).

`--model` (`claude-haiku-5-5`), `--effort`, `--timeout S` a step (1800), `--parallel N` (2) and
`--repeat N` (1) bound a run. After a run the fixed files are put back from the pristine copy, so an
edit through the shell cannot help, and a change to them is noted as tampered; then `bun test` is
the score. It needs `claude`, `bun` and `git` on the `PATH`, and spends what the runs cost.

## What a run is judged by

- **solved**: every test passed (and how many did; for a task of steps, after each step too);
- **cost $**: what Claude Code reports for the session (`total_cost_usd`);
- **wall s**, **requests** (model requests) and **cache %** (the share of input read from the
  prompt cache);
- **compactions**, split into **summaries** (Claude Code's own) and **slides** (tokendoctor's), and
  **compact s**, the seconds they took;
- **max context**, **reads** and **re-reads** (a file read again: what a summary or a slide lost
  and the model fetched back), **edits**, **failed tools**, and whether the fixed files were changed
  (**tampered**).

## The results

Everything a run leaves is kept. Only `run.json` and `summary.md` go into git; the rest stays on
this machine, since Claude Code writes paths and account details into it:

```text
results/<date>_<time>-<task>/
  run.json        what was run and every result
  summary.md      the same as tables
  <arm>-<n>/      events.jsonl.gz, transcript.jsonl.gz, test.txt.gz, src.tar.gz, answer.md,
                  settings.json (what the advice wrote, for advised arms)
```

`HISTORY.md` is made again from every `run.json` after each run (`bun bench/run.ts --history`).

### Before and after: a week of work

`week`, Haiku 5.5, 3 runs per arm, each profile's own window. `factory` is Claude Code as it ships
(no compaction: its context reached 396K to 680K); `advised` has every fix the audit offers applied
(a 400K window, so one summary per run); `advised+slide` adds the slide. Every run passed 307/307.

| Arm | Cost, median (range) | Time, median | Requests | Compactions | Waiting on them |
| --- | --- | --- | --- | --- | --- |
| factory | $3.18 ($2.15–3.80) | 1395 s | 106–140 | none | — |
| advised | $2.88 (−9%; $1.79–3.33) | 1624 s (+16%) | 133–250 | 1 summary | 27–32 s |
| advised+slide (slide v1) | $2.52 (**−21%**; $1.96–2.56) | 1380 s (−1%) | 113–150 | 1–2 slides | under 1 s |
| advised+slide (slide v5, 2 runs) | $2.82 (−11%; $1.92–3.73) | 1549 s (+11%) | 96–211 | 1 slide | under 1 s |

The window alone saves little here and costs time: a summary late in the week makes the model read
its files again. With the slide the same advice is cheaper in every run than the median factory run,
and as fast. Three runs a side are few, and the spread is wide; read the numbers as a direction.

Slide v5 ([2026-11-01_2232](results/2026-11-01_2232-week/summary.md), 2 runs against the same
baselines): $1.92 and $3.73, 1302 s and 1796 s, 307/307 both, one slide each (355–365K to a real
104–115K) and no summary. The two runs made 63 and 69 requests before the slide and 33 and 142 after
it, the second fighting `tsc --strict` errors it had started on before the slide; the median ($2.82,
−11% against factory, −2% against advised) says more about that spread than about the slide.

## The quick ones

`node bench/window.mjs` reads 60 files one by one and asks about them after, with no tests: the
cost of a slide against a summary (`--task read`), and what a summary loses (`--task recall`: the
files are deleted before the question). Its results are in `results/window-*.json`.
# Benchmark history

A row per arm per run of `run.ts`, its medians over the runs: whether the task was solved (every test passed), the time, the cost Claude Code reports, the model requests, the share of input read from the prompt cache, the compactions (summaries / slides) and the seconds they took, and the files read again. Made again from `results/*/run.json` by each run (`bun bench/run.ts --history`).

| when | task | model | window | arm | tokendoctor | runs | solved | pass (median, min) | wall s | cost $ | requests | cache % | summaries / slides | compact s | re-reads |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [2026-11-01 16:43](results/2026-11-01_1643-fixkit/summary.md) | fixkit | haiku-5-5 | 100K | stock | — | 1 | 1/1 | 238, 238 of 238 | 135.2 | 0.0389 | 14 | 84 | 1 / 0 | 15.6 | 0 |
| [2026-11-01 16:43](results/2026-11-01_1643-fixkit/summary.md) | fixkit | haiku-5-5 | 100K | slide | 0.4.1 f164c95-dirty, slide 25% | 1 | 1/1 | 238, 238 of 238 | 131.4 | 0.0369 | 19 | 87 | 0 / 1 | 0 | 0 |
| [2026-11-01 16:46](results/2026-11-01_1646-fixkit/summary.md) | fixkit | haiku-5-5 | 100K | stock | — | 5 | 5/5 | 238, 238 of 238 | 152 | 0.0459 | 17 | 86 | 1 / 0 | 17.1 | 0 |
| [2026-11-01 16:46](results/2026-11-01_1646-fixkit/summary.md) | fixkit | haiku-5-5 | 100K | slide | 0.4.1 f164c95-dirty, slide 25% | 5 | 5/5 | 238, 238 of 238 | 125.3 | 0.0350 | 15 | 84 | 0 / 1 | 0 | 0 |
| [2026-11-01 16:55](results/2026-11-01_1655-shopkit/summary.md) | shopkit | haiku-5-5 | each profile's own | factory | — | 1 | 1/1 | 69, 69 of 69 | 181.4 | 0.0276 | 8 | 86 | 0 / 0 | 0 | 0 |
| [2026-11-01 16:55](results/2026-11-01_1655-shopkit/summary.md) | shopkit | haiku-5-5 | each profile's own | advised | 0.4.1 f164c95-dirty | 1 | 1/1 | 69, 69 of 69 | 160.4 | 0.0327 | 7 | 83 | 0 / 0 | 0 | 0 |
| [2026-11-01 16:55](results/2026-11-01_1655-shopkit/summary.md) | shopkit | haiku-5-5 | each profile's own | advised+slide | 0.4.1 f164c95-dirty, slide 25% | 1 | 1/1 | 69, 69 of 69 | 111 | 0.0229 | 6 | 80 | 0 / 0 | 0 | 0 |
| [2026-11-01 16:58](results/2026-11-01_1658-workday/summary.md) | workday | haiku-5-5 | each profile's own | factory | — | 1 | 1/1 | 307, 307 of 307 | 997.3 | 0.6252 | 30 | 94 | 0 / 0 | 0 | 0 |
| [2026-11-01 16:58](results/2026-11-01_1658-workday/summary.md) | workday | haiku-5-5 | each profile's own | advised | 0.4.1 f164c95-dirty | 1 | 1/1 | 307, 307 of 307 | 797.3 | 0.6563 | 34 | 95 | 0 / 0 | 0 | 0 |
| [2026-11-01 16:58](results/2026-11-01_1658-workday/summary.md) | workday | haiku-5-5 | each profile's own | advised+slide | 0.4.1 f164c95-dirty, slide 25% | 1 | 1/1 | 307, 307 of 307 | 716.4 | 0.6261 | 28 | 94 | 0 / 0 | 0 | 0 |
| [2026-11-01 17:15](results/2026-11-01_1715-fixkit/summary.md) | fixkit | haiku-5-5 | 100K | factory | — | 5 | 5/5 | 238, 238 of 238 | 153.7 | 0.0373 | 16 | 87 | 1 / 0 | 15.8 | 1 |
| [2026-11-01 17:15](results/2026-11-01_1715-fixkit/summary.md) | fixkit | haiku-5-5 | 100K | factory+slide | 0.4.1 f164c95-dirty, slide 25% | 5 | 5/5 | 238, 238 of 238 | 128.2 | 0.0394 | 16 | 85 | 0 / 1 | 0 | 0 |
| [2026-11-01 17:25](results/2026-11-01_1725-evalkit/summary.md) | evalkit | haiku-5-5 | 100K | factory | — | 3 | 3/3 | 238, 238 of 238 | 728.8 | 0.1257 | 21 | 81 | 3 / 0 | 44.8 | 1 |
| [2026-11-01 17:25](results/2026-11-01_1725-evalkit/summary.md) | evalkit | haiku-5-5 | 100K | factory+slide | 0.4.1 f164c95-dirty, slide 25% | 1 | 1/1 | 238, 238 of 238 | 510.3 | 0.1011 | 21 | 77 | 0 / 4 | 0.1 | 3 |
| [2026-11-01 17:47](results/2026-11-01_1747-week/summary.md) | week | haiku-5-5 | each profile's own | factory | — | 1 | 1/1 | 307, 307 of 307 | 1032.7 | 1.5170 | 69 | 98 | 0 / 0 | 0 | 0 |
| [2026-11-01 17:47](results/2026-11-01_1747-week/summary.md) | week | haiku-5-5 | each profile's own | advised | 0.4.1 f164c95-dirty | 1 | 1/1 | 307, 307 of 307 | 1072.8 | 1.6987 | 91 | 98 | 1 / 0 | 30.1 | 27 |
| [2026-11-01 17:47](results/2026-11-01_1747-week/summary.md) | week | haiku-5-5 | each profile's own | advised+slide | 0.4.1 f164c95-dirty, slide 25% | 1 | 1/1 | 307, 307 of 307 | 978.6 | 1.3087 | 60 | 98 | 0 / 0 | 0 | 0 |
| [2026-11-01 17:50](results/2026-11-01_1750-workday/summary.md) | workday | haiku-5-5 | 100K | factory | — | 2 | 2/2 | 307, 307 of 307 | 1141.35 | 0.1861 | 38.5 | 86 | 4.5 / 0 | 119.75 | 0.5 |
| [2026-11-01 17:50](results/2026-11-01_1750-workday/summary.md) | workday | haiku-5-5 | 100K | factory+slide | 0.4.1 f164c95-dirty, slide 25% | 2 | 2/2 | 307, 307 of 307 | 777.15 | 0.1421 | 34 | 85.5 | 0 / 4 | 0.25 | 1.5 |
| [2026-11-01 18:19](results/2026-11-01_1819-week/summary.md) | week | haiku-5-5 | each profile's own | factory | — | 3 | 3/3 | 307, 307 of 307 | 1395 | 3.1782 | 120 | 99 | 0 / 0 | 0 | 24 |
| [2026-11-01 18:19](results/2026-11-01_1819-week/summary.md) | week | haiku-5-5 | each profile's own | advised | 0.4.1 f164c95-dirty | 3 | 3/3 | 307, 307 of 307 | 1623.6 | 2.8765 | 202 | 98 | 1 / 0 | 29.8 | 60 |
| [2026-11-01 18:19](results/2026-11-01_1819-week/summary.md) | week | haiku-5-5 | each profile's own | advised+slide | 0.4.1 f164c95-dirty, slide 25% | 3 | 3/3 | 307, 307 of 307 | 1380 | 2.5224 | 142 | 97 | 0 / 1 | 0 | 50 |
| [2026-11-01 19:37](results/2026-11-01_1937-evalkit/summary.md) | evalkit | haiku-5-5 | 100K | factory | — | 5 | 5/5 | 238, 238 of 238 | 655.8 | 0.1488 | 17 | 75 | 3 / 0 | 49.6 | 1 |
| [2026-11-01 19:37](results/2026-11-01_1937-evalkit/summary.md) | evalkit | haiku-5-5 | 100K | factory+slide | 0.4.1 f164c95-dirty, slide 25% | 5 | 5/5 | 238, 238 of 238 | 503.8 | 0.0946 | 22 | 82 | 0 / 3 | 0 | 0 |
| [2026-11-01 20:48](results/2026-11-01_2048-evalkit/summary.md) | evalkit | haiku-5-5 | 100K | factory+slide | 0.4.1 f164c95-dirty, slide 25% | 3 | 3/3 | 238, 238 of 238 | 612.7 | 0.1169 | 19 | 78 | 1 / 2 | 18 | 0 |
| [2026-11-01 21:04](results/2026-11-01_2104-evalkit/summary.md) | evalkit | haiku-5-5 | 100K | factory+slide | 0.4.1 f164c95-dirty, slide 25% | 3 | 3/3 | 238, 238 of 238 | 671.1 | 0.1253 | 22 | 76 | 3 / 1 | 52 | 0 |
| [2026-11-01 21:33](results/2026-11-01_2133-evalkit/summary.md) | evalkit | haiku-5-5 | 100K | factory+slide | 0.4.1 f164c95-dirty, slide 25% | 1 | 1/1 | 238, 238 of 238 | 429.7 | 0.0750 | 16 | 82 | 1 / 1 | 16.4 | 1 |
| [2026-11-01 21:57](results/2026-11-01_2157-evalkit/summary.md) | evalkit | haiku-5-5 | 100K | factory+slide | 0.4.1 f164c95-dirty, slide 25% | 3 | 3/3 | 238, 238 of 238 | 472 | 0.0960 | 17 | 75 | 0 / 3 | 0 | 2 |
| [2026-11-01 22:07](results/2026-11-01_2207-workday/summary.md) | workday | haiku-5-5 | 100K | factory+slide | 0.4.1 f164c95-dirty, slide 25% | 2 | 2/2 | 307, 307 of 307 | 762.5 | 0.1509 | 42.5 | 86 | 0 / 5 | 0.05 | 0 |
| [2026-11-01 22:32](results/2026-11-01_2232-week/summary.md) | week | haiku-5-5 | each profile's own | advised+slide | 0.4.1 f164c95-dirty, slide 25% | 2 | 2/2 | 307, 307 of 307 | 1548.65 | 2.8244 | 153.5 | 98 | 0 / 1 | 0 | 0 |
| [2026-11-03 22:14](results/2026-11-03_2214-workday/summary.md) | workday | haiku-5-5 | 100K | factory+slide+reads | 0.4.1 f416dd5-dirty, slide 25%, reads | 2 | 2/2 | 307, 307 of 307 | 905.65 | 0.1868 | 51 | 88 | 0 / 5.5 | 0.1 | 6 |
| [2026-11-03 22:33](results/2026-11-03_2233-workday/summary.md) | workday | haiku-5-5 | 100K | factory+slide | 0.4.1 f416dd5-dirty, slide 25% | 2 | 2/2 | 307, 307 of 307 | 814.45 | 0.1583 | 45.5 | 88 | 0.5 / 4 | 11.55 | 0 |

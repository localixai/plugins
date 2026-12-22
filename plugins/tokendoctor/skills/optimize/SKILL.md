---
name: optimize
description: Look at token metrics, propose setting changes that cut waste, and apply the ones the person approves.
disable-model-invocation: true
allowed-tools: mcp__tokendoctor__metrics, mcp__tokendoctor__settings, mcp__tokendoctor__config_list, Bash(tokendoctor-sessions *), Bash(tokendoctor-replay *), Bash(tokendoctor-audit *), WebFetch(domain:code.claude.com)
argument-hint: [focus]
---

Tune this Claude Code setup for token use. Focus on `$ARGUMENTS` if given.

Before recommending a setting you are not sure of, read its page in Claude Code's current docs:
every page is Markdown at `https://code.claude.com/docs/en/<page>.md` (index:
`https://code.claude.com/docs/llms.txt`; settings in `settings-reference.md`, variables in
`env-vars.md`, costs in `costs.md`, caching in `prompt-caching.md`). The release changes often, so
prefer that to memory or a mirror.

The tokendoctor tools wait behind ToolSearch: load `mcp__tokendoctor__metrics`,
`mcp__tokendoctor__settings`, `mcp__tokendoctor__config_list`, `mcp__tokendoctor__config_set` and
`mcp__tokendoctor__set_setting` in one ToolSearch call first.

1. **Measure.** Call `metrics` (session context, rate limits, cost, the largest context categories,
   daily totals, audit findings). For the longer view run `tokendoctor-sessions --json --days 30`
   and `tokendoctor-replay --json --days 30` (what each smaller window would have saved).
2. **See what can change.** Call `settings` (every setting tokendoctor may change, set or not, with
   its current value and whether a change applies live) and `config_list` (the /config rows).
3. **Propose.** Pick at most five changes, largest saving first. For each give: the setting, the
   current and new value, the evidence from step 1 in one sentence, the trade-off, and whether it
   applies now or at the next session. Costs are dollars at API list prices, which on a plan are not
   what the plan's limits count: speak in shares first. Do not propose a change the numbers do not support.
   **The window.** Claude Code 2.1.334 and later compacts near 400K tokens by itself on most models
   with a 1M window, so there is usually nothing to set. Look for what stands over that default: a
   larger window saved for one model (`compact-window-large`), the 400000 an older tokendoctor wrote
   (`compact-window-default`), an older Claude Code (`compact-window-unset`). Propose a window smaller
   than the default only where the replay shows a clear saving at it, and say what it costs: the extra
   compactions the replay counts, each a pause of about a minute after which Claude may read its files
   again. The replay cannot see that work, so its figure is the most there is to save (in the benchmark
   it promised 74% on a day of work and live runs saved 49%; on a week of work 27% and 8%).
   **The slide.** `tokendoctor.slide: true` makes those compactions elide old tool outputs into short
   pointers instead of summarizing: no pause of about a minute, and every prompt, answer and decision
   stays word for word. Whether it saves money depends on the work. In the benchmark (Claude Code
   2.1.354, Haiku 5.5, a 100K window) a day of coding cost 40% less than with summaries and took 29%
   less time, and reading 40 files one after another cost 12 to 15% more. It leaves more in context
   than a summary does (in real sessions about 165K against 112K), so the requests after it cost more.
   Offer it as a separate choice, to someone who minds the pause or says summaries lose what they
   need, and say both sides. If the audit has `slide-blocked-by-guard`, the slide will
   not run on this login until `tokendoctor-org-install` is run (it prints `sudo` commands to run): say so before
   turning it on.
   **The cache keepalive.** `tokendoctor.keepalive: true` sends a one-word fork shortly before the
   main conversation's one-hour prompt cache expires, so a pause does not end in a rewrite of the
   whole context. Propose it only with the `keepalive-would-save` finding, and quote its numbers
   (rewrites saved, what the pings cost, the pauses pinged for nothing); on a plan a ping spends a
   little of the usage limit, not money. It does nothing on a 5-minute cache: there, `promptCacheTtl:
   "1h"` comes first.
   **How tools are used.** The `usage` part of `tokendoctor-sessions --json` shows which tools fill
   the context, Bash calls that only printed a file, the files read most and how large subagent runs
   grow. Judge from it yourself. `bashOutputMaxChars` caps one Bash output; with the slide on, a
   file printed through Bash that was read or changed again later is the first thing dropped. What a setting cannot fix (how subagents are briefed and sized, what they report back),
   propose as a few lines for the project's memory or CLAUDE.md and show them; the person writes
   them, or asks you to. Leave
   `tokendoctor.slideTo` at its default (25) unless the person asks: a higher one slides more often,
   and every slide re-sends the context once.
4. **Ask.** Use AskUserQuestion (multiSelect) to let the person pick which changes to apply.
5. **Apply** each picked change with `config_set` (a /config row, live) or `set_setting` (a settings
   file, with a backup). Each call asks the person again; a refusal is final for that change.
6. **Report** what changed, what needs a new session (`model`, `effortLevel` and every `env.*`
   value), and suggest running `tokendoctor-sessions --by day` in a few days to compare. Say that
   `/tokendoctor` shows these settings and `/tokendoctor <name> <value>` changes one with no model call.

Never change hooks, permissions or anything outside the `settings` list. Never write files with
other tools.

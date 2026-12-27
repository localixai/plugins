# Getting started

rethink-anything finds what limits a system and looks for a better design of it. A judge with no model in it
decides which versions are better and still right.

## Install

In Claude Code:

```sh
claude plugin install rethink-anything --marketplace localixai/plugins
```

Before Claude Code 2.1.292 that takes two commands: `claude plugin marketplace add localixai/plugins`,
then `claude plugin install rethink-anything@localix-lab`.

In Codex:

```sh
codex plugin marketplace add localixai/plugins
codex plugin add rethink-anything@localix-lab
```

There a skill is called with `$` where this page has `/`. Trust the plugin's hook with `/hooks`: it goes on with an open search when a turn
ends. The judge keeps its versions in `.git`, so Codex asks once to run it outside the sandbox.

Restart Claude Code or Codex. It needs Node.js 20 or newer and git, on macOS or Linux.

## Ask whether it was done

```text
/rethink-anything:look has anyone run a large MoE model from an SSD, and did it work?
```

It searches GitHub, papers, Hacker News and npm, reads what was refused and why, and tells you what nobody does. This needs the
[GitHub command](https://cli.github.com), signed in. Claude also uses it by itself when you ask for a reference or an example.

## Ask what limits it

In a git repository:

```text
/rethink-anything:study why does the search take so long, and would Rust help?
```

A study measures and changes nothing. It answers with what is computed, what each part costs, how the cost
grows, and the floor: the least any method has to do on this machine. The room between the two says whether a
redesign is worth it. Then come a few proposals, ranked, with the arithmetic behind each. Stop there if that is
all you wanted to know.

## Have versions built and judged

```text
/rethink-anything:start search answers in a tenth of the time
```

Claude agrees with you on what counts as better and right, and writes that down in
[the definition file](definition.md). The hard part is the measurement: a judge is as honest as the scenarios it
runs. [Setting up a measurement](../skills/start/measuring.md) has a recipe for each kind of system.

From then on Claude builds versions, and [the judge](how-it-judges.md) keeps the ones that are proven better.
New designs are built side by side, each by a subagent in a worktree of its own.

## Commands

| Command | What it does |
| --- | --- |
| `/rethink-anything:look [what]` | What exists, what was tried, how it ended and why |
| `/rethink-anything:study [what]` | What limits it, the room there is, ranked proposals. Claude may also use it by itself when you ask such a question |
| `/rethink-anything:start [goal]` | Studies, agrees with you on what counts as better and right, then builds and judges versions |
| `/rethink-anything:status` | How much better so far, the lines of design, what was learned |
| `/rethink-anything:stop` | Ends it with the last race and the report |
| `/rethink-anything:show` | The result of the last search as a page, opened in the browser |

## When it ends

The best version meets the original once more on new inputs, and beside it the best known tools, if you named
any. It stays in your working tree, uncommitted: read the report, look at `git diff`, run your own tests, and
commit it yourself.

Claude then shows you the result as a page: what became better, what was tried, and a moving drawing of how the new
design works. It is written for this search, not filled into a form, while its figures come from the judge. The page opens
in your browser and is one file, `page.html` beside the report, that you can send to anybody.

It ends by itself at the target, or when the budget of versions or time runs out. A gain is measured on your
machine, with your scenarios. In code that experts have worked on, expect percents, or a new design.

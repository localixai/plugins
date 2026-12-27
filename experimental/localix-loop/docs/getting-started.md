# Getting started

Install localix-loop, write down what done means and how to measure it, and start a loop in any git repository.

## Install

localix-loop is a Claude Code plugin. It needs Node.js 20 or newer and git.

```sh
claude plugin install localix-loop --marketplace localixai/plugins
```

Before Claude Code 2.1.292 that takes two commands: `claude plugin marketplace add localixai/plugins`,
then `claude plugin install localix-loop@localix-lab`.

Restart Claude Code. To try a clone without installing it, start Claude Code with `claude --plugin-dir /path/to/plugins/experimental/localix-loop`.

## Start a loop

In a git repository with a clean working tree, tell it the goal:

```text
/localix-loop:start make the login test suite pass
```

Claude finds the scorekeeper, the command that measures the goal, shows you the baseline score and a `.localix-loop.json`, and starts once you agree. From then on it works toward the goal, and after every turn the loop runs the scorekeeper itself. See [the definition](definition.md) for every field.

### A new project

In an empty folder, run `git init` and give the goal, or point it at a spec. Nothing measures the goal yet, so the plugin's `examiner` subagent writes the scorekeeper before any code exists: tests from the goal, a score script, and hidden checks kept outside the working tree. It is a different agent from the one that writes the code, and it shows the tests fail first, so an exam that passes on nothing is caught before the loop starts.

## Watch it

While a loop runs, the status line shows the iteration in progress and the score; `/localix-loop` opens a panel with the score, a chart of the kept scores and every iteration. Nothing opens over the chat on its own, and the loop's end is a system notification.

## When it ends

The loop ends when the score reaches the target and the hidden checks pass, when the budget runs out, when the score stops moving for too long, or when you stop it. The working tree holds the best version: `git diff` shows the whole change, and you commit it yourself. The report is in `.git/localix-loop/loops/<id>/REPORT.md`.

## The next goal

Start the next loop the same way, with what you want next: a feature, a change to the spec, or a bug you found ("export breaks on titles with commas"). The examiner extends the project's scorekeeper rather than writing a new one: it adds cases for the new goal, for a bug first a case that shows it failing, and changes an old case only where the new goal changes that behaviour on purpose, naming each one. The loop starts with the new cases failing and the old ones passing, and keeps them passing: a new feature cannot quietly break an old one. The hidden checks carry over the same way: the examiner brings them up to the new goal without the coding agent seeing them, and a loop never starts with a definition that names hidden checks it does not have.

## A good scorekeeper

It is objective, one command, fast enough to run every turn, prints a number, and is hard to fake. Counting passing tests, `score: 5 / 8`, gives the loop a gradient; a bare pass or fail does not. For a size or a time, print it and set `direction` to `lower`.

# In Codex

The skills are written for Claude Code. In Codex the same is done like this:

- **The plugin's folder**, `${CLAUDE_PLUGIN_ROOT}` in the skills, is the one that holds `skills/`: two folders above the
  `SKILL.md` you are reading. Write its full path into every command. `scout` is `<that folder>/bin/scout`.
- **Run `rethink` and `scout` outside the sandbox**: ask for that with the command and for the prefix
  `node <that folder>/scripts/rethink.mjs`, so that the person is asked once. The judge keeps the versions in `.git`, which
  the sandbox closes, and `scout` needs the network. When it is refused, say so and stop: nothing can be judged.
- **What the person asks** is the text after the skill's name; `$ARGUMENTS` stands for it. A line that starts with `!` and a
  command in backticks is a command for you to run.
- **Subagents** (`scout`, `builder`, `skeptic`) are described in `<that folder>/agents/*.md`. Start one of your own, give it that
  file's path to read first, and the task. A `builder` also needs a worktree: `git worktree add --detach <a temporary folder>`, removed when
  its line is done. Without subagents do these parts yourself, one after the other, the skeptic's last.
- **Wait for your subagents before you end a turn.** The plugin's hook goes on with an open search, and it cannot see them here.
  The hook runs only after the person has trusted it with `/hooks`; until then go through the budget in one turn.
- Pictures are opened with your own tool for viewing images.

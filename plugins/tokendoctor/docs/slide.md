# The slide

Where Claude Code would summarize the conversation, tokendoctor can elide old tool outputs into short pointers instead. Every prompt, answer and decision stays word for word, and there is no summary pause.

## Turn it on

It is off by default.

```text
/tokendoctor slide on
```

Or `tokendoctor-set tokendoctor.slide true --write`, or pick it in `/tokendoctor:optimize`. It applies from the next session.

## How it works

- **What goes first.** Reads made stale by a later read or edit of the same file, then what edits wrote (it is on disk), then the oldest outputs. The recent tail, outputs the model has not answered yet and Agent results stay.
- **How far.** It frees down to `slide-to` percent (default 25) of where Claude Code compacts, so slides are rare. Each one re-sends the context once, as a summary does; a pointer is never touched again.
- **What a pointer says.** That the output was elided and how long it was; the call right before it says what it was. What all of them mean is said once, on the first.
- **When it summarizes after all.** `/compact` still summarizes, and so does a slide that cannot free enough, and a plugin's `$.session.compact`.
- **The window.** It works from wherever Claude Code compacts: near 400K tokens by itself on most models with a 1M window, or the window you set.
- **Idle compaction.** It takes the compaction Claude Code starts before the hour's cache expires too.

## Team and Enterprise logins

On a Team or Enterprise login, and on machines with managed settings, Claude Code seats its built-in guard, `cc-plugin-sec-default`, ahead of the mods you install, and it sends compaction past them: the slide cannot run, and the audit (`slide-blocked-by-guard`) and `/tokendoctor slide` say so.

`tokendoctor-org-install` installs tokendoctor as the machine's own mod, which runs after the guard: a root-owned copy in the system folder and `managed-settings.d/50-tokendoctor.json` with `appendPlugins`. It is a dry run first, then the `sudo` commands it prints, to read and run yourself; `--uninstall` undoes it.

```sh
tokendoctor-org-install [--write] [--uninstall]
```

Where your organization delivers its own managed settings, files are ignored and only an administrator can add it.

## Slide against summary

Measured on Claude Code 2.1.354 on 22 December 2026, Haiku 5.5, a 100K window so that it compacts several times. The first two tasks are [bench](https://github.com/localixai/plugins/blob/main/plugins/tokendoctor/bench/README.md)'s: Claude Code does a TypeScript project against acceptance tests it cannot change.

| Task | With summaries | With slides | Waiting on them |
| --- | --- | --- | --- |
| a day of work in 7 requests, 2 runs each | $0.260, 1108 s | $0.156 (**−40%**), 790 s (**−29%**) | 94–117 s, under 1 s |
| four libraries from their stubs in one request, 2 runs each | $0.128, 685 s | $0.078 (**−39%**), 417 s (**−39%**) | 48–71 s, under 1 s |
| 40 files read one by one, then questions about early ones, 3 runs each | $0.076, 107 s | $0.087 (+15%), 91 s (−15%) | |
| the same, then the files deleted and questions from memory, 3 runs each | $0.076, 103 s | $0.085 (+12%), 97 s (−6%) | |

Every run of the first two passed all its tests (307 and 238). After its summaries Claude read 4 and 5 files again in the day of work, 1 and 10 in the libraries, and none after the slides. On the reading tasks the slide costs more, since it leaves more in context than a summary does.

In the author's own sessions of the last 45 days, on Opus 5.5, a slide took the context from 319K to 165K with no pause, and a summary from 567K to 112K. On Opus 5.6, 35 summaries paused the work for 54 s each (medians).

Every run since November, on earlier versions of Claude Code too, is in [HISTORY.md](https://github.com/localixai/plugins/blob/main/plugins/tokendoctor/bench/HISTORY.md).

### What a summary loses

Measured with `--task recall`: the session starts with five decisions from the person, the files are deleted after reading, and the follow-up asks for the decisions and eight KEYs the model noted. In December (Claude Code 2.1.354, Haiku 5.5, 3 runs each) both kept every decision. The summary kept 8 of 8 KEYs in every run; the slide kept 8, 8 and 6. In the run with 6 the model had never written one of the two down, and it overlooked the other, which still stood word for word in the conversation. A slide keeps what was said, so a fact that stood only in a tool's output goes with that output, where a summary can carry it.

So the slide has not been shown to answer better than a summary. What it saves is the pause, and on coding work the money.

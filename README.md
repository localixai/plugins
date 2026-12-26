<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo.svg">
    <img src="assets/logo-light.svg" width="72" height="72" alt="Localix Lab">
  </picture>
</p>

<h1 align="center">Localix Lab plugins</h1>

<p align="center">
  <strong>Claude Code plugins from Localix Lab, in one marketplace</strong>
  <br>
  See where your tokens go, wake the agent that already knows the code, loop until the tests prove it,
  find a better algorithm, test and film your app, and keep the computer awake while the agent works.
</p>

<p align="center">
  <a href="https://github.com/localixai/plugins/actions/workflows/ci.yml"><img src="https://github.com/localixai/plugins/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-black" alt="MIT License"></a>
  <a href="https://localix.ai/plugins"><img src="https://img.shields.io/badge/docs-localix.ai%2Fplugins-black" alt="Docs"></a>
</p>

```sh
claude plugin install <name> --marketplace localixai/plugins
```

That needs Claude Code 2.1.292 or later. On an older one, add the marketplace first: `claude plugin
marketplace add localixai/plugins`, then `claude plugin install <name>@localix-lab`.

<p align="center">
  <a href="plugins/tokendoctor"><img src="site/public/og-tokendoctor.png" width="49%" alt="tokendoctor: see where your tokens go; the author’s last 45 days replayed at smaller compaction windows"></a>
  <a href="plugins/dispatch"><img src="site/public/og-dispatch.png" width="49%" alt="dispatch: the agent that knows gets the task; a held call names the agent that built the phone layout"></a>
  <a href="plugins/localix-loop"><img src="site/public/og-localix-loop.png" width="49%" alt="localix-loop: done means proven; each change scored, kept or rolled back"></a>
  <a href="plugins/awake"><img src="site/public/og-awake.png" width="49%" alt="awake: your computer stays awake; awake status and the caffeinate that holds the computer"></a>
  <a href="plugins/test-anything"><img src="site/public/og-test-anything.png" width="49%" alt="test-anything: your agent tests any app; one shop app on Linux, Android and an iPhone"></a>
  <a href="plugins/demo-anything"><img src="site/public/og-demo-anything.png" width="49%" alt="demo-anything: your agent films the demo; a frame of its film of a notes app"></a>
</p>

| Plugin | What it does | Measured |
| --- | --- | --- |
| [tokendoctor](plugins/tokendoctor) | Replays your own past sessions to show what each change would have saved, then changes only what you pick. | Its slide instead of a summary: a day of coding cost 40% less and took 29% less time. Work that only reads cost 12 to 15% more. |
| [dispatch](plugins/dispatch) | Finds the subagent or past session that already did the work, and wakes it with its memory. | A follow-up by the woken agent cost 45% less and took 56% less time than by a fresh one. |
| [localix-loop](plugins/localix-loop) | A hook runs your checks after every change, keeps only what improves the score, and rolls back the rest. | Never said "done" while the acceptance test failed. It takes longer than one prompt. |
| [rethink-anything](plugins/rethink-anything) | Your agent finds what limits a system (a model, an engine, a codec, a compiler, a server), redesigns it on every level and has each version judged. | On five small systems of ours: 4.8× to 85×, every wrong or useless edit turned down. The edits were ours, not an agent’s. |
| [awake](plugins/awake) | Keeps the computer awake while an agent works, and lets it sleep when the agent goes quiet. | Claude Code stops holding a Mac awake 30 seconds after it answers. awake holds until the background work is done. |
| [test-anything](plugins/test-anything) | Your agent explores a web or native app, reports bugs with a clip and leaves tests that replay with no model. | All 6 seeded bugs found on Linux, Android and macOS, 5 on an iPhone, no false reports, $1.26 to $1.66 a run. |
| [demo-anything](plugins/demo-anything) | Your agent writes a short scenario; the plugin plays it like a person and cuts an MP4, a GIF and a poster. | A 23-second film recorded and cut in 34 seconds. |
| [localix-twin](https://github.com/localixai/localix-twin) | Disposable twins of a computer: macOS, Linux, Android and iPhone to see, click and type into. | In its own repository. |

How each number was measured is in the plugin's README, the losing runs too.

Each plugin's folder has its README and changelog; guides are on
[localix.ai/plugins](https://localix.ai/plugins). Update every plugin with
`claude plugin marketplace update localix-lab`. An install from the old `localixai/tokendoctor`
address keeps working and updates from here.

[Issues](https://github.com/localixai/plugins/issues/new/choose) · [r/LocalixLab](https://www.reddit.com/r/LocalixLab/) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Buy us a coffee](https://buymeacoffee.com/localix) · [MIT](LICENSE)

<p align="center">
  <sub>Made by <a href="https://localix.ai">Localix Lab</a> · Exploring what's next, and making it.</sub>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo.svg">
    <img src="assets/logo-light.svg" width="72" height="72" alt="Localix Lab">
  </picture>
</p>

<h1 align="center">Localix Lab plugins</h1>

<p align="center">Claude Code plugins from Localix Lab, in one marketplace.</p>

<p align="center">
  <a href="https://github.com/localixai/plugins/actions/workflows/ci.yml"><img src="https://github.com/localixai/plugins/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-black" alt="MIT License"></a>
  <a href="https://plugins.localix.ai"><img src="https://img.shields.io/badge/docs-plugins.localix.ai-black" alt="Docs"></a>
</p>

```sh
claude plugin marketplace add localixai/plugins
claude plugin install <name>@localix-lab
```

| Plugin | What it does |
| --- | --- |
| [tokendoctor](plugins/tokendoctor) | The same Claude Code for up to 38% less. Replays your own past sessions to show what each change would have saved, then changes only what you pick. |
| [awake](plugins/awake) | Keeps the computer awake while an agent works, and lets it sleep when the agent goes quiet. |
| [localix-loop](plugins/localix-loop) | An agent loop for Claude Code where "done" means proven: a hook runs your checks after every change, keeps only what improves the score, and rolls back the rest. |
| [dispatch](plugins/dispatch) | Sends each task to the agent that already did the work: it finds the subagent or past session that knows it, wakes it with its memory, and queues the rest by priority. |
| [localix-twin](https://github.com/localixai/localix-twin) | Disposable twins of a computer for agents and people: macOS, Linux, Android and iPhone to see, click, type into, run and style in seconds, then throw away. |
| [test-anything](plugins/test-anything) | Your agent tests any app: it explores a web app, or a native one on macOS, Linux, Android or iPhone, reports bugs with video and evidence, and leaves flows that replay with no model. |
| [demo-anything](plugins/demo-anything) | Your agent films a polished demo of your app: it writes a scenario, the plugin plays it with a human feel, records it crisp and cuts it into an MP4, a README GIF and a poster. |

Each plugin's folder has its README and changelog; guides are on
[plugins.localix.ai](https://plugins.localix.ai). Update every plugin with
`claude plugin marketplace update localix-lab`. An install from the old `localixai/tokendoctor`
address keeps working and updates from here.

[Issues](https://github.com/localixai/plugins/issues/new/choose) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Buy us a coffee](https://buymeacoffee.com/localix) · [MIT](LICENSE)

<p align="center">
  <sub>Made by <a href="https://localix.ai">Localix Lab</a> · Exploring what's next, and making it.</sub>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo.svg">
    <img src="assets/logo-light.svg" width="72" height="72" alt="Localix Lab">
  </picture>
</p>

<h1 align="center">Localix Lab plugins</h1>

<p align="center">
  <strong>One marketplace for our Claude Code plugins</strong>
</p>

<p align="center">
  tokendoctor, awake, localix-loop and localix-twin from Localix Lab. Add the marketplace once, then install the ones you want.
</p>

<p align="center">
  <a href="https://github.com/localixai/plugins/actions/workflows/ci.yml"><img src="https://github.com/localixai/plugins/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-black" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/macOS%20%C2%B7%20Linux-black" alt="macOS and Linux">
  <a href="https://buymeacoffee.com/localix"><img src="https://img.shields.io/badge/Buy%20us%20a%20coffee-black?logo=buymeacoffee&logoColor=white" alt="Buy us a coffee"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#the-plugins">The plugins</a> ·
  <a href="#updating">Updating</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="https://localix.ai">localix.ai</a>
</p>

## Quick start

1. Add the marketplace:

   ```sh
   claude plugin marketplace add localixai/plugins
   ```

2. Install a plugin from it, for example tokendoctor:

   ```sh
   claude plugin install tokendoctor@localix-lab
   ```

3. Restart Claude Code. Each plugin's README below says what to run first.

## The plugins

| Plugin | What it does | Install |
| --- | --- | --- |
| [tokendoctor](plugins/tokendoctor) | The same Claude Code for up to 38% less. Replays your own past sessions to show what each change would have saved, then changes only what you pick. | `claude plugin install tokendoctor@localix-lab` |
| [awake](plugins/awake) | Keeps the computer awake while an agent works, and lets it sleep when the agent goes quiet. | `claude plugin install awake@localix-lab` |
| [localix-loop](plugins/localix-loop) | An agent loop where "done" means proven: a hook runs your checks after every change, keeps only what improves the score, and rolls back the rest. | `claude plugin install localix-loop@localix-lab` |
| [test-anything](plugins/test-anything) | Your agent tests any app: it explores a web app, or a native one on macOS, Linux, Android or iPhone, reports bugs with video and evidence, and leaves flows that replay with no model. | `claude plugin install test-anything@localix-lab` |
| [demo-anything](plugins/demo-anything) | Your agent films a polished demo of your app: it writes a scenario, the plugin plays it with a human feel, records it crisp and cuts it into an MP4, a README GIF and a poster. | `claude plugin install demo-anything@localix-lab` |
| [localix-twin](https://github.com/localixai/localix-twin) | Disposable twins of a computer for agents and people: macOS, Linux, Android and iPhone to see, click, type into, run and style in seconds, then throw away. | `claude plugin install localix-twin@localix-lab` |

tokendoctor, awake and localix-loop run on macOS and Linux and need Node.js 20 or newer; each lives in
its own folder under `plugins/`, with its own README, changelog and tests. localix-twin lives in its
own repository, [localixai/localix-twin](https://github.com/localixai/localix-twin) ([twin.localix.ai](https://twin.localix.ai)),
and is installed from there at the tag this marketplace pins; its twins run on a Mac.

## Updating

```sh
claude plugin marketplace update localix-lab
```

If you installed tokendoctor before it moved here, from `localixai/tokendoctor`, you don't need to
do anything: your marketplace keeps its name and updates come from this repository.

## Support

These plugins are free and made by a small lab without investors. If they save you time, you can
[buy us a coffee](https://buymeacoffee.com/localix).

Questions and bugs: [open an issue](https://github.com/localixai/plugins/issues/new/choose) and pick
the plugin. A security problem: privately, as [SECURITY.md](SECURITY.md) says, never in a public
issue.

## Contributing

Start with [AGENTS.md](AGENTS.md), then the guide of the plugin you are changing.
[CONTRIBUTING.md](CONTRIBUTING.md) has the commands.

## License

[MIT](LICENSE).

<p align="center">
  <sub>Made by <a href="https://localix.ai">Localix Lab</a> · Exploring what's next, and making it.</sub>
</p>

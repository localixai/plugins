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
  See where your tokens go, wake the agent that already knows the code, and have your agent test the app.
  Beside them, the experiments we are trying.
</p>

<p align="center">
  <a href="https://github.com/localixai/plugins/actions/workflows/ci.yml"><img src="https://github.com/localixai/plugins/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-black" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/Claude%20Code%202.1.292%2B-black" alt="Claude Code 2.1.292 or later">
  <a href="https://buymeacoffee.com/localix"><img src="https://img.shields.io/badge/Buy%20us%20a%20coffee-black?logo=buymeacoffee&logoColor=white" alt="Buy us a coffee"></a>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#plugins">Plugins</a> ·
  <a href="#experimental">Experimental</a> ·
  <a href="#archive">Archive</a> ·
  <a href="https://localix.ai/plugins/docs">Docs</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

## Install

```sh
claude plugin install <name> --marketplace localixai/plugins
```

On a Claude Code older than 2.1.292, add the marketplace first: `claude plugin marketplace add
localixai/plugins`, then `claude plugin install <name>@localix-lab`. To bring every plugin up to date:
`claude plugin marketplace update localix-lab`.

## Plugins

The ones we keep developing.

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="plugins/tokendoctor"><img src="assets/cards/tokendoctor.png" alt="tokendoctor: the author's last 45 days replayed at smaller compaction windows"></a>
      <br><b><a href="plugins/tokendoctor">tokendoctor</a></b> replays your own past sessions to show what each change would have saved, then changes only what you pick.
      <br><br><sub>Its slide instead of a summary: a day of coding cost 40% less and took 29% less time. Work that only reads cost 12 to 15% more.</sub>
    </td>
    <td width="50%" valign="top">
      <a href="plugins/dispatch"><img src="assets/cards/dispatch.png" alt="dispatch: a held call names the agent that built the phone layout"></a>
      <br><b><a href="plugins/dispatch">dispatch</a></b> finds the subagent or past session that already did the work, and wakes it with its memory.
      <br><br><sub>A follow-up by the woken agent cost 45% less and took 56% less time than by a fresh one.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="plugins/test-anything"><img src="assets/cards/test-anything.png" alt="test-anything: one shop app in a browser, on Linux, Android and an iPhone"></a>
      <br><b><a href="plugins/test-anything">test-anything</a></b> has your agent explore a web or native app, report bugs with a clip and leave tests that replay with no model.
      <br><br><sub>All 6 seeded bugs found on Linux, Android and macOS, 5 on an iPhone, no false reports, $1.26 to $1.66 a run.</sub>
    </td>
    <td width="50%" valign="top">
      <a href="https://github.com/localixai/localix-twin"><img src="assets/cards/localix-twin.png" alt="localix-twin: one app on a macOS desktop and on an Android phone"></a>
      <br><b><a href="https://github.com/localixai/localix-twin">localix-twin</a></b> gives your agent a clean computer of its own: macOS, Linux, Android or iPhone, to see, click and type into.
      <br><br><sub>Lives in its own repository; installed from here like the rest.</sub>
    </td>
  </tr>
</table>

## Experimental

They work and install the same way. Their commands and formats may still change, and some may end in the archive.

<table>
  <tr>
    <td width="33%" valign="top">
      <a href="experimental/localix-loop"><img src="assets/cards/localix-loop.png" alt="localix-loop: each change scored, kept or rolled back"></a>
      <br><b><a href="experimental/localix-loop">localix-loop</a></b> runs your checks after every change, keeps only what improves the score, and rolls back the rest.
      <br><br><sub>It never said "done" while the acceptance test failed. It takes longer than one prompt.</sub>
    </td>
    <td width="33%" valign="top">
      <a href="experimental/rethink-anything"><img src="assets/cards/rethink-anything.png" alt="rethink-anything: six versions of a search service, each judged, 65 times better at the end"></a>
      <br><b><a href="experimental/rethink-anything">rethink-anything</a></b> finds what limits a system (a model, an engine, a codec, a compiler, a server), redesigns it on every level and has each version judged.
      <br><br><sub>On five small systems of ours: 4.8× to 85×, every wrong or useless edit turned down. The edits were ours, not an agent's.</sub>
    </td>
    <td width="33%" valign="top">
      <a href="experimental/demo-anything"><img src="assets/cards/demo-anything.png" alt="demo-anything: a frame of its film of a notes app"></a>
      <br><b><a href="experimental/demo-anything">demo-anything</a></b> plays a short scenario your agent wrote, like a person, and cuts an MP4, a GIF and a poster.
      <br><br><sub>A 23-second film recorded and cut in 34 seconds.</sub>
    </td>
  </tr>
</table>

How each number was measured is in the plugin's README, the losing runs too. An install from the old
`localixai/tokendoctor` address keeps working and updates from here.

## Archive

No longer developed or in the marketplace; the code and the docs stay to read.

- [awake](archive/awake): kept the computer awake while an agent worked. Last release
  [0.4.0](https://github.com/localixai/plugins/releases/tag/awake-v0.4.0).

## Support

These plugins are free and made by a small lab without investors. If they save you time, you can
[buy us a coffee](https://buymeacoffee.com/localix).

[Issues](https://github.com/localixai/plugins/issues/new/choose) for bugs ·
[r/LocalixLab](https://www.reddit.com/r/LocalixLab/) for questions and ideas ·
[SECURITY.md](SECURITY.md) for a security problem, privately

## Contributing

Each plugin's folder is all of it: its README, docs, changelog, guide (`AGENTS.md`), code and tests.
[CONTRIBUTING.md](CONTRIBUTING.md) says how to try a change and send it.

## License

[MIT](LICENSE).

<p align="center">
  <sub>Made by <a href="https://localix.ai">Localix Lab</a> · Exploring what's next, and making it.</sub>
</p>

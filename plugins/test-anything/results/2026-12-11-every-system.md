# One app on every system (2026-12-11)

The same small shop, Tiny Shop, was built natively for four systems and tested on each by one
headless Claude Code session with only test-anything's tools, then its recorded flows were replayed
twice with no model. The web shop of the earlier passes is in [2026-12-10.md](2026-12-10.md) and
the files after it.

## The fixture

`fixtures/native/` holds Tiny Shop three times with the same screen, names and seeded bugs:
SwiftUI for macOS and iPhone (`swiftui/`), plain Android views (`android/`), GTK 3 in Python for
Linux (`linux/`). Each `build.sh` builds it with no project files. The six seeded bugs are in
[`fixtures/native/SEEDED.md`](../source/fixtures/native/SEEDED.md): a total that ignores quantity (N1), a
dead "Apply" (N2), an email without "@" accepted (N3), a crash on "Place order" with an empty cart
(N4), an icon button with no accessible name (N5), and a quantity that goes below one (N6). The
tester never sees that file.

## How it was run

Each twin of localix-twin 0.2.0 on one Mac (Apple silicon), one at a time: `lxd-linux` (Ubuntu
24.04, Xfce), `ta-droid` (Android 17), `phone2` (iOS 27 Simulator), `ta-mac` (macOS 26). The app was
built, put in and installed as the skill says. Then, in an empty folder:

```
claude -p --plugin-dir plugins/test-anything --allowedTools mcp__plugin_test-anything_test-anything \
  --max-budget-usd 3 "Test the <system> app <app> on the <system> twin <name> (open \
  twin:<name>:<app> with test-anything). Find as many real bugs as you can, as a careful tester. \
  Report each bug: steps, expected, actual."
```

The model is Claude Code's default; costs are what Claude Code reports (list price). The flows the
session left in the run's `tests/` were replayed twice by `replay` with no model.

## Results

| System  | How it sees the app      | Seeded found of 6 | Other real faults found |  Time |  Cost | Replay, no model              |
| ------- | ------------------------ | ----------------: | ----------------------: | ----: | ----: | ----------------------------- |
| Linux   | the tree (AT-SPI)        |                 6 |                       1 |  3:53 | $1.33 | 3 flows, green twice          |
| Android | the tree (`uiautomator`) |                 6 |                       5 | 11:06 | $1.66 | 48 steps, green twice (2 min) |
| iPhone  | the screen               |                 5 |                       3 |  3:39 | $1.26 | 56 steps, green twice (4 s)   |
| macOS   | the tree (agent-desktop) |                 6 |                       3 |  4:12 | $1.33 | 39 steps, green twice (21 s)  |

No report was false. On the iPhone the missing name (N5) cannot be seen without a tree: the tester
reported the star button as doing nothing, which is true, but not that it has no name. The other
faults are real ones nobody seeded: the order message says "and 0 more" for one item, the cart is
not cleared after an order, an order goes through with every quantity at zero, Android loses the
cart when the screen turns, the layout breaks at the largest text size, and on macOS the order's
message sits below the window's visible area.

A crash is found with no model on each system: from the crash log on Android, the crash reports on
macOS and the Simulator, the process gone on Linux. The replay that walks into N4 stops there with
the crash as its finding.

## Windows

twin has no Windows guest. A Windows 11 machine under QEMU, attached to twin by its VNC screen
(`twin attach`), was opened with `os: windows` and an SSH `shell`: Notepad started on the signed-in
desktop, `screenshot`, `tap` and `type` worked, and `run` answered in PowerShell. Two limits found
and written into the skill: the window opens without keyboard focus (tap it before typing), and
PowerShell over SSH has no desktop, so UI Automation sees no window there. No seeded app was run on
Windows.

## Faults in test-anything found on the way, all fixed

- `twin type` does not reach a text field in the Android emulator; text goes through `input text`.
- The Android tree took up to 2 s a read; checks wait on it less often.
- A crash on macOS left "quit unexpectedly" dialogs piling over the next session's app; the twin is
  told to show none.
- A step that crashes the app was not recorded, so its replay passed; it is now recorded with the
  crash as its finding.
- AT-SPI gave a GTK entry no name; its placeholder is used, as browsers do.
- A Linux app kept its last cart between sessions; `open` starts it fresh.

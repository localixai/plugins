# Device matrix

One call pictures every screen of a web app on many devices and says where the layout breaks.

## Run it

Ask your agent for it (the `matrix` tool; `devices` lists the presets and the lanes ready on your machine),
or run the same thing in a shell:

```sh
test-anything matrix https://example.com/ --screens /,/pricing \
  --devices core,fold-open --schemes dark,light --lanes chrome,safari-ios
```

The result is `contact-sheet.png`: one cell per screen and device, labelled
`screen · device · size · scheme · lane`, outlined when a detector found something, with the findings in
`report.html`. The matrix is kept as `*.matrix.json` in the run's `tests/` and runs again with no model.

The detectors look for what only shows on some screens: cut-off text, small touch targets, content under a
fixed bar, controls in the notch area.

A screen that needs state is a seed address that writes storage and redirects. It may also click controls by
name to reach a state, such as a session's first card.

## The lanes

| Lane | What it is | Needs |
| --- | --- | --- |
| `chrome` | Chromium with the device's screen, density, touch and safe areas emulated; all detectors; each device leaves a flow | nothing more |
| `safari-ios` | Real Safari in an iOS Simulator that is already booted; pictures only | Xcode (`xcrun simctl`), a booted simulator |
| `edge-windows` | Edge or Chrome on a Windows machine, driven through its DevTools port; desktop devices only | `--endpoint http://127.0.0.1:PORT`, a tunnel to a browser started with `--remote-debugging-port=PORT` |
| `android` | Chrome on an Android device of `localix-twin`, driven over its DevTools socket: the device's real viewport, density and touch; all detectors | `twin` and the Android SDK's `adb`; an Android twin (`twin create phone --os android`), `--twin NAME` for another than the first |

### Safari

`simctl` can open an address but cannot close a tab. The same address reuses its tab, every other address is a
new one, and the lane never closes tabs, its own or anyone's. So tabs from earlier runs show in an iPad's
tab strip; close them in the simulator by hand.

### Android

The lane starts a stopped twin with `twin up`, opens Chrome on it, forwards its DevTools socket with
`adb forward` and makes the app's `localhost` reachable with `adb reverse`. It sets a foldable or a tablet as the
same device with `wm size` and `wm density`. Afterwards it puts the screen back, removes the forwards and
stops the twin if it started it. Phones, foldables and tablets run there, laptops do not. A tab opened by
the matrix is closed; others are left. Without `twin` or the SDK the lane says so and is skipped.

## When a picture is taken

Once the page has painted: fonts ready, no visible animation running, a frame with content that has held
still, on a page at least 3 s old (`settle_ms`). A screen that stays one flat colour is reported as
`blank-screen`, never kept as an empty tile.

## What counts as a small control

A control is small when the area a finger hits is under 44 px, not when its box is. Points around the
control's centre (a 42×42 square: corners and edges) are hit-tested, so a pill grown to 44 px by an
invisible `::after` layer is not reported, and a plain 36 px one is.

Only a control a finger can reach is judged. One under another layer (the screen beneath a stacked page, a
closed panel), under an `aria-hidden` or `inert` ancestor, or invisible (`opacity: 0`) is counted as hidden and
is no finding. A word inside running text is none either (WCAG 2.5.8's inline exception).

A full-height strip at a screen edge, 24 px wide or less with `touch-action` none or a pan axis, is let through
while hit-testing: it is an edge-swipe zone, which takes gestures and passes a tap. A probe point off the
screen is no miss.

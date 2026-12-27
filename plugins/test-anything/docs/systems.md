# Every system

What the agent sees on each system, how an app is named, and how a crash is found.

## Web and native

A web app runs in Chromium on your machine. A native app runs in a twin, a virtual machine of
[localix-twin](https://github.com/localixai/localix-twin) on a Mac with Apple silicon, and is named as
`twin:NAME:APP`. The agent reads the app as an accessibility tree where the system gives one, and works
by the screen where it does not.

| System | The agent sees | The app is named by | Crashes found from |
| --- | --- | --- | --- |
| Web | the tree, in Chromium | its address | the console |
| macOS | the tree (agent-desktop) | its name | the crash report |
| Linux | the tree (AT-SPI), GTK or Qt | the command that starts it | the process gone |
| Android | the tree (`uiautomator`) | its package | the crash log |
| iPhone | the screen | its bundle id | the Simulator's report |
| Windows | the screen | its program | none yet |

On every system the agent can also run a command on the machine, which is often the shortest way to a
state: seed data, clear storage, read a log. With `fresh` each session gets a clone of the twin, removed
when the session ends.

## Setting a system up

When twin, a twin or a tool inside one is missing, the agent installs it by the
[skill](../skills/test/SKILL.md)'s steps and asks you only for what needs you: a download to accept, a
password, a licence.

twin has no Windows guest: you run Windows 11 under QEMU by twin's guide and attach it by its screen. The
skill says how.

# Programs

The tool takes one argument, `program`: plain JavaScript, a few lines for a whole task. It is run by an evaluator of the plugin's own,
which has the language and the functions below and nothing else: no files, no network, no shell. What it prints, or the value of its last
line, is the answer. With neither, the answer is what has changed in the window.

`stop` ends the program that runs. A call with no `program` waits on for one that was not done in time.

## In windows

| | |
| --- | --- |
| `open('Notes')` | An app by its name, a file by its path, a page by its address. What follows works there. What it answers is that app: `const mail = open('Mail')` |
| `click`, `double`, `right`, `hover`, `drag` | By a control's words, a pattern, `{ role, name }`, a ref from `look()`, a menu command (`'File › Export As…'`), or a place of the last picture |
| `fill({ Name: 'Ada', Date: '2027-01-15', Gift: true })` | A whole form at once: texts, dates, boxes, lists, radio buttons by the words of their group |
| `select`, `type`, `press('Cmd+S')`, `scroll` | |
| `find`, `wait`, `has`, `one`, `all` | Looks for a thing, waits for it, or answers with it. `all()` has those that are scrolled away too |
| `look()`, `text()`, `menu()`, `shot()` | The window as an outline, its words, its commands, a picture |
| `system` | The icons of the menu bar and what they open, and the Dock |

A thing that is not there is waited for as long as what was done before may still bring it. A line that cannot be done ends the program,
with why, and the window as it is then.

## By commands

Apps that take commands have them in JavaScript, as the system's own JavaScript for Automation does:

```js
const { reminders } = Application('Reminders')
reminders.byName('Call the bank').completed = true
reminders.whose({ completed: false }).name()
```

`Application('Mail').help()` tells an app's words. Commands that run code (`do script`, `do JavaScript`), terminals and script editors
are not given.

## Asking you

| | |
| --- | --- |
| `{ asks: 'Send it to Anna?' }` | After any act: it waits for your yes. See [Questions](questions.md) |
| `ask('Which of the two?')` | A question by itself, answered yes or no |
| `yourTurn('Sign in to the shop', () => has('My orders'))` | Calls you to do what only you can. The window says what, with Done and Skip. It goes on by itself once the second part is so; Done is for when it did not notice |

However long you take, it is not the program's time. A program has 15 minutes of its own.

/**
 * macOS, as the tool is told of it before anything of the strategy runs: what it is called, what of the tool it has, and where the
 * person gives the leaves it needs.
 */
import type { System } from '@computer-use/tool'

const COMMANDS = `By commands, with no window and in milliseconds: the first choice for what an app keeps (Reminders, Notes, Calendar, Mail, Contacts,
Messages, Music, Photos, Finder's files, Safari's and Chrome's tabs, Pages, Numbers, Keynote; the dark look by System Events), as JavaScript for
Automation has them:
\`const mail = Application('Mail'); const { messages } = mail.inbox; messages[0].flaggedStatus = true; messages.whose({ readStatus: false }).subject()\`
A property is called to be read and assigned to be set. Of a list all answer at once: notes.name(), messages.slice(0, 20).pick('subject', 'sender').
New: notes.push(app.Note({ body })), app.make({ new, at, withProperties }). A note is HTML: note.body = note.body() + '<div>…</div>'. Path('~/a.txt') is a file. mail.help() and mail.help('message') tell an app's words.`

const OVER = `system  the menu bar's icons and what they open: system.click('Clock'); the Dock after system.hover('bottom')`

export const MACOS: System = {
  name: 'macOS',
  computer: 'Mac',
  settings: 'com.apple.systempreferences',
  signs: true,
  commands: COMMANDS,
  over: OVER,
  leaves: {
    reads: 'Accessibility (System Settings, Privacy & Security)',
    sees: 'Screen & System Audio Recording (System Settings, Privacy & Security)',
  },
}

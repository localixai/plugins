# Questions

Your agent's questions stand in a small window of the helper app, at the top right of the screen you are at. It takes no keys, so what you
type elsewhere answers nothing, and it is pressed with the pointer or by VoiceOver. A press in its first half second is not heard: it was on its way
to what stood there before.

## What is asked

- **What the agent marks.** It is told to ask in the very line that sends, pays, publishes or deletes. Under its words the window says what is
  really done, by the name of what is pressed: `Press “Send” in Safari`. It is checked again after your yes, and if something else stands there by
  then, nothing is pressed.
- **Commands that cannot be taken back.** `delete`, `send`, `empty` and their like are refused without a question, whatever the agent thinks of
  them. The question names the thing: `Delete the note “Trip” in Notes`.
- **Who may use it at all**, once for each program.

A no ends that step, and the agent is told to leave it. Don't Allow to macOS's own question about an app's commands closes that app to the agent for the
whole session, by its windows too.

## What is never done

- Password managers, the system's password questions and the keychain are neither read nor pressed. A password field is neither read nor filled in.
- The switches of Privacy & Security, Users & Groups, Touch ID, Passwords and Profiles in System Settings. Your agent opens the page, and you switch.
- Programs are not started by opening a file, and nothing is put where things begin by themselves.
- This plugin's own window, and the pages of Localix Code, where an agent would answer its own questions.

## What it does not protect against

- **An agent that does not ask.** A press in a window is not known to send or to pay: only its words are. An agent that leaves the question out presses
  "Send" like any other button. Commands are different, see above.
- **What an app shows.** A page can hold words meant for your agent. What is read is marked as untrusted, and what comes of it is up to the model.
- **Other programs of yours.** A program that has Accessibility itself can press any window on the screen, this one too. If your terminal has it, so has
  whatever your agent runs there.
- **macOS 13 and 14** let any program change the file that says whom you have let. From macOS 15 on, macOS asks you first.

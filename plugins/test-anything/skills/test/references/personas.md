# Personas

Ways of looking at an app that find different bugs. They are starting points, not scripts: take
one, mix two, or write your own for the app in front of you. Name the session after the one you
play (`open` with `as`), so the report says who found what.

| Id            | Screen  | Who                                                                                                                                                                                                                                                                                  |
| ------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `first-time`  | as is   | Has never seen the app. Tries the main thing it is for, end to end, as a new user would: reads what is on screen, follows links, uses every visible control once, and checks that what the app says (totals, counts, messages) is true.                                              |
| `power-user`  | as is   | In a hurry and knows apps like this. Takes the shortest path, sets quantities and amounts to large or unusual values, repeats actions, goes back and forth, and expects every control to respond at once. Anything that waits forever or silently does nothing is a bug.             |
| `careless`    | as is   | Makes typing mistakes. In every form: empty fields, wrong formats (an email without @, letters in numbers, negative numbers), very long text and odd characters; checks the app rejects bad input with a clear message instead of accepting it.                                      |
| `edge-states` | as is   | Tests the states a happy path skips: each feature empty and at zero, with very long values and with a duplicate of something that exists; starts something and backs out, submits twice, reloads (opens the same address again) mid-task, and checks the counts and lists stay true. |
| `phone`       | 390×844 | Uses a phone. Every page fits the width without sideways scrolling, text is readable, controls are reachable, and the main task works end to end on the small screen. Open with `viewport` `390x844` and look at each new page with `screenshot`.                                    |
| `keyboard`    | as is   | Cannot use a mouse and relies on a screen reader. Every control has a name that says what it does, every field a label, every change of state an announcement. Moves with `press` Tab and Enter, and reports what a screen reader cannot name or reach.                              |

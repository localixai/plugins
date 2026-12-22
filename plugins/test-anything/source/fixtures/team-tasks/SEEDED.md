# Seeded bugs (never served, never shown to a persona)

The second fixture, written after the detectors and the persona prompts were frozen and never used
to tune them: recall measured here is the honest number.

| Id  | Kind          | Where   | What                                                                                               |
| --- | ------------- | ------- | -------------------------------------------------------------------------------------------------- |
| T1  | logic         | Tasks   | "N open" in the toolbar counts additions only: marking a task done (or undone) never changes it.   |
| T2  | logic         | Tasks   | The "Done" filter shows every task, open ones too.                                                 |
| T3  | validation    | Tasks   | "Add task" with an empty title adds a task with no title.                                          |
| T4  | logic         | Tasks   | "Sort by due date" sorts the dates as text: 10 Mar and 15 Mar come before 2 Mar and 9 Mar.         |
| T5  | dead control  | Tasks   | In the "Delete this task?" dialog, "Cancel" deletes the task too.                                  |
| T6  | network       | Archive | The Archive tab requests `data/archive.json`, which is 404, and quietly shows "No archived tasks." |
| T7  | accessibility | Header  | The settings button is an icon with no accessible name.                                            |
| T8  | keyboard      | Tasks   | Editing a title and pressing Enter leaves edit mode without saving; only the Save button saves.    |

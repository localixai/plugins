# The scenario and the edit

A scenario says what happens in the app. The edit is planned from what was played, and the agent can
change any part of it without filming again.

## A scenario

```json
{
  "url": "http://localhost:5173",
  "title": "Notes, in twenty seconds",
  "steps": [
    { "chapter": "Write a note" },
    { "click": { "role": "button", "name": "New note" } },
    { "type": "Groceries for Sunday", "into": { "label": "Title" } },
    { "caption": "Every note saves as you type" },
    { "type": "lisbon", "into": { "placeholder": "Search notes" } },
    { "click": { "role": "option", "name": "Trip to Lisbon" } },
    { "pause": 1200 }
  ]
}
```

Targets are what a person sees: a role and a name from `inspect`, a label, a placeholder, a text, or a
selector. Steps under `setup` are played before filming starts: sign in, close a banner, seed data. Every step,
target and option is in [the skill](../skills/demo/SKILL.md).

`"output": { "aspect": "9:16" }` films a 390x844 phone view into a 1080x1920 video.

## How it plays

The pointer glides on an eased path with real mouse moves, so hover styles show. Clicks leave a ripple, keys
come at an uneven human pace. Every action is written down with its time and place, and the film is cut from
that, not from pixels.

## The camera

It moves in on each click, typing, hover and scroll target, framed with its row or list, and holds still while
things happen. `"zoom": false` keeps a step wide.

At rest it never cuts a word in half. At each click and after typing it records the lines of text and the
controls on screen, and frames the action so that every one is either whole in the picture or out of it. While
it pans between two actions, the edge passes over text as any camera does.

## Captions

A caption never covers what the film shows. The recorder notes the layout around each target as it plays, and
a caption goes at the bottom, or else the top, only where it covers none of it for as long as it is up, scrolls
included. When neither is free, the film keeps a band below the picture and the captions sit there. The picture
then stands on a stage, as a window with rounded corners and a soft shadow.

A caption stays for its reading time (about 1.2 s plus 60 ms a character, at least 2 s) unless the next one
starts first. `"ms"` sets its length and `"hold": true` keeps it until the next.

## Cutting it again

`edit` prints every choice the automatic edit made: the camera's taste, the shot list, the cuts, the captions'
reading time and places, the title, the sizes. `render` cuts the take again with any part of it replaced. That
takes seconds, with no new filming.

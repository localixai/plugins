# Getting started

You need Node.js 20 or newer and Chrome or Edge. Films need ffmpeg too.

Ask for what you want explained, and say for whom:

```
/explain-anything:explain how our job queue retries, for new people on the team
```

Your agent reads up on the subject, writes a story of about forty lines, builds the page and looks at it. You get
`<name>.html`, one file that works without a network, and `<name>.look.jpg`, the same page on a desk, on a phone and step by step.

## On the page

- **Play** runs the steps. The arrow keys and the small pictures go to one step.
- **The slider** opens what can be opened.
- **Drag** turns the drawing, except on a phone, where a finger only scrolls the page. A click on a part or a label singles it out.
- **Light / Dark** switches the theme. Until you choose, the page follows your system.
- On a phone the labels are numbers with a list under the drawing, and the camera goes to where each step happens.

## Change it

The story is yours to edit: a line for a thing, a line for what happens. [The story file](story.md) has all of it. Then:

```sh
node scripts/explain.mjs build queue.story
```

from the plugin's folder, or ask your agent.

## For a post

Ask for a film. The square is made for a feed on a phone: the title, the drawing and one sentence at a time. There are 9:16
and 16:10 too, dark or light, each as an mp4 and a gif.

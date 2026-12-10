/**
 * The MCP tools: each one CLI command, its input schema and how its input becomes the command's
 * words. Descriptions say what a tool gives back, so an agent can compose them its own way.
 */

/** What a tool needs from the server: paths made absolute, an inline edit written to disk. */
interface Helpers {
  readonly path: (value: unknown) => string
  readonly writeEdit: (take: string, edit: unknown) => string
}

export interface Tool {
  readonly description: string
  readonly schema: object
  readonly args: (input: Record<string, unknown>, helpers: Helpers) => string[]
}

const object = (properties: Record<string, object>, required: readonly string[]) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
})
const str = (description: string) => ({ type: 'string', description })
const int = (description: string) => ({ type: 'integer', description })

/** A value from the agent as one command word. */
export const word = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : JSON.stringify(value ?? '')

/** `--name value` for each option given. */
const options = (input: Record<string, unknown>, names: readonly string[]): string[] =>
  names.flatMap((name) => (input[name] === undefined ? [] : [`--${name}`, word(input[name])]))

export const TOOLS: Readonly<Record<string, Tool>> = {
  inspect: {
    description:
      "A page's accessibility tree (roles, names, labels), to write a scenario's targets from.",
    schema: object(
      {
        url: str('http(s):// or file:// address'),
        width: int('viewport width, 1280 by default'),
        height: int('viewport height, 720 by default'),
      },
      ['url'],
    ),
    args: (input) => ['inspect', word(input['url']), ...options(input, ['width', 'height'])],
  },
  check: {
    description:
      'Plays every step of a scenario (demo.json) at once with no video: each step ok or FAIL with why, and the page as it was when a step failed. Seconds.',
    schema: object({ scenario: str('path to demo.json') }, ['scenario']),
    args: (input, h) => ['check', h.path(input['scenario'])],
  },
  record: {
    description:
      'Films a scenario and cuts it with the automatic edit: demo.mp4, demo.gif, poster.png, sheet.png (12 frames to look at) and the take (frames, timeline.json) in the out folder. Answers with a report: sizes, seconds, stages, caption places. Re-cut the take with `render`, no new filming.',
    schema: object(
      {
        scenario: str('path to demo.json'),
        out: str('take folder; demo-out beside the scenario by default'),
      },
      ['scenario'],
    ),
    args: (input, h) => [
      'record',
      h.path(input['scenario']),
      ...(input['out'] ? ['--out', h.path(input['out'])] : []),
    ],
  },
  edit: {
    description:
      "The edit a take gets by itself, every value spelled out as JSON: camera taste (maxZoom, minZoom, groupZoom, joinMs, holdMs, moveMs, lookWidth, lookHeight), the shot list (recording ms, crops in viewport px), cuts (keepMs, edgeMs, fastMs, speed), captions (reading time, a place per caption: auto|bottom|top|band, the marks' words and times), title, titleMs and output (aspect, size, fps, zoom, gifWidth, gifMaxBytes). Change any part and pass it to `render`. The take's timeline.json holds every event with its box.",
    schema: object({ take: str('take folder') }, ['take']),
    args: (input, h) => ['edit', h.path(input['take'])],
  },
  render: {
    description:
      "Cuts a filmed take again without filming: the automatic edit with any part replaced by `edit` (same shape as the `edit` tool's answer; leave out what you keep). Writes the take's edit.json and the outputs again; answers with the report.",
    schema: object(
      {
        take: str('take folder'),
        edit: { type: 'object', description: 'parts of the edit to replace' },
      },
      ['take'],
    ),
    args: (input, h) => {
      const take = h.path(input['take'])
      const edit = input['edit'] ? ['--edit', h.writeEdit(take, input['edit'])] : []
      return ['render', take, ...edit]
    },
  },
  frames: {
    description:
      'Stills of a film at chosen seconds, full size unless a width is given: read them to judge a moment as the viewer sees it (text legible, nothing covered, the camera on the action).',
    schema: object(
      {
        film: str('path to demo.mp4'),
        at: { type: 'array', items: { type: 'number' }, description: 'film seconds' },
        out: str('folder for the stills; stills/ beside the film by default'),
        width: int('scale to this width'),
      },
      ['film', 'at'],
    ),
    args: (input, h) => [
      'frames',
      h.path(input['film']),
      '--at',
      (input['at'] as number[]).join(','),
      ...(input['out'] ? ['--out', h.path(input['out'])] : []),
      ...options(input, ['width']),
    ],
  },
  plan: {
    description:
      'A convenience over the same primitives: writes a scenario for a goal with headless claude, then checks it. Writing the scenario yourself after `inspect` gives you more control.',
    schema: object(
      {
        url: str('address to film'),
        goal: str('what the demo should show'),
        out: str('demo.json path'),
      },
      ['url', 'goal'],
    ),
    args: (input, h) => [
      'plan',
      word(input['url']),
      '--goal',
      word(input['goal']),
      ...(input['out'] ? ['--out', h.path(input['out'])] : []),
    ],
  },
}

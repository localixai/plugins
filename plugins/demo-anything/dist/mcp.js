// src/mcp.ts
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

// src/tools.ts
var object = (properties, required) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false
});
var str = (description) => ({ type: "string", description });
var int = (description) => ({ type: "integer", description });
var word = (value) => typeof value === "string" || typeof value === "number" ? String(value) : JSON.stringify(value ?? "");
var options = (input, names) => names.flatMap((name) => input[name] === undefined ? [] : [`--${name}`, word(input[name])]);
var TOOLS = {
  inspect: {
    description: "A page's accessibility tree (roles, names, labels), to write a scenario's targets from.",
    schema: object({
      url: str("http(s):// or file:// address"),
      width: int("viewport width, 1280 by default"),
      height: int("viewport height, 720 by default")
    }, ["url"]),
    args: (input) => ["inspect", word(input["url"]), ...options(input, ["width", "height"])]
  },
  check: {
    description: "Plays every step of a scenario (demo.json) at once with no video: each step ok or FAIL with why, and the page as it was when a step failed. Seconds.",
    schema: object({ scenario: str("path to demo.json") }, ["scenario"]),
    args: (input, h) => ["check", h.path(input["scenario"])]
  },
  record: {
    description: "Films a scenario and cuts it with the automatic edit: demo.mp4, demo.gif, poster.png, sheet.png (12 frames to look at) and the take (frames, timeline.json) in the out folder. Answers with a report: sizes, seconds, stages, caption places. Re-cut the take with `render`, no new filming.",
    schema: object({
      scenario: str("path to demo.json"),
      out: str("take folder; demo-out beside the scenario by default")
    }, ["scenario"]),
    args: (input, h) => [
      "record",
      h.path(input["scenario"]),
      ...input["out"] ? ["--out", h.path(input["out"])] : []
    ]
  },
  edit: {
    description: "The edit a take gets by itself, every value spelled out as JSON: camera taste (maxZoom, minZoom, groupZoom, joinMs, holdMs, moveMs, lookWidth, lookHeight), the shot list (recording ms, crops in viewport px), cuts (keepMs, edgeMs, fastMs, speed), captions (reading time, a place per caption: auto|bottom|top|band, the marks' words and times), title, titleMs and output (aspect, size, fps, zoom, gifWidth, gifMaxBytes). Change any part and pass it to `render`. The take's timeline.json holds every event with its box.",
    schema: object({ take: str("take folder") }, ["take"]),
    args: (input, h) => ["edit", h.path(input["take"])]
  },
  render: {
    description: "Cuts a filmed take again without filming: the automatic edit with any part replaced by `edit` (same shape as the `edit` tool's answer; leave out what you keep). Writes the take's edit.json and the outputs again; answers with the report.",
    schema: object({
      take: str("take folder"),
      edit: { type: "object", description: "parts of the edit to replace" }
    }, ["take"]),
    args: (input, h) => {
      const take = h.path(input["take"]);
      const edit = input["edit"] ? ["--edit", h.writeEdit(take, input["edit"])] : [];
      return ["render", take, ...edit];
    }
  },
  frames: {
    description: "Stills of a film at chosen seconds, full size unless a width is given: read them to judge a moment as the viewer sees it (text legible, nothing covered, the camera on the action).",
    schema: object({
      film: str("path to demo.mp4"),
      at: { type: "array", items: { type: "number" }, description: "film seconds" },
      out: str("folder for the stills; stills/ beside the film by default"),
      width: int("scale to this width")
    }, ["film", "at"]),
    args: (input, h) => [
      "frames",
      h.path(input["film"]),
      "--at",
      input["at"].join(","),
      ...input["out"] ? ["--out", h.path(input["out"])] : [],
      ...options(input, ["width"])
    ]
  },
  plan: {
    description: "A convenience over the same primitives: writes a scenario for a goal with headless claude, then checks it. Writing the scenario yourself after `inspect` gives you more control.",
    schema: object({
      url: str("address to film"),
      goal: str("what the demo should show"),
      out: str("demo.json path")
    }, ["url", "goal"]),
    args: (input, h) => [
      "plan",
      word(input["url"]),
      "--goal",
      word(input["goal"]),
      ...input["out"] ? ["--out", h.path(input["out"])] : []
    ]
  }
};

// src/mcp.ts
var LAUNCH = join(dirname(fileURLToPath(import.meta.url)), "launch.js");
var VERSION = "0.1.0";
var project = process.env["CLAUDE_PROJECT_DIR"] || process.cwd();
var send = (message) => {
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}
`);
};
var pathOf = (value) => {
  const text = word(value);
  return isAbsolute(text) ? text : resolve(project, text);
};
var tail = (text, lines = 40) => text.trimEnd().split(`
`).slice(-lines).join(`
`);
var running = new Set;
var stopAll = () => {
  for (const child of running) {
    if (child.pid === undefined)
      continue;
    try {
      if (process.platform === "win32")
        child.kill();
      else
        process.kill(-child.pid, "SIGTERM");
    } catch {}
  }
  process.exit(0);
};
var runCli = (args) => new Promise((done) => {
  const child = spawn(process.execPath, [LAUNCH, ...args], {
    cwd: project,
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32"
  });
  running.add(child);
  let out = "";
  let err = "";
  child.stdout.on("data", (chunk) => out += chunk.toString("utf8"));
  child.stderr.on("data", (chunk) => err += chunk.toString("utf8"));
  child.on("error", (error) => done({ code: 1, out, err: `${err}${error.message}` }));
  child.on("close", (code) => {
    running.delete(child);
    done({ code: code ?? 1, out, err });
  });
});
var writeEdit = (take, edit) => {
  const path = join(take, "edit.json");
  mkdirSync(take, { recursive: true });
  writeFileSync(path, `${JSON.stringify(edit, null, 2)}
`);
  return path;
};
var call = async (tool, input) => {
  const args = tool.args(input, { path: pathOf, writeEdit });
  const { code, out, err } = await runCli(args);
  const said = err.trim() ? `

stderr (end):
${tail(err)}` : "";
  const text = `${out.trim() || `exit ${code}`}${said}`;
  return { content: [{ type: "text", text }], isError: code !== 0 };
};
var HANDLERS = {
  initialize: (params) => Promise.resolve({
    protocolVersion: params["protocolVersion"] ?? "2025-06-18",
    capabilities: { tools: {} },
    serverInfo: { name: "demo-anything", version: VERSION }
  }),
  ping: () => Promise.resolve({}),
  "tools/list": () => Promise.resolve({
    tools: Object.entries(TOOLS).map(([name, tool]) => ({
      name,
      description: tool.description,
      inputSchema: tool.schema
    }))
  }),
  "tools/call": (params) => {
    const name = word(params["name"]);
    const tool = TOOLS[name];
    if (!tool)
      return Promise.reject(new Error(`no tool named ${name}`));
    return call(tool, params["arguments"] ?? {});
  }
};
var answer = async (message) => {
  const handler = message.method ? HANDLERS[message.method] : undefined;
  if (message.id === undefined)
    return;
  if (!handler) {
    send({ id: message.id, error: { code: -32601, message: `unknown method ${message.method}` } });
    return;
  }
  try {
    send({ id: message.id, result: await handler(message.params ?? {}) });
  } catch (error) {
    send({ id: message.id, error: { code: -32602, message: error.message } });
  }
};
process.on("SIGINT", stopAll);
process.on("SIGTERM", stopAll);
var lines = createInterface({ input: process.stdin });
lines.on("close", stopAll);
lines.on("line", (line) => {
  if (!line.trim())
    return;
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    send({ id: null, error: { code: -32700, message: "not JSON" } });
    return;
  }
  answer(message);
});

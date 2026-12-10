// src/launch.ts
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, dirname, join as join2 } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// src/runtime.ts
import { homedir } from "node:os";
import { join } from "node:path";
var PLAYWRIGHT = "1.65.2";
var runtimeOf = (env) => {
  const data = env["CLAUDE_PLUGIN_DATA"] || join(homedir(), ".cache", "demo-anything");
  return {
    data,
    modules: join(data, "node_modules"),
    browsers: env["PLAYWRIGHT_BROWSERS_PATH"] || join(data, "browsers")
  };
};

// src/launch.ts
var here = dirname(fileURLToPath(import.meta.url));
var CLI = join2(here, "..", "apps", "cli", "dist", "demo.js");
var WINDOWS = process.platform === "win32";
var say = (text) => {
  process.stderr.write(`demo-anything: ${text}
`);
};
var onPath = (name) => (process.env["PATH"] ?? "").split(delimiter).filter(Boolean).flatMap((dir) => (WINDOWS ? [`${name}.cmd`, `${name}.exe`] : [name]).map((n) => join2(dir, n))).find((path) => existsSync(path));
var installedVersion = (runtime) => {
  const manifest = join2(runtime.modules, "playwright", "package.json");
  if (!existsSync(manifest))
    return;
  return JSON.parse(readFileSync(manifest, "utf8")).version;
};
var run = (command, args, env) => spawnSync(command, args, { stdio: ["ignore", 2, 2], env, shell: WINDOWS }).status ?? 1;
var ensurePlaywright = (runtime, env) => {
  if (installedVersion(runtime) === PLAYWRIGHT)
    return;
  const started = performance.now();
  say(`first start: fetching Playwright ${PLAYWRIGHT} and Chromium into ${runtime.data} (once)`);
  mkdirSync(runtime.data, { recursive: true });
  const manifest = { name: "demo-anything-runtime", private: true };
  writeFileSync(join2(runtime.data, "package.json"), `${JSON.stringify(manifest)}
`);
  const npm = ["install", "--prefix", runtime.data, "--save-exact", "--no-audit", "--no-fund"];
  if (run("npm", [...npm, "--loglevel=error", `playwright@${PLAYWRIGHT}`], env) !== 0)
    throw new Error(`npm could not install playwright@${PLAYWRIGHT} into ${runtime.data}`);
  const cli = join2(runtime.modules, "playwright", "cli.js");
  if (run(process.execPath, [cli, "install", "--only-shell", "chromium"], env) !== 0)
    throw new Error("Playwright could not fetch Chromium");
  say(`ready in ${((performance.now() - started) / 1000).toFixed(1)} s`);
};
var main = async (args) => {
  const own = onPath("demo-anything");
  if (own && process.env["DEMO_ANYTHING_BUNDLED"] !== "1")
    return exec(own, args, process.env);
  const runtime = runtimeOf(process.env);
  const env = {
    ...process.env,
    NODE_PATH: [runtime.modules, process.env["NODE_PATH"]].filter(Boolean).join(delimiter),
    PLAYWRIGHT_BROWSERS_PATH: runtime.browsers
  };
  ensurePlaywright(runtime, env);
  const hook = pathToFileURL(join2(here, "register.js")).href;
  return exec(process.execPath, ["--import", hook, CLI, ...args], env);
};
var exec = (command, args, env) => new Promise((done, fail) => {
  const child = spawn(command, args, { stdio: "inherit", env, shell: WINDOWS });
  child.on("error", fail);
  child.on("close", (code) => done(code ?? 1));
});
try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  say(error.message);
  process.exitCode = 1;
}

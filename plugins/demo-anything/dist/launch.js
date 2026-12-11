// src/launch.ts
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join as join2 } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// src/runtime.ts
import { homedir } from "node:os";
import { join } from "node:path";
var PLAYWRIGHT = "1.65.2";
var PACKAGES = {
  playwright: "260eead18a57d0cfb65a2373b0cfd36a0f1ae2bdf40edbfd18c7d3db215cfe98",
  "playwright-core": "7430e43aaff66666975cef27e2268c670d79ad35da50215e654d9cb7be53643e"
};
var folder = (value) => value && !value.includes("${") ? value : undefined;
var runtimeOf = (env) => {
  const data = folder(env["PLUGIN_DATA"]) ?? folder(env["CLAUDE_PLUGIN_DATA"]) ?? join(homedir(), ".cache", "demo-anything");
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
var installedVersion = (runtime) => {
  const manifest = join2(runtime.modules, "playwright", "package.json");
  if (!existsSync(manifest))
    return;
  return JSON.parse(readFileSync(manifest, "utf8")).version;
};
var run = (command, args, env) => spawnSync(command, args, { stdio: ["ignore", 2, 2], env, shell: WINDOWS }).status ?? 1;
var fetchPackage = async (modules, name, sum) => {
  const url = `https://registry.npmjs.org/${name}/-/${name}-${PLAYWRIGHT}.tgz`;
  const response = await fetch(url);
  if (!response.ok)
    throw new Error(`could not download ${name} ${PLAYWRIGHT}: ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== sum)
    throw new Error(`${name} ${PLAYWRIGHT} does not match its pinned checksum; refusing it`);
  const target = join2(modules, name);
  mkdirSync(target, { recursive: true });
  const tgz = join2(modules, `${name}.tgz`);
  writeFileSync(tgz, bytes);
  const unpacked = run("tar", ["-xzf", tgz, "-C", target, "--strip-components", "1"], process.env);
  rmSync(tgz, { force: true });
  if (unpacked !== 0)
    throw new Error(`could not unpack ${name}`);
};
var ensurePlaywright = async (runtime, env) => {
  if (installedVersion(runtime) === PLAYWRIGHT)
    return;
  const started = performance.now();
  say(`first start: fetching Playwright ${PLAYWRIGHT} and Chromium into ${runtime.data} (once)`);
  const partial = `${runtime.modules}.${process.pid}`;
  rmSync(partial, { recursive: true, force: true });
  for (const [name, sum] of Object.entries(PACKAGES))
    await fetchPackage(partial, name, sum);
  rmSync(runtime.modules, { recursive: true, force: true });
  renameSync(partial, runtime.modules);
  writeFileSync(join2(runtime.data, "runtime.mjs"), `// Playwright resolves from beside this file.
`);
  const cli = join2(runtime.modules, "playwright", "cli.js");
  if (run(process.execPath, [cli, "install", "--only-shell", "chromium"], env) !== 0)
    throw new Error("Playwright could not fetch Chromium");
  say(`ready in ${((performance.now() - started) / 1000).toFixed(1)} s`);
};
var main = async (args) => {
  const runtime = runtimeOf(process.env);
  const env = { ...process.env, PLAYWRIGHT_BROWSERS_PATH: runtime.browsers };
  await ensurePlaywright(runtime, env);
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

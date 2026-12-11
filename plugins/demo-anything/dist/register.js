// src/register.ts
import { register } from "node:module";
import { join as join2 } from "node:path";
import { pathToFileURL } from "node:url";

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

// src/register.ts
var { data } = runtimeOf(process.env);
register("./resolve.js", import.meta.url, {
  data: { parent: pathToFileURL(join2(data, "runtime.mjs")).href }
});

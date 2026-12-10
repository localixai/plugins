// src/register.ts
import { register } from "node:module";
import { join as join2 } from "node:path";
import { pathToFileURL } from "node:url";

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

// src/register.ts
var { data } = runtimeOf(process.env);
register("./resolve.js", import.meta.url, {
  data: { parent: pathToFileURL(join2(data, "runtime.mjs")).href }
});

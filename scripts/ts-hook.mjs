// Lets node run the world's TypeScript modules directly: "@/" is the project root, imports have no extension, and a JSON
// file is imported as it is in the app (node would otherwise ask for `with { type: "json" }`).
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = pathToFileURL(fileURLToPath(new URL("..", import.meta.url))).href;
registerHooks({
  resolve(specifier, context, next) {
    const wanted = specifier.startsWith("@/") ? root + specifier.slice(2) : specifier;
    if (/^(\.|file:|\/)/.test(wanted)) {
      const url = new URL(wanted, context.parentURL);
      if (url.pathname.endsWith(".json")) return { ...next(wanted, context), importAttributes: { type: "json" } };
      if (!/\.[a-z]+$/.test(url.pathname)) for (const end of [".ts", ".tsx", "/index.ts"]) if (existsSync(fileURLToPath(url) + end)) return next(url.href + end, context);
    }
    return next(wanted, context);
  },
});

// Lets node run the world's TypeScript modules directly: "@/" is the project root, and imports have no extension.
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = pathToFileURL(fileURLToPath(new URL("..", import.meta.url))).href;
registerHooks({
  resolve(specifier, context, next) {
    const wanted = specifier.startsWith("@/") ? root + specifier.slice(2) : specifier;
    if (/^(\.|file:|\/)/.test(wanted)) {
      const url = new URL(wanted, context.parentURL);
      if (!/\.[a-z]+$/.test(url.pathname)) for (const end of [".ts", ".tsx", "/index.ts"]) if (existsSync(fileURLToPath(url) + end)) return next(url.href + end, context);
    }
    return next(wanted, context);
  },
});

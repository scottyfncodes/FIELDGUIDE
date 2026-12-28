/// <reference types="vitest" />
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "vite";
import type { Plugin } from "vite";
import react from "@vitejs/plugin-react";

/* Stamps the service worker with this build: a version that changes whenever
   any output file changes (so phones pick up the new app), and the list of
   files to precache (so the whole app, Safety guide included, opens offline
   after one visit). */
function swPrecache(): Plugin {
  let outDir = "dist";
  const files: string[] = [];
  return {
    name: "sw-precache",
    apply: "build",
    configResolved(c) { outDir = c.build.outDir; },
    generateBundle(_, bundle) {
      files.length = 0;
      for (const f of Object.values(bundle)) files.push("/" + f.fileName);
    },
    writeBundle() {
      const swPath = join(outDir, "sw.js");
      /* accented letters outside Western European (the -ext fonts) are saved when a name first needs them */
      const list = files.filter((f) => !f.endsWith(".map") && !/-ext-[^/]+\.woff2$/.test(f) && f !== "/index.html").sort();
      const hash = createHash("sha256");
      for (const f of [...list, "/index.html"]) hash.update(f).update(readFileSync(join(outDir, f)));
      const sw = readFileSync(swPath, "utf8")
        .replace('const BUILD = "dev";', `const BUILD = ${JSON.stringify(hash.digest("hex").slice(0, 12))};`)
        .replace("const PRECACHE = [];", `const PRECACHE = ${JSON.stringify(list)};`);
      if (sw.includes('const BUILD = "dev"') || sw.includes("const PRECACHE = [];")) throw new Error("sw.js placeholders not found");
      writeFileSync(swPath, sw);
    },
  };
}

/* Moves the app's own stylesheet and script to the end of the page. A
   stylesheet in the head keeps the browser from drawing anything until it
   arrives; at the end, the loading page in index.html shows right away. */
function paintFirst(): Plugin {
  return {
    name: "paint-first",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        const tags: string[] = [];
        const head = html.replace(/[ \t]*<(?:link rel="stylesheet"[^>]*href="\/assets\/[^>]*>|script type="module"[^>]*src="\/assets\/[^>]*><\/script>)\n?/g, (t) => { tags.push(t.trim()); return ""; });
        if (tags.length !== 2) throw new Error(`paint-first: expected one stylesheet and one script, found ${tags.length}`);
        tags.sort((a) => (a.startsWith("<link") ? -1 : 1));
        return head.replace("</body>", `  ${tags.join("\n    ")}\n  </body>`);
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), paintFirst(), swPrecache()],
  test: {
    environment: "jsdom",
    globals: true,
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    setupFiles: ["tests/unit/setup.ts"],
    /* the full-UI flow tests click through many screens; 5 s is too tight on small CI boxes */
    testTimeout: 20_000,
  },
});

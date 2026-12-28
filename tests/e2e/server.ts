import { createServer } from "node:http";
import type { Server } from "node:http";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";

/* A tiny web server for the loading tests: serves a build, can drop any request
   mid-air, and can switch to a second "deploy" of the same app under new names. */
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };

export class Site {
  dir = "dist";
  /** requests to drop, as a lost signal would */
  drop: (path: string) => boolean = () => false;
  /** requests that never finish, as a stalled signal would */
  stall: (path: string) => boolean = () => false;
  private server!: Server;
  url = "";

  async start() {
    this.server = createServer((req, res) => {
      const path = new URL(req.url!, "http://x").pathname;
      if (this.stall(path)) return;
      if (this.drop(path)) { req.socket.destroy(); return; }
      const file = join(this.dir, path === "/" ? "index.html" : path);
      if (!existsSync(file)) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "max-age=0, must-revalidate" });
      res.end(readFileSync(file));
    });
    await new Promise<void>((done) => this.server.listen(0, "127.0.0.1", done));
    this.url = `http://localhost:${(this.server.address() as AddressInfo).port}/`;
    return this;
  }

  stop() { this.server.closeAllConnections(); this.server.close(); }
}

/** The same app as a later deploy: the entry script and stylesheet under new names, a new worker version. */
export function nextDeploy(): string {
  const dir = mkdtempSync(join(tmpdir(), "fg-deploy-"));
  cpSync("dist", dir, { recursive: true });
  const names = readdirSync(join(dir, "assets")).filter((f) => /^index-.*\.(js|css)$/.test(f)).map((f) => [f, "index-NEXT" + extname(f)]);
  for (const [from, to] of names) renameSync(join(dir, "assets", from), join(dir, "assets", to));
  for (const f of ["index.html", "sw.js", ...readdirSync(join(dir, "assets")).filter((x) => x.endsWith(".js")).map((x) => join("assets", x))]) {
    let s = readFileSync(join(dir, f), "utf8");
    for (const [from, to] of names) s = s.split(from).join(to);
    if (f === "sw.js") s = s.replace(/const BUILD = "[^"]*"/, 'const BUILD = "next"');
    writeFileSync(join(dir, f), s);
  }
  return dir;
}

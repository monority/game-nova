// Read-only file browser for the repository (local dev only).
// Usage: node tools/dev/serve-files.mjs [port]
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { readdir, stat, realpath } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const PORT = Number(process.argv[2] ?? process.env.PORT ?? 8000);
const HOST = "0.0.0.0";
const HIDDEN = new Set([".git", "node_modules", ".freebuff", "test-results", "playwright-report"]);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".ts": "text/plain; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".yml": "text/plain; charset=utf-8",
  ".yaml": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
};

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function page(title, body) {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>
  :root { color-scheme: dark }
  body { margin:0; padding:2rem 1.25rem; background:#14161a; color:#e7e9ee;
         font:14px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace }
  main { max-width:1100px; margin:0 auto }
  a { color:#8ab4ff; text-decoration:none } a:hover { text-decoration:underline }
  h1 { font-size:1rem; font-weight:600; margin:0 0 .25rem }
  .crumb { margin:0 0 1.25rem; font-size:.85rem; color:#9aa3b2 }
  ul { list-style:none; margin:0; padding:0 }
  li { border-bottom:1px solid #23262d }
  li a { display:flex; justify-content:space-between; gap:1rem; padding:.4rem .25rem }
  .meta { color:#7d8697; font-size:.8rem }
  pre { background:#0d0f12; border:1px solid #23262d; border-radius:6px;
        padding:1rem; overflow:auto; font-size:.82rem; line-height:1.5 }
  .note { margin-top:1.5rem; color:#7d8697; font-size:.78rem }
</style></head><body><main>${body}</main></body></html>`;
}

function crumbs(rel) {
  const parts = rel ? rel.split(path.sep) : [];
  const links = [`<a href="/">nova</a>`];
  let acc = "";
  for (const p of parts) {
    acc = acc ? `${acc}/${p}` : p;
    links.push(`<a href="/${acc.split("/").map(encodeURIComponent).join("/")}">${esc(p)}</a>`);
  }
  return links.join(" / ");
}

async function resolveSafe(urlPath) {
  const decoded = decodeURIComponent(urlPath);
  const segments = path.posix.normalize(decoded).split("/");
  if (segments.some((s) => HIDDEN.has(s) || s.startsWith(".env"))) return null;
  const target = path.resolve(ROOT, "." + path.posix.normalize(decoded));
  if (target !== ROOT && !target.startsWith(ROOT + path.sep)) return null;
  try {
    const real = await realpath(target);
    if (real !== ROOT && !real.startsWith(ROOT + path.sep)) return null;
    return real;
  } catch {
    return null;
  }
}

const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, "http://x").pathname;
  const target = await resolveSafe(pathname);
  if (!target) {
    res.writeHead(404, { "content-type": "text/html; charset=utf-8" });
    res.end(page("404", `<h1>404</h1><p class="crumb">${crumbs("")}</p>`));
    return;
  }

  let info;
  try {
    info = await stat(target);
  } catch {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("404");
    return;
  }

  if (info.isDirectory()) {
    const entries = (await readdir(target, { withFileTypes: true }))
      .filter((e) => !HIDDEN.has(e.name) && !e.name.startsWith(".env"))
      .sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1));

    const rel = path.relative(ROOT, target);
    const base = pathname.endsWith("/") ? pathname : pathname + "/";
    const items = await Promise.all(
      entries.map(async (e) => {
        const name = e.name + (e.isDirectory() ? "/" : "");
        let meta = e.isDirectory() ? "dossier" : "";
        if (e.isFile()) {
          const s = await stat(path.join(target, e.name));
          meta = `${(s.size / 1024).toFixed(s.size < 10240 ? 1 : 0)} ko`;
        }
        return `<li><a href="${base}${encodeURIComponent(e.name)}${e.isDirectory() ? "/" : ""}">
          <span>${e.isDirectory() ? "📁" : "📄"} ${esc(name)}</span><span class="meta">${meta}</span></a></li>`;
      }),
    );

    const parent = rel ? `<li><a href="${path.posix.resolve(pathname, "..")}/"><span>⬆ ..</span></a></li>` : "";
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(page(rel || "nova", `<h1>${esc(rel || "nova")}</h1>
      <p class="crumb">${crumbs(rel)}</p>
      <ul>${parent}${items.join("")}</ul>
      <p class="note">Lecture seule · ${entries.length} entrée(s)</p>`));
    return;
  }

  const type = TYPES[path.extname(target)] ?? "application/octet-stream";
  res.writeHead(200, { "content-type": type, "content-length": info.size });
  createReadStream(target).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`file browser: http://localhost:${PORT}/ (racine ${ROOT})`);
});

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { localeFromUrl, markets } from "./localization.js";

const assets = new Map([
  ["/index.html", "text/html"],
  ["/style.css", "text/css"],
  ["/dist/app.js", "text/javascript"],
]);
export const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const { pathname } = url;
  const file = pathname === "/" ? "/index.html" : pathname;
  if (!assets.has(file)) return res.writeHead(404).end();
  try {
    let body = await readFile(new URL("." + file, import.meta.url));
    if (file === "/index.html") {
      const locale = localeFromUrl(url);
      body = body.toString("utf8")
        .replace("{{locale}}", locale)
        .replace("{{title}}", markets[locale].catalog.title);
    }
    res
      .writeHead(200, { "Content-Type": assets.get(file) + "; charset=utf-8" })
      .end(body);
  } catch {
    res.writeHead(500).end();
  }
});

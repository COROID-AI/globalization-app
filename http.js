import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createI18n } from "./i18n.js";
const assets = new Map([
  ["/index.html", "text/html"],
  ["/style.css", "text/css"],
  ["/dist/app.js", "text/javascript"],
]);
const escapeHtml = (text) =>
  text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);
// The page declares its language and title for ?locale= before any script runs.
function localizePage(html, requestedLocale) {
  const { locale, t } = createI18n(requestedLocale);
  return {
    locale,
    html: html
      .replace(/<html lang="[^"]*">/, `<html lang="${locale}">`)
      .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(t("document.title"))}</title>`),
  };
}
export const server = createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url, "http://localhost");
  const file = pathname === "/" ? "/index.html" : pathname;
  if (!assets.has(file)) return res.writeHead(404).end();
  try {
    const body = await readFile(new URL("." + file, import.meta.url));
    const headers = { "Content-Type": assets.get(file) + "; charset=utf-8" };
    if (file !== "/index.html") return res.writeHead(200, headers).end(body);
    const page = localizePage(body.toString("utf8"), searchParams.get("locale"));
    res.writeHead(200, { ...headers, "Content-Language": page.locale }).end(page.html);
  } catch {
    res.writeHead(500).end();
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { server } from "./http.js";
import { CATALOGS } from "./i18n.js";

test("the page declares the requested language and title over HTTP", async (t) => {
  server.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const get = (path) => fetch("http://127.0.0.1:" + server.address().port + path);

  const english = ["en-US", "Northwake | Book a crossing"];
  const swedish = ["sv-SE", "Northwake | Boka en överfart"];
  const japanese = ["ja-JP", "Northwake | 乗船予約"];
  const cases = [
    ["/", english],
    ["/?locale=en-US", english],
    ["/?locale=sv-SE", swedish],
    ["/?locale=ja-JP", japanese],
    ["/index.html?locale=sv-SE", swedish],
    ["/?locale=ja-jp", japanese],
    ["/?locale=", english],
    ["/?locale=fr-FR", english],
    ["/?locale=sv-FI", english],
    ["/?locale=%22%3E%3Cscript%3Ealert(1)%3C%2Fscript%3E", english],
  ];
  for (const [path, [lang, title]] of cases) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8", path);
    assert.equal(response.headers.get("content-language"), lang, path);
    const html = await response.text();
    assert.match(html, new RegExp(`<html lang="${lang}">`), path);
    assert.ok(html.includes(`<title>${title}</title>`), path);
    assert.ok(html.includes('<main id="root"></main>'), path);
    assert.ok(!html.includes("<script>alert"), path);
  }

  // Statuses are unchanged, and catalogs are bundled rather than served.
  assert.equal((await get("/missing?locale=sv-SE")).status, 404);
  assert.equal((await get("/locales/sv-SE.json")).status, 404);
  const css = await get("/style.css?locale=ja-JP");
  assert.equal(css.status, 200);
  assert.equal(css.headers.get("content-language"), null);
});

/** The text of dist/app.js, where esbuild writes non-ASCII characters as escapes. */
async function readBundle() {
  const bundle = await readFile(new URL("./dist/app.js", import.meta.url), "utf8");
  return bundle.replace(/\\(?:u\{([\da-f]+)\}|u([\da-f]{4})|x([\da-f]{2}))/gi, (_, a, b, c) =>
    String.fromCodePoint(parseInt(a ?? b ?? c, 16)),
  );
}

test("every translation ships inside dist/app.js", async () => {
  const text = await readBundle();
  for (const [locale, catalog] of Object.entries(CATALOGS)) {
    for (const [id, message] of Object.entries(catalog)) {
      assert.ok(text.includes(message), `${locale} ${id} is in the bundle`);
    }
  }
});

test("the retired no-reservation bicycle copy no longer ships", async () => {
  assert.doesNotMatch(await readBundle(), /no reservation|ingen bokning|予約は不要/i);
});

test("the client never loads translations at runtime", async () => {
  for (const file of ["src.jsx", "app.jsx", "i18n.js", "booking.js"]) {
    const source = await readFile(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(source, /\bfetch\s*\(|XMLHttpRequest|\bimport\s*\(/, file);
  }
});

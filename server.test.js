import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { server } from "./http.js";

test("locale-specific HTML and existing routes over HTTP", async (t) => {
  server.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const get = (path) =>
    fetch("http://127.0.0.1:" + server.address().port + path);
  assert.equal((await get("/missing")).status, 404);
  for (const [path, lang, title] of [
    ["/", "en-US", "Northwake | Book a crossing"],
    ["/?locale=en-US", "en-US", "Northwake | Book a crossing"],
    ["/?locale=sv-SE", "sv-SE", "Northwake | Boka en överfart"],
    ["/index.html?locale=ja-JP", "ja-JP", "Northwake | フェリーを予約"],
    ["/?locale=fr-FR", "en-US", "Northwake | Book a crossing"],
    ["/?locale=", "en-US", "Northwake | Book a crossing"],
    ["/?locale=constructor", "en-US", "Northwake | Book a crossing"],
  ]) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");
    const html = await response.text();
    assert.ok(html.includes(`<html lang="${lang}">`), path);
    assert.ok(html.includes(`<title>${title}</title>`), path);
    assert.ok(html.includes('<main id="root">'), path);
  }
  assert.equal((await get("/locales/sv-SE.json")).status, 404);
  for (const asset of ["/style.css", "/dist/app.js"]) {
    const resource = await get(asset);
    assert.equal(resource.status, 200);
    assert.ok((await resource.text()).length > 100);
  }
});

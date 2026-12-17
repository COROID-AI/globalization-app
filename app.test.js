import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CATALOGS, SUPPORTED_LOCALES, createI18n } from "./i18n.js";
import { DECK, ROUTE, TAKEN } from "./booking.js";

// Node cannot load JSX, so bundle the UI for Node with the installed esbuild
// and render it with react-dom/server.
const outfile = fileURLToPath(new URL("./dist/node/app.mjs", import.meta.url));
await build({
  entryPoints: [fileURLToPath(new URL("./app.jsx", import.meta.url))],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  jsx: "automatic",
  packages: "external",
  logLevel: "silent",
});
const { App, BookingView } = await import(pathToFileURL(outfile).href);

const render = (locale, state = {}) =>
  renderToStaticMarkup(createElement(BookingView, { locale, seats: [], status: null, ...state }));

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (html) =>
  html.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (_, dec, hex, name) =>
    dec ? String.fromCodePoint(dec) : hex ? String.fromCodePoint(parseInt(hex, 16)) : ENTITIES[name],
  );
// ICU may use no-break or narrow no-break spaces; compare with plain spaces.
const plain = (text) => text.replace(/[\u00A0\u202F\u2009]/g, " ");

/** Text content of the element with this id. */
function text(html, id) {
  const match = new RegExp(`<(\\w+)\\b[^>]*\\sid="${id}"[^>]*>([\\s\\S]*?)</\\1>`).exec(html);
  assert.ok(match, `#${id} is rendered`);
  return plain(decode(match[2].replace(/<[^>]*>/g, "")));
}

/** An attribute of the element with this id, or undefined. */
function attribute(html, id, name) {
  const tag = new RegExp(`<\\w+\\b[^>]*\\sid="${id}"[^>]*>`).exec(html)?.[0];
  assert.ok(tag, `#${id} is rendered`);
  const value = new RegExp(`\\s${name}="([^"]*)"`, "i").exec(tag)?.[1];
  return value === undefined ? undefined : decode(value);
}

/** Every text node and every text attribute a reader or assistive technology gets. */
function strings(html) {
  const found = [...html.matchAll(/>([^<]+)</g)].map(([, value]) => decode(value).trim());
  for (const [, value] of html.matchAll(/\s(?:aria-label|placeholder|title|alt)="([^"]*)"/g)) {
    found.push(decode(value));
  }
  return found.filter(Boolean);
}

const STATES = {
  zero: { seats: [] },
  one: { seats: ["C2"] },
  several: { seats: ["A1", "B2", "C4"] },
};

const EXPECTED = {
  "en-US": {
    count: ["0 seats", "1 seat", "3 seats"],
    selection: ["No seats selected", "C2", "A1, B2, C4"],
    total: ["$0.00", "$124.50", "$373.50"],
    when: "Mar 28, 2027, 11:30 AM",
    route: "Harbor Point to Gull Island",
    seat: "Seat A1",
  },
  "sv-SE": {
    count: ["0 platser", "1 plats", "3 platser"],
    selection: ["Inga platser valda", "C2", "A1, B2, C4"],
    total: ["0,00 kr", "1 290,00 kr", "3 870,00 kr"],
    when: "28 mars 2027 17:30",
    route: "Från Harbor Point till Gull Island",
    seat: "Plats A1",
  },
  "ja-JP": {
    count: ["0席", "1席", "3席"],
    selection: ["座席が選択されていません", "C2", "A1、B2、C4"],
    total: ["￥0", "￥18,900", "￥56,700"],
    when: "2027/03/29 0:30",
    route: "Harbor Point発 Gull Island行き",
    seat: "座席 A1",
  },
};

test("#count, #selection and #total update for zero, one and several seats", () => {
  for (const locale of SUPPORTED_LOCALES) {
    Object.values(STATES).forEach((state, index) => {
      const html = render(locale, state);
      const expected = EXPECTED[locale];
      const label = `${locale} ${state.seats.length} seats`;
      assert.equal(text(html, "count"), expected.count[index], label);
      assert.equal(text(html, "selection"), expected.selection[index], label);
      assert.equal(text(html, "total").replace("¥", "￥"), expected.total[index], label);
    });
  }
});

test("route, departure and seats are localized around intact IDs", () => {
  for (const locale of SUPPORTED_LOCALES) {
    const html = render(locale);
    assert.equal(text(html, "route"), EXPECTED[locale].route, locale);
    assert.equal(text(html, "when"), EXPECTED[locale].when, locale);
    assert.equal(attribute(html, "when", "datetime"), "2027-03-28T15:30:00Z", locale);
    assert.equal(attribute(html, "A1", "aria-label"), EXPECTED[locale].seat, locale);
    assert.ok(strings(html).includes("Northwake"), locale);
    assert.ok(strings(html).includes(ROUTE.id), locale);
    for (const seat of DECK.flat()) assert.equal(text(html, seat), seat, `${locale} ${seat}`);
  }
});

test("every locale keeps every DOM id, form field and state attribute", () => {
  const ids = ["route", "when", "bikes", "lock", "count", "selection", "passenger", "postal", "total", "hold", "status"];
  for (const locale of SUPPORTED_LOCALES) {
    const html = render(locale, STATES.several);
    for (const id of [...ids, ...DECK.flat()]) {
      assert.match(html, new RegExp(`\\sid="${id}"`), `${locale} #${id}`);
    }
    assert.equal(attribute(html, "passenger", "name"), "passenger", locale);
    assert.equal(attribute(html, "postal", "name"), "postal", locale);
    assert.equal(attribute(html, "status", "role"), "status", locale);
    for (const seat of DECK.flat()) {
      assert.equal(attribute(html, seat, "disabled") !== undefined, TAKEN.has(seat), `${locale} ${seat}`);
      assert.equal(
        attribute(html, seat, "aria-pressed"),
        String(STATES.several.seats.includes(seat)),
        `${locale} ${seat}`,
      );
    }
  }
});

test("labels, hints, headings and assistive text come from the catalogs", () => {
  for (const locale of SUPPORTED_LOCALES) {
    const html = render(locale);
    const t = (id) => CATALOGS[locale][id];
    const all = strings(html);
    for (const id of [
      "heading",
      "deck.front",
      "legend.available",
      "legend.selected",
      "legend.taken",
      "summary.heading",
      "passenger.label",
      "postal.label",
      "total.label",
      "hold.button",
      "disclaimer",
      "language.label",
      "bikes.lock",
    ]) {
      assert.ok(all.includes(t(id)), `${locale} ${id}`);
    }
    assert.equal(attribute(html, "passenger", "placeholder"), t("passenger.placeholder"), locale);
    assert.equal(attribute(html, "postal", "placeholder"), t("postal.placeholder"), locale);
    assert.match(html, new RegExp(`<section aria-label="${t("deck.label")}">`), locale);
    assert.match(html, /<span aria-hidden="true">≋<\/span>/, locale);
  }
});

test("every status message renders in the active language", () => {
  const statuses = [
    {
      status: { id: "error.seatLimit", values: { max: 6 } },
      "en-US": "You can reserve up to 6 seats.",
      "sv-SE": "Du kan reservera högst 6 platser.",
      "ja-JP": "座席は最大6席まで予約できます。",
    },
    {
      status: { id: "error.noSeats" },
      "en-US": "Select at least one seat.",
      "sv-SE": "Välj minst en plats.",
      "ja-JP": "座席を1席以上選択してください。",
    },
    {
      status: { id: "error.name" },
      "en-US": "Enter a valid passenger name.",
      "sv-SE": "Ange ett giltigt passagerarnamn.",
      "ja-JP": "乗船者氏名を正しく入力してください。",
    },
    {
      status: { id: "error.postal" },
      "en-US": "Enter a valid ZIP or postal code.",
      "sv-SE": "Ange ett giltigt postnummer.",
      "ja-JP": "郵便番号を正しく入力してください。",
    },
    {
      status: { id: "status.held", values: { name: "Åsa Öberg", minutes: 10 } },
      "en-US": "Thank you, Åsa Öberg. Your seats are held for 10 minutes.",
      "sv-SE": "Tack, Åsa Öberg. Dina platser är reserverade i 10 minuter.",
      "ja-JP": "Åsa Öberg様、ありがとうございます。座席を10分間仮押さえしました。",
    },
  ];
  for (const { status, ...expected } of statuses) {
    for (const locale of SUPPORTED_LOCALES) {
      const html = render(locale, { seats: ["C2"], status });
      assert.equal(text(html, "status"), expected[locale], `${locale} ${status.id}`);
    }
  }
  assert.equal(text(render("en-US"), "status"), "", "no message until there is one");
});

test("#bikes shows the whole bicycle policy and #lock the separate lock note in every state, and #status stays intact", () => {
  const bikes = {
    "en-US": "Each sailing allows up to 1 bicycle. Advance reservation is required.",
    "sv-SE": "Högst 1 cykel får tas med på varje avgång. Förhandsbokning krävs.",
    "ja-JP": "各便に持ち込める自転車は1台までです。事前のご予約が必要です。",
  };
  const lock = {
    "en-US": "Bring your own lock.",
    "sv-SE": "Ta med eget lås.",
    "ja-JP": "自転車用の鍵はご自身でご用意ください。",
  };
  const held = { id: "status.held", values: { name: "Åsa Öberg", minutes: 10 } };
  const confirmation = {
    "en-US": "Thank you, Åsa Öberg. Your seats are held for 10 minutes.",
    "sv-SE": "Tack, Åsa Öberg. Dina platser är reserverade i 10 minuter.",
    "ja-JP": "Åsa Öberg様、ありがとうございます。座席を10分間仮押さえしました。",
  };
  const states = [
    ...Object.values(STATES),
    { seats: ["C2"], status: { id: "error.seatLimit", values: { max: 6 } } },
    { seats: ["C2"], status: held },
  ];
  for (const locale of SUPPORTED_LOCALES) {
    for (const state of states) {
      const html = render(locale, state);
      const label = `${locale} ${state.status?.id ?? `${state.seats.length} seats`}`;
      // Each is one message rendered as one text node, not a sentence pieced
      // together, and the policy keeps its place right after the departure.
      assert.match(
        html,
        /<\/time><p id="bikes">[^<]+<\/p><p id="lock">[^<]+<\/p><div class="layout">/,
        label,
      );
      assert.equal(text(html, "bikes"), bikes[locale], label);
      assert.equal(text(html, "lock"), lock[locale], label);
    }
    // The hold confirmation is unchanged and absorbs neither the policy nor the note.
    assert.equal(text(render(locale, { seats: ["C2"], status: held }), "status"), confirmation[locale], locale);
  }
});

test("interpolated names are isolated, escaped and kept from page translation", () => {
  const status = { id: "status.held", values: { name: "محمد <O’Brien & Co>", minutes: 10 } };
  for (const locale of SUPPORTED_LOCALES) {
    const html = render(locale, { seats: ["C2"], status });
    assert.match(html, /<bdi translate="no">محمد &lt;O’Brien &amp; Co&gt;<\/bdi>/, locale);
    assert.match(html, /<bdi translate="no">Harbor Point<\/bdi>/, locale);
    assert.ok(text(html, "status").includes("محمد <O’Brien & Co>"), locale);
  }
});

test("sv-SE and ja-JP pages show no en-US copy in any state", () => {
  // Shared by design: autonyms, the brand, route and seat IDs, port names,
  // the passenger's own name and seat lists that read the same.
  const shared = new Set([
    ...SUPPORTED_LOCALES.map((locale) => CATALOGS[locale]["language.name"]),
    "≋",
    "Northwake",
    ROUTE.id,
    ROUTE.origin,
    ROUTE.destination,
    ...DECK.flat(),
    "Åsa Öberg",
    "A1, B2, C4",
  ]);
  const states = [
    ...Object.values(STATES),
    { seats: ["C2"], status: { id: "error.seatLimit", values: { max: 6 } } },
    { seats: [], status: { id: "error.noSeats" } },
    { seats: ["C2"], status: { id: "error.name" } },
    { seats: ["C2"], status: { id: "error.postal" } },
    { seats: ["C2"], status: { id: "status.held", values: { name: "Åsa Öberg", minutes: 10 } } },
  ];
  for (const state of states) {
    const english = new Set(strings(render("en-US", state)));
    for (const locale of ["sv-SE", "ja-JP"]) {
      for (const value of strings(render(locale, state))) {
        assert.ok(!english.has(value) || shared.has(value), `${locale} shows English "${value}"`);
      }
    }
  }
});

test("the language switch names each language in itself and marks the current one", () => {
  for (const locale of SUPPORTED_LOCALES) {
    const html = render(locale);
    assert.equal(text(html, "language-label"), CATALOGS[locale]["language.label"], locale);
    const links = [...html.matchAll(/<a ([^>]*)>([^<]*)<\/a>/g)];
    assert.deepEqual(
      links.map(([, attributes]) => /hrefLang="([^"]+)"/i.exec(attributes)[1]),
      SUPPORTED_LOCALES,
    );
    for (const [, attributes, label] of links) {
      const code = /hrefLang="([^"]+)"/i.exec(attributes)[1];
      assert.match(attributes, new RegExp(`href="\\?locale=${code}"`), locale);
      assert.match(attributes, new RegExp(`\\slang="${code}"`), locale);
      assert.equal(decode(label), CATALOGS[code]["language.name"], locale);
      assert.equal(/aria-current="page"/.test(attributes), code === locale, `${locale} ${code}`);
    }
  }
});

test("App renders the requested locale and falls back to en-US", () => {
  const ja = renderToStaticMarkup(createElement(App, { initialLocale: "ja-JP" }));
  assert.equal(text(ja, "count"), "0席");
  assert.equal(text(ja, "total").replace("¥", "￥"), "￥0");
  assert.match(ja, /aria-current="page">日本語</);
  for (const initialLocale of [undefined, null, "", "fr-FR", "sv", "<script>"]) {
    const html = renderToStaticMarkup(createElement(App, { initialLocale }));
    assert.equal(text(html, "count"), "0 seats", String(initialLocale));
    assert.equal(text(html, "total"), "$0.00", String(initialLocale));
    assert.match(html, /aria-current="page">English \(US\)</, String(initialLocale));
  }
  assert.equal(
    renderToStaticMarkup(createElement(App, { initialLocale: "sv-SE" })),
    render("sv-SE"),
    "App and BookingView agree",
  );
});

test("one status descriptor follows the reader across a language switch", () => {
  const status = { id: "status.held", values: { name: "Åsa Öberg", minutes: 10 } };
  const seats = ["A1", "B2"];
  const rendered = SUPPORTED_LOCALES.map((locale) => text(render(locale, { seats, status }), "status"));
  assert.deepEqual(
    rendered,
    SUPPORTED_LOCALES.map((locale) => createI18n(locale).t(status.id, status.values)),
  );
  assert.equal(new Set(rendered).size, SUPPORTED_LOCALES.length);
});

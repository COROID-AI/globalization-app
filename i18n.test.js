import test from "node:test";
import assert from "node:assert/strict";
import {
  CATALOGS,
  MARKETS,
  SOURCE_LOCALE,
  SUPPORTED_LOCALES,
  createI18n,
  formatMessage,
  parseMessage,
  resolveLocale,
} from "./i18n.js";

const DEPARTURE = "2027-03-28T15:30:00Z";

// ICU may separate digits, units and AM/PM with no-break or narrow no-break
// spaces depending on its version; compare with plain spaces.
const plain = (text) => text.replace(/[\u00a0\u202f\u2009]/g, " ");

/** Placeholder names used anywhere in a parsed message. */
function placeholderNames(nodes, names = new Set()) {
  for (const node of nodes) {
    if (typeof node === "string" || node.type === "count") continue;
    names.add(node.name);
    if (node.type === "plural") {
      for (const branch of Object.values(node.options)) placeholderNames(branch, names);
    }
  }
  return names;
}

/** Plural placeholders anywhere in a parsed message. */
function plurals(nodes, found = []) {
  for (const node of nodes) {
    if (node.type !== "plural") continue;
    found.push(node);
    for (const branch of Object.values(node.options)) plurals(branch, found);
  }
  return found;
}

test("en-US is the source and sv-SE and ja-JP are added", () => {
  assert.equal(SOURCE_LOCALE, "en-US");
  assert.deepEqual(SUPPORTED_LOCALES, ["en-US", "sv-SE", "ja-JP"]);
});

test("?locale= selects a supported locale and anything else falls back to en-US", () => {
  const cases = {
    "en-US": "en-US",
    "sv-SE": "sv-SE",
    "ja-JP": "ja-JP",
    "sv-se": "sv-SE",
    "JA-jp": "ja-JP",
    sv_SE: "sv-SE",
    " ja-JP ": "ja-JP",
    "ja-JP-u-ca-japanese": "ja-JP",
    "sv-SE-x-ferry": "sv-SE",
    "": "en-US",
    "fr-FR": "en-US",
    de: "en-US",
    sv: "en-US",
    "sv-FI": "en-US",
    ja: "en-US",
    "en-GB": "en-US",
    "zz-ZZ": "en-US",
    "<script>": "en-US",
    "en_US_POSIX!": "en-US",
  };
  for (const [requested, expected] of Object.entries(cases)) {
    assert.equal(resolveLocale(requested), expected, JSON.stringify(requested));
  }
  for (const requested of [undefined, null, 42, ["sv-SE"], "sv-SE".repeat(20)]) {
    assert.equal(resolveLocale(requested), "en-US", String(requested));
  }
  assert.equal(createI18n("fr-FR"), createI18n("en-US"));
});

test("every catalog has exactly the source message ids", () => {
  const ids = Object.keys(CATALOGS["en-US"]).sort();
  for (const locale of SUPPORTED_LOCALES) {
    assert.deepEqual(Object.keys(CATALOGS[locale]).sort(), ids, locale);
  }
});

test("translations parse and keep the source placeholders", () => {
  for (const [id, source] of Object.entries(CATALOGS["en-US"])) {
    const expected = [...placeholderNames(parseMessage(source))].sort();
    for (const locale of SUPPORTED_LOCALES) {
      const message = CATALOGS[locale][id];
      assert.equal(typeof message, "string", `${locale} ${id}`);
      assert.ok(message.trim(), `${locale} ${id} is empty`);
      assert.deepEqual([...placeholderNames(parseMessage(message))].sort(), expected, `${locale} ${id}`);
    }
  }
});

test("counts cover every plural category of each locale", () => {
  for (const locale of SUPPORTED_LOCALES) {
    const categories = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
    for (const [id, message] of Object.entries(CATALOGS[locale])) {
      for (const plural of plurals(parseMessage(message))) {
        for (const category of categories) {
          assert.ok(Object.hasOwn(plural.options, category), `${locale} ${id} lacks "${category}"`);
        }
      }
    }
  }
});

test("sv-SE and ja-JP are fully translated", () => {
  const japanese = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
  for (const [id, source] of Object.entries(CATALOGS["en-US"])) {
    for (const locale of ["sv-SE", "ja-JP"]) {
      assert.notEqual(CATALOGS[locale][id], source, `${locale} ${id} is still English`);
    }
    assert.match(CATALOGS["ja-JP"][id], japanese, `ja-JP ${id}`);
  }
});

test("Northwake is never translated", () => {
  for (const locale of SUPPORTED_LOCALES) {
    assert.match(CATALOGS[locale]["document.title"], /^Northwake \| \S/, locale);
  }
});

test("seat counts follow each locale's plural rules", () => {
  const expected = {
    "en-US": ["0 seats", "1 seat", "2 seats", "6 seats"],
    "sv-SE": ["0 platser", "1 plats", "2 platser", "6 platser"],
    "ja-JP": ["0席", "1席", "2席", "6席"],
  };
  for (const locale of SUPPORTED_LOCALES) {
    const { t } = createI18n(locale);
    assert.deepEqual(
      [0, 1, 2, 6].map((count) => t("summary.count", { count })),
      expected[locale],
      locale,
    );
  }
});

test("fares are separate market prices at standard currency precision", () => {
  assert.deepEqual(
    Object.fromEntries(SUPPORTED_LOCALES.map((locale) => [locale, MARKETS[locale]])),
    {
      "en-US": { currency: "USD", fare: 124.5, timeZone: "America/New_York" },
      "sv-SE": { currency: "SEK", fare: 1290, timeZone: "Europe/Stockholm" },
      "ja-JP": { currency: "JPY", fare: 18900, timeZone: "Asia/Tokyo" },
    },
  );
  const expected = {
    "en-US": ["$0.00", "$124.50", "$373.50", "$747.00"],
    "sv-SE": ["0,00 kr", "1 290,00 kr", "3 870,00 kr", "7 740,00 kr"],
    "ja-JP": ["￥0", "￥18,900", "￥56,700", "￥113,400"],
  };
  for (const locale of SUPPORTED_LOCALES) {
    const { formatTotal } = createI18n(locale);
    assert.deepEqual(
      [0, 1, 3, 6].map((seats) => plain(formatTotal(seats)).replace("¥", "￥")),
      expected[locale],
      locale,
    );
  }
});

test("the departure instant is shown in each market's time zone", () => {
  const expected = {
    "en-US": "Mar 28, 2027, 11:30 AM", // EDT, UTC-4
    "sv-SE": "28 mars 2027 17:30", // CEST from 01:00 UTC that day, UTC+2
    "ja-JP": "2027/03/29 0:30", // JST, UTC+9: already the next day
  };
  for (const locale of SUPPORTED_LOCALES) {
    const { formatDateTime } = createI18n(locale);
    assert.equal(plain(formatDateTime(DEPARTURE)), expected[locale], locale);
    const brief = new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: MARKETS[locale].timeZone,
    });
    assert.equal(formatDateTime(DEPARTURE), brief.format(new Date(DEPARTURE)), locale);
  }
});

test("seat lists use each locale's list punctuation", () => {
  const expected = { "en-US": "A1, B2, C4", "sv-SE": "A1, B2, C4", "ja-JP": "A1、B2、C4" };
  for (const locale of SUPPORTED_LOCALES) {
    assert.equal(createI18n(locale).formatList(["A1", "B2", "C4"]), expected[locale], locale);
    assert.equal(createI18n(locale).formatList(["C2"]), "C2", locale);
  }
});

test("operational facts reach every language through placeholders", () => {
  const held = {
    "en-US": "Thank you, Åsa Öberg. Your seats are held for 10 minutes.",
    "sv-SE": "Tack, Åsa Öberg. Dina platser är reserverade i 10 minuter.",
    "ja-JP": "Åsa Öberg様、ありがとうございます。座席を10分間仮押さえしました。",
  };
  const limit = {
    "en-US": "You can reserve up to 6 seats.",
    "sv-SE": "Du kan reservera högst 6 platser.",
    "ja-JP": "座席は最大6席まで予約できます。",
  };
  for (const locale of SUPPORTED_LOCALES) {
    const { t } = createI18n(locale);
    assert.equal(t("status.held", { name: "Åsa Öberg", minutes: 10 }), held[locale]);
    assert.equal(t("error.seatLimit", { max: 6 }), limit[locale]);
  }
  assert.equal(
    createI18n("en-US").t("status.held", { name: "Ann", minutes: 1 }),
    "Thank you, Ann. Your seats are held for 1 minute.",
  );
});

test("the bicycle policy is one whole message with a named plural limit", () => {
  const expected = {
    "en-US": [
      "Each sailing allows up to 1 bicycle. Advance reservation is required.",
      "Each sailing allows up to 2 bicycles. Advance reservation is required.",
    ],
    "sv-SE": [
      "Högst 1 cykel får tas med på varje avgång. Förhandsbokning krävs.",
      "Högst 2 cyklar får tas med på varje avgång. Förhandsbokning krävs.",
    ],
    "ja-JP": [
      "各便に持ち込める自転車は1台までです。事前のご予約が必要です。",
      "各便に持ち込める自転車は2台までです。事前のご予約が必要です。",
    ],
  };
  for (const locale of SUPPORTED_LOCALES) {
    const message = CATALOGS[locale]["bikes.policy"];
    const nodes = parseMessage(message);
    // The limit arrives through {limit}; no translation hard-codes a number.
    assert.deepEqual([...placeholderNames(nodes)], ["limit"], locale);
    assert.deepEqual(
      plurals(nodes).map((plural) => plural.name),
      ["limit"],
      locale,
    );
    assert.doesNotMatch(message, /\p{Nd}/u, locale);
    const { t } = createI18n(locale);
    assert.deepEqual(
      [1, 2].map((limit) => t("bikes.policy", { limit })),
      expected[locale],
      locale,
    );
  }
});

test("the lock note is a whole message of its own, separate from the policy", () => {
  const expected = {
    "en-US": "Bring your own lock.",
    "sv-SE": "Ta med eget lås.",
    "ja-JP": "自転車用の鍵はご自身でご用意ください。",
  };
  for (const locale of SUPPORTED_LOCALES) {
    const note = CATALOGS[locale]["bikes.lock"];
    // One literal sentence with no placeholders.
    assert.deepEqual(parseMessage(note), [expected[locale]], locale);
    assert.equal(createI18n(locale).t("bikes.lock"), expected[locale], locale);
    assert.ok(!CATALOGS[locale]["bikes.policy"].includes(note), `${locale} policy repeats the note`);
  }
});

test("the retired no-reservation bicycle copy is gone from every catalog", () => {
  // Bicycles need an advance reservation now. "No reservation is required."
  // and its translations must not return under any message id.
  const retired = /no reservation|ingen bokning|予約は不要/i;
  for (const locale of SUPPORTED_LOCALES) {
    for (const [id, message] of Object.entries(CATALOGS[locale])) {
      assert.doesNotMatch(message, retired, `${locale} ${id}`);
    }
  }
});

test("message syntax: plurals, exact matches, nesting, numbers and quoting", () => {
  const items = "{n, plural, =0 {none} one {# item} other {# items}}";
  assert.equal(formatMessage("en-US", items, { n: 0 }), "none");
  assert.equal(formatMessage("en-US", items, { n: 1 }), "1 item");
  assert.equal(formatMessage("en-US", items, { n: 1234 }), "1,234 items");
  assert.equal(plain(formatMessage("sv-SE", items, { n: 1234 })), "1 234 items");
  assert.equal(plain(formatMessage("sv-SE", "{n, number} kr", { n: 1234.5 })), "1 234,5 kr");
  assert.equal(
    formatMessage("en-US", "{n, plural, one {# seat for {who}} other {# seats for {who}}}", {
      n: 2,
      who: "Ann",
    }),
    "2 seats for Ann",
  );
  assert.equal(formatMessage("en-US", "It''s '{literal}', don't {x}", { x: 1 }), "It's {literal}, don't 1");
  assert.equal(formatMessage("en-US", "{n, plural, other {'#' is #}}", { n: 5 }), "# is 5");
  assert.equal(formatMessage("en-US", "Hello {name}", {}), "Hello {name}");
  for (const bad of [
    "{name",
    "name}",
    "{}",
    "{n, select, a {x} other {y}}",
    "{n, plural, one {x}}",
    "{n, plural, one {x} one {y} other {z}}",
    "{n, plural, lots {x} other {y}}",
    "{n, plural, other {x}",
  ]) {
    assert.throws(() => parseMessage(bad), SyntaxError, bad);
  }
});

test("a missing message falls back to the en-US source, then to its id", () => {
  const svSE = CATALOGS["sv-SE"];
  const heading = svSE.heading;
  delete svSE.heading;
  try {
    assert.equal(createI18n("sv-SE").t("heading"), "Choose your seats");
  } finally {
    svSE.heading = heading;
  }
  assert.equal(createI18n("sv-SE").t("heading"), "Välj dina platser");
  assert.equal(createI18n("ja-JP").t("no.such.message"), "no.such.message");
});

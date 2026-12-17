/**
 * Localization for the Northwake booking page.
 *
 * Catalogs live in ./locales/<locale>.json. They are imported statically, so
 * esbuild bundles them into dist/app.js and nothing is fetched at runtime.
 * Every entry is one whole message written in a small subset of ICU
 * MessageFormat:
 *
 *   {name}                               named placeholder
 *   {count, number}                      number formatted for the locale
 *   {count, plural, one {…} other {…}}   CLDR plural categories (or =N); # is the count
 *   '{' and ''                           quoting, as in ICU
 *
 * This module is shared by the browser bundle, the server and the tests, so it
 * only uses platform APIs.
 */
import enUS from "./locales/en-US.json" with { type: "json" };
import svSE from "./locales/sv-SE.json" with { type: "json" };
import jaJP from "./locales/ja-JP.json" with { type: "json" };

/** The source language, and the fallback for missing or unsupported locales. */
export const SOURCE_LOCALE = "en-US";

export const CATALOGS = Object.freeze({
  "en-US": enUS,
  "sv-SE": svSE,
  "ja-JP": jaJP,
});

export const SUPPORTED_LOCALES = Object.freeze(Object.keys(CATALOGS));

/**
 * Market data for each locale. The fares are separate market prices per
 * passenger, not conversions of one another, and the departure is shown in
 * the reader's market time zone.
 */
export const MARKETS = Object.freeze({
  "en-US": Object.freeze({ currency: "USD", fare: 124.5, timeZone: "America/New_York" }),
  "sv-SE": Object.freeze({ currency: "SEK", fare: 1290, timeZone: "Europe/Stockholm" }),
  "ja-JP": Object.freeze({ currency: "JPY", fare: 18900, timeZone: "Asia/Tokyo" }),
});

/**
 * Picks the locale for a requested language tag, such as the `?locale=` value.
 * Tags are canonicalized, so case does not matter, and matched with RFC 4647
 * lookup, so extensions like "ja-JP-u-ca-japanese" still select ja-JP.
 * Anything missing or unsupported, including other regions of a supported
 * language such as sv-FI, falls back to en-US.
 */
export function resolveLocale(requested) {
  if (typeof requested !== "string") return SOURCE_LOCALE;
  const tag = requested.trim().replaceAll("_", "-");
  if (!tag || tag.length > 64) return SOURCE_LOCALE;
  let candidate;
  try {
    [candidate] = Intl.getCanonicalLocales(tag);
  } catch {
    return SOURCE_LOCALE;
  }
  while (candidate) {
    if (Object.hasOwn(CATALOGS, candidate)) return candidate;
    candidate = candidate.slice(0, Math.max(candidate.lastIndexOf("-"), 0));
    // Never leave a dangling extension singleton such as "-u" or "-x".
    if (/-[a-z\d]$/i.test(candidate)) candidate = candidate.slice(0, -2);
  }
  return SOURCE_LOCALE;
}

const PLURAL_SELECTOR = /^(?:=\d+|zero|one|two|few|many|other)$/;

/**
 * Parses a message into literal strings and placeholder nodes. Throws a
 * SyntaxError for malformed or unsupported syntax, so catalog mistakes fail
 * the tests instead of reaching readers.
 */
export function parseMessage(source) {
  let at = 0;
  const fail = (problem) => {
    throw new SyntaxError(`${problem} at position ${at} in message "${source}"`);
  };
  const skipSpace = () => {
    while (at < source.length && /\s/.test(source[at])) at += 1;
  };
  const expect = (char) => {
    if (source[at] !== char) fail(`Expected "${char}"`);
    at += 1;
  };
  const read = (pattern) => {
    const token = pattern.exec(source.slice(at))?.[0] ?? "";
    at += token.length;
    return token;
  };

  function message(inPlural) {
    const nodes = [];
    let text = "";
    const flush = () => {
      if (text) nodes.push(text);
      text = "";
    };
    while (at < source.length) {
      const char = source[at];
      if (char === "'") {
        at += 1;
        const next = source[at];
        if (next === "'") {
          text += "'";
          at += 1;
        } else if (next === "{" || next === "}" || (inPlural && next === "#")) {
          // Quoted literal text runs to the next single apostrophe.
          while (at < source.length) {
            if (source[at] !== "'") {
              text += source[at];
              at += 1;
            } else if (source[at + 1] === "'") {
              text += "'";
              at += 2;
            } else {
              at += 1;
              break;
            }
          }
        } else {
          text += "'";
        }
      } else if (char === "{") {
        flush();
        nodes.push(placeholder());
      } else if (char === "}") {
        if (!inPlural) fail('Unexpected "}"');
        break;
      } else if (char === "#" && inPlural) {
        flush();
        nodes.push({ type: "count" });
        at += 1;
      } else {
        text += char;
        at += 1;
      }
    }
    flush();
    return nodes;
  }

  function placeholder() {
    expect("{");
    skipSpace();
    const name = read(/^[A-Za-z_]\w*/);
    if (!name) fail("Expected a placeholder name");
    skipSpace();
    if (source[at] === "}") {
      at += 1;
      return { type: "argument", name };
    }
    expect(",");
    skipSpace();
    const kind = read(/^[a-z]+/);
    skipSpace();
    if (kind === "number") {
      expect("}");
      return { type: "number", name };
    }
    if (kind !== "plural") fail(`Unsupported placeholder type "${kind}"`);
    expect(",");
    const options = {};
    for (skipSpace(); source[at] !== "}"; skipSpace()) {
      const selector = read(/^(?:=\d+|[a-z]+)/);
      if (!PLURAL_SELECTOR.test(selector)) fail(`Expected a plural category, got "${selector}"`);
      if (Object.hasOwn(options, selector)) fail(`Duplicate plural category "${selector}"`);
      skipSpace();
      expect("{");
      options[selector] = message(true);
      expect("}");
    }
    at += 1;
    if (!options.other) fail('A plural placeholder needs an "other" case');
    return { type: "plural", name, options };
  }

  return message(false);
}

const parsed = new Map();
const parse = (source) => {
  if (!parsed.has(source)) parsed.set(source, parseMessage(source));
  return parsed.get(source);
};

const rules = new Map();
const rulesFor = (locale) => {
  if (!rules.has(locale)) {
    rules.set(locale, {
      number: new Intl.NumberFormat(locale),
      plural: new Intl.PluralRules(locale),
    });
  }
  return rules.get(locale);
};

function render(nodes, values, tools, count, parts) {
  for (const node of nodes) {
    if (typeof node === "string") {
      appendLiteral(parts, node);
    } else if (node.type === "count") {
      appendLiteral(parts, tools.number.format(count));
    } else if (node.type === "plural") {
      const n = Number(valueOf(values, node.name));
      const branch =
        node.options[`=${n}`] ?? node.options[tools.plural.select(n)] ?? node.options.other;
      render(branch, values, tools, n, parts);
    } else {
      const raw = valueOf(values, node.name);
      let value;
      if (raw === undefined || raw === null) value = `{${node.name}}`;
      else if (node.type === "number" || typeof raw === "number") value = tools.number.format(Number(raw));
      else value = String(raw);
      parts.push({ type: "argument", name: node.name, value, raw });
    }
  }
  return parts;
}

const valueOf = (values, name) =>
  values && Object.hasOwn(values, name) ? values[name] : undefined;

function appendLiteral(parts, value) {
  const last = parts.at(-1);
  if (last?.type === "literal") last.value += value;
  else parts.push({ type: "literal", value });
}

/**
 * Formats a message into parts: `{ type: "literal", value }` for translated
 * text and `{ type: "argument", name, value, raw }` for interpolated values,
 * so the UI can isolate names and other data inserted into a sentence.
 */
export function formatMessageToParts(locale, source, values) {
  return render(parse(source), values, rulesFor(locale), NaN, []);
}

export function formatMessage(locale, source, values) {
  return formatMessageToParts(locale, source, values)
    .map((part) => part.value)
    .join("");
}

const instances = new Map();

/**
 * Returns the translator and Intl formatters for a locale. Unsupported
 * locales resolve to en-US. A message missing from a catalog falls back to
 * the en-US source text, then to its id.
 */
export function createI18n(requested) {
  const locale = resolveLocale(requested);
  if (instances.has(locale)) return instances.get(locale);

  const catalog = CATALOGS[locale];
  const market = MARKETS[locale];
  const money = new Intl.NumberFormat(locale, { style: "currency", currency: market.currency });
  const dateTime = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: market.timeZone,
  });
  const list = new Intl.ListFormat(locale, { type: "conjunction", style: "narrow" });

  const formatToParts = (id, values) => {
    const source = Object.hasOwn(catalog, id) ? catalog[id] : CATALOGS[SOURCE_LOCALE][id];
    if (typeof source !== "string") return [{ type: "literal", value: id }];
    return formatMessageToParts(locale, source, values);
  };

  const i18n = Object.freeze({
    locale,
    market,
    formatToParts,
    t: (id, values) =>
      formatToParts(id, values)
        .map((part) => part.value)
        .join(""),
    /** Total fare for a number of passengers in the market currency, at standard precision. */
    formatTotal: (passengers) => money.format(market.fare * passengers),
    formatDateTime: (instant) => dateTime.format(new Date(instant)),
    formatList: (items) => list.format(items),
  });
  instances.set(locale, i18n);
  return i18n;
}

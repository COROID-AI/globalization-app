import english from "./locales/en-US.json" with { type: "json" };
import swedish from "./locales/sv-SE.json" with { type: "json" };
import japanese from "./locales/ja-JP.json" with { type: "json" };

export const sourceLocale = "en-US";
export const departure = "2027-03-28T15:30:00Z";
const sourcePlural = new Intl.PluralRules(sourceLocale);
const markets = {
  "en-US": { catalog: english, fare: 124.5, currency: "USD", timeZone: "America/New_York" },
  "sv-SE": { catalog: swedish, fare: 1290, currency: "SEK", timeZone: "Europe/Stockholm" },
  "ja-JP": { catalog: japanese, fare: 18900, currency: "JPY", timeZone: "Asia/Tokyo" },
};
export const locales = Object.keys(markets);

export function localeFromSearch(search) {
  const locale = new URLSearchParams(search).get("locale");
  return Object.hasOwn(markets, locale) ? locale : sourceLocale;
}

export function bookingMessages(locale) {
  const { catalog, fare, currency, timeZone } = markets[locale];
  const number = new Intl.NumberFormat(locale);
  const price = new Intl.NumberFormat(locale, { style: "currency", currency });
  const date = new Intl.DateTimeFormat(locale, {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  });
  const plural = new Intl.PluralRules(locale);
  const list = new Intl.ListFormat(locale, { type: "unit" });

  function messageParts(key, values = {}, fallbackKey = key) {
    const template = Object.hasOwn(catalog, key) ? catalog[key] : english[fallbackKey];
    return template.split(/{{\s*(\w+)\s*}}/g).map((part, index) => (
      index % 2 ? values[part] : part
    ));
  }

  function message(key, values) {
    return messageParts(key, values).join("");
  }

  function formatPluralMessage(key, value, placeholder) {
    return messageParts(
      `${key}_${plural.select(value)}`,
      { [placeholder]: number.format(value) },
      `${key}_${sourcePlural.select(value)}`,
    ).join("");
  }

  return {
    message,
    messageParts,
    formatCount: (count) => formatPluralMessage("count", count, "count"),
    formatBikes: (limit) => formatPluralMessage("bicyclePolicy", limit, "limit"),
    formatTotal: (count) => price.format(count * fare),
    formatDeparture: () => date.format(new Date(departure)),
    formatSeats: (seats) => list.format(seats),
    formatNumber: (value) => number.format(value),
  };
}

export function validPassenger(name) {
  return /\p{L}/u.test(name) && /^[\p{L}\p{M} .'\u2019\u00B7\u30FB-]+$/u.test(name);
}

export function validPostal(postal) {
  return /^(?:[0-9]{5}|[0-9]{3} [0-9]{2}|[0-9]{3}-[0-9]{4})$/.test(postal);
}

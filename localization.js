import enUS from "./locales/en-US.json" with { type: "json" };
import svSE from "./locales/sv-SE.json" with { type: "json" };
import jaJP from "./locales/ja-JP.json" with { type: "json" };

export const markets = {
  "en-US": { catalog: enUS, currency: "USD", fare: 124.5, timeZone: "America/New_York" },
  "sv-SE": { catalog: svSE, currency: "SEK", fare: 1290, timeZone: "Europe/Stockholm" },
  "ja-JP": { catalog: jaJP, currency: "JPY", fare: 18900, timeZone: "Asia/Tokyo" },
};

export const departure = "2027-03-28T15:30:00Z";

export function localeFromUrl(url) {
  const locale = url.searchParams.get("locale");
  return Object.hasOwn(markets, locale) ? locale : "en-US";
}

export function createLocalization(locale) {
  const { catalog, currency, fare, timeZone } = markets[locale];
  const number = new Intl.NumberFormat(locale);
  const money = new Intl.NumberFormat(locale, { style: "currency", currency });
  const plurals = new Intl.PluralRules(locale);
  const list = new Intl.ListFormat(locale, { type: "conjunction", style: "narrow" });
  const date = new Intl.DateTimeFormat(locale, {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  });

  function interpolate(template, values) {
    return template.replace(/\{(\w+)\}/g, (_, key) => {
      const value = values[key];
      return typeof value === "number" ? number.format(value) : value;
    });
  }

  const message = (key, values = {}) => interpolate(catalog[key], values);

  function pluralMessage(key, count, placeholder) {
    const variants = catalog[key];
    return interpolate(variants[plurals.select(count)] ?? variants.other, { [placeholder]: count });
  }

  return {
    message,
    seatCount: (count) => pluralMessage("seatCount", count, "count"),
    bikes: (limit) => pluralMessage("bikes", limit, "limit"),
    selection: (seats) => (seats.length ? list.format(seats) : message("emptySelection")),
    total: (count) => money.format(count * fare),
    date: date.format(new Date(departure)),
  };
}

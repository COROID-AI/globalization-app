import assert from "node:assert/strict";
import test from "node:test";

import {
  bookingMessages,
  departure,
  localeFromSearch,
  locales,
  validPassenger,
  validPostal,
} from "./i18n.js";
import english from "./locales/en-US.json" with { type: "json" };
import swedish from "./locales/sv-SE.json" with { type: "json" };
import japanese from "./locales/ja-JP.json" with { type: "json" };

const markets = [
  ["en-US", english, "USD", 124.5, "America/New_York", 28, 11],
  ["sv-SE", swedish, "SEK", 1290, "Europe/Stockholm", 28, 17],
  ["ja-JP", japanese, "JPY", 18900, "Asia/Tokyo", 29, 0],
];
const variables = {
  route: ["destination", "origin"],
  seat: ["seat"],
  bikes_one: ["limit"],
  bikes_other: ["limit"],
  bicyclePolicy_one: ["limit"],
  bicyclePolicy_other: ["limit"],
  count_one: ["count"],
  count_other: ["count"],
  seatLimit: ["limit"],
  confirmation: ["minutes", "passenger"],
};
const requiredKeys = [
  "title", "brand", "crossing", "language", "heading", "route", "deck", "front", "seat",
  "available", "selected", "taken", "summary", "emptySelection", "passengerLabel",
  "passengerHint", "postalLabel", "postalHint", "total", "hold", "demo", "seatLimit",
  "noSeats", "invalidPassenger", "invalidPostal", "confirmation",
];

test("locale query uses the exact supported list and an English default", () => {
  assert.deepEqual(locales, ["en-US", "sv-SE", "ja-JP"]);
  for (const search of ["", "?locale=", "?locale=sv", "?locale=ja-jp", "?locale=ar", "?locale=constructor", "?locale=__proto__"]) {
    assert.equal(localeFromSearch(search), "en-US", search);
  }
  for (const locale of locales) assert.equal(localeFromSearch("?locale=" + locale), locale);
  assert.equal(bookingMessages("ja-JP").message("count_one", { count: 1 }), "1 seat");
});

for (const [locale, catalog, currency, fare, timeZone, day, hour] of markets) {
  test(locale + " catalogue has complete messages and locale-appropriate plural forms", () => {
    const categories = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
    const expectedKeys = [...requiredKeys, ...categories.map((category) => "count_" + category)];
    // Retired policy keys may remain in target catalogs until CoRoid updates them.
    if (locale !== "en-US" && Object.keys(catalog).some((key) => key.startsWith("bikes_"))) {
      expectedKeys.push(...categories.map((category) => "bikes_" + category));
    }
    if (locale === "en-US" || Object.keys(catalog).some((key) => key.startsWith("bicyclePolicy_"))) {
      expectedKeys.push(...categories.map((category) => "bicyclePolicy_" + category));
    }
    if (locale === "en-US" || Object.hasOwn(catalog, "lock")) expectedKeys.push("lock");
    assert.deepEqual(Object.keys(catalog).sort(), expectedKeys.sort());
    for (const [key, value] of Object.entries(catalog)) {
      assert.ok(value.trim(), key);
      const names = Array.from(value.matchAll(/{{\s*(\w+)\s*}}/g), (match) => match[1]);
      assert.deepEqual(names.sort(), variables[key] ?? [], key);
      assert.doesNotMatch(value.replace(/{{\s*\w+\s*}}/g, ""), /[{}]/, key);
      if (locale !== "en-US" && key !== "brand" && key !== "crossing") {
        assert.notEqual(value, english[key], key);
      }
    }
    assert.equal(catalog.brand, "Northwake");
    assert.equal(catalog.crossing, "NW-204");
    assert.match(catalog.title, /Northwake/);
    for (const example of ["02108", "114 55", "100-0001"]) {
      assert.ok(catalog.postalHint.includes(example));
      assert.ok(catalog.invalidPostal.includes(example));
    }
  });

  test(locale + " resolves booking messages, count, fare and sailing time", () => {
    const booking = bookingMessages(locale);
    const number = new Intl.NumberFormat(locale);
    const price = new Intl.NumberFormat(locale, { style: "currency", currency });
    const plural = new Intl.PluralRules(locale);
    for (const count of [0, 1, 2, 6, 5]) {
      const expected = catalog["count_" + plural.select(count)].replace("{{count}}", number.format(count));
      assert.equal(booking.formatCount(count), expected);
      assert.equal(booking.formatTotal(count), price.format(count * fare));
    }

    assert.equal(departure, "2027-03-28T15:30:00Z");
    const sailing = new Date("2027-03-28T15:30:00Z");
    const format = new Intl.DateTimeFormat(locale, { timeZone, dateStyle: "medium", timeStyle: "short" });
    assert.equal(booking.formatDeparture(), format.format(sailing));
    const clock = new Intl.DateTimeFormat("en-US", {
      timeZone, day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23",
    });
    const parts = Object.fromEntries(clock.formatToParts(sailing).map(({ type, value }) => [type, value]));
    assert.equal(Number(parts.day), day);
    assert.equal(Number(parts.hour), hour);
    assert.equal(parts.minute, "30");

    assert.match(booking.message("route", { origin: "Harbor Point", destination: "Gull Island" }), /Harbor Point.*Gull Island/);
    assert.match(booking.message("seat", { seat: "F4" }), /F4/);
    const confirmation = booking.message("confirmation", { passenger: "山田 太郎", minutes: "10" });
    assert.match(confirmation, /山田 太郎/);
    assert.match(confirmation, /10/);
    assert.doesNotMatch(confirmation, /[{}]/);
  });
}

test("English bicycle policy formats the whole message for each limit", () => {
  const { formatBikes } = bookingMessages("en-US");
  assert.equal(formatBikes(1), "Each sailing allows up to 1 bicycle. Advance reservation is required.");
  assert.equal(formatBikes(2), "Each sailing allows up to 2 bicycles. Advance reservation is required.");
  assert.equal(formatBikes(0), "Each sailing allows up to 0 bicycles. Advance reservation is required.");
});

test("the current bicycle policy and separate lock note fall back to English pending translation", () => {
  const source = bookingMessages("en-US");
  assert.equal(source.message("lock"), "Bring your own lock.");
  for (const [locale, catalog] of markets.slice(1)) {
    const booking = bookingMessages(locale);
    for (const limit of [0, 1, 2]) {
      const category = new Intl.PluralRules(locale).select(limit);
      const translation = catalog["bicyclePolicy_" + category];
      const count = new Intl.NumberFormat(locale).format(limit);
      assert.equal(booking.formatBikes(limit), translation?.replace("{{limit}}", count) ?? source.formatBikes(limit), locale);
    }
    assert.equal(booking.message("lock"), catalog.lock ?? source.message("lock"), locale);
  }
});

test("booking validates Unicode names and accepts the three postal formats in every language", () => {
  for (const name of ["Åsa Öberg", "山田 太郎", "Anne-Marie O’Neil", "Jose\u0301", "サトウ・ハナ", "ليلى"]) {
    assert.equal(validPassenger(name), true, name);
  }
  for (const name of ["", " ", " -- '", "\u0301", "A1", "<b>A</b>", "A\n", "A\u202eB", "A😀"]) {
    assert.equal(validPassenger(name), false, JSON.stringify(name));
  }
  for (const postal of ["02108", "114 55", "100-0001"]) assert.equal(validPostal(postal), true, postal);
  for (const postal of ["", "0210", "12 345", "11455 ", "114  55", "1000001", "100-001", "100−0001", "02108\n", "１２３４５"]) {
    assert.equal(validPostal(postal), false, JSON.stringify(postal));
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { bookingNotice, initialBooking, isComposingEnter, toggleSeat } from "./booking.js";
import { createLocalization, departure, markets } from "./localization.js";

test("catalogs cover every English message and keep the named placeholders", () => {
  const source = markets["en-US"].catalog;
  const pluralPlaceholders = { bikes: ["limit"], seatCount: ["count"] };
  const placeholders = (message) => [...message.matchAll(/\{(\w+)\}/g)]
    .map(([, name]) => name).sort();

  for (const [locale, { catalog }] of Object.entries(markets)) {
    assert.deepEqual(Object.keys(catalog).sort(), Object.keys(source).sort(), locale);
    for (const [key, message] of Object.entries(source)) {
      if (typeof message === "object") {
        const categories = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
        assert.deepEqual(Object.keys(catalog[key]).sort(), categories.sort(), `${locale} ${key}`);
        for (const variant of Object.values(catalog[key])) {
          assert.ok(variant.trim(), `${locale} ${key}`);
          assert.deepEqual(placeholders(variant), pluralPlaceholders[key], `${locale} ${key}`);
        }
      } else {
        assert.ok(catalog[key].trim(), `${locale} ${key}`);
        assert.deepEqual(placeholders(catalog[key]), placeholders(message), `${locale} ${key}`);
      }
    }
  }
});

const localizedCases = {
  "en-US": {
    counts: ["0 seats", "1 seat", "3 seats"],
    bikes: [
      "Each sailing allows up to 1 bicycle. Advance reservation is required.",
      "Each sailing allows up to 2 bicycles. Advance reservation is required.",
      "Each sailing allows up to 1,000 bicycles. Advance reservation is required.",
    ],
    lock: "Bring your own lock.",
    totals: ["$0.00", "$124.50", "$373.50"],
    date: "Mar 28, 2027, 11:30 AM",
    empty: "No seats selected",
    list: "A1, B2, C3",
    seat: "Seat A1",
    noSeats: "Select at least one seat.",
    invalidName: "Enter a valid passenger name.",
    invalidPostal: "Enter a postal code in a format such as 02108, 114 55, or 100-0001.",
    limit: "You can reserve up to 6 seats.",
    held: "Thank you, 山田 太郎. Your seats are held for 10 minutes.",
  },
  "sv-SE": {
    counts: ["0 platser", "1 plats", "3 platser"],
    bikes: [
      "Högst 1 cykel får tas med per avgång. Cykelplats måste bokas i förväg.",
      "Högst 2 cyklar får tas med per avgång. Cykelplats måste bokas i förväg.",
      "Högst 1 000 cyklar får tas med per avgång. Cykelplats måste bokas i förväg.",
    ],
    lock: "Ta med eget cykellås.",
    totals: ["0,00 kr", "1 290,00 kr", "3 870,00 kr"],
    date: "28 mars 2027 17:30",
    empty: "Inga platser valda",
    list: "A1, B2, C3",
    seat: "Plats A1",
    noSeats: "Välj minst en plats.",
    invalidName: "Ange ett giltigt passagerarnamn.",
    invalidPostal: "Ange ett postnummer i ett format som 114 55, 02108 eller 100-0001.",
    limit: "Du kan reservera högst 6 platser.",
    held: "Tack, 山田 太郎! Vi håller dina platser i 10 minuter.",
  },
  "ja-JP": {
    counts: ["0席", "1席", "3席"],
    bikes: [
      "自転車は各便につき1台まで持ち込めます。事前予約が必要です。",
      "自転車は各便につき2台まで持ち込めます。事前予約が必要です。",
      "自転車は各便につき1,000台まで持ち込めます。事前予約が必要です。",
    ],
    lock: "自転車用の鍵をご持参ください。",
    totals: ["￥0", "￥18,900", "￥56,700"],
    date: "2027/03/29 0:30",
    empty: "座席が選択されていません",
    list: "A1、B2、C3",
    seat: "座席 A1",
    noSeats: "座席を1席以上選択してください。",
    invalidName: "乗客の氏名を正しく入力してください。",
    invalidPostal: "郵便番号は100-0001、114 55、02108のような形式で入力してください。",
    limit: "選べる座席は最大6席です。",
    held: "山田 太郎様、ありがとうございます。座席を10分間仮押さえしました。",
  },
};

const displaySpaces = (text) => text.replace(/[\u00a0\u202f]/g, " ");

for (const [locale, expected] of Object.entries(localizedCases)) {
  const { date, message, seatCount, bikes, selection, total } = createLocalization(locale);

  test(`${locale} counts, market fares, departure, seat list, and accessible seat name`, () => {
    assert.equal(departure, "2027-03-28T15:30:00Z");
    assert.equal(displaySpaces(date), expected.date);
    assert.deepEqual([0, 1, 3].map(seatCount), expected.counts);
    assert.deepEqual([0, 1, 3].map((count) => displaySpaces(total(count))), expected.totals);
    assert.equal(selection([]), expected.empty);
    assert.equal(selection(["A1"]), "A1");
    assert.equal(selection(["A1", "B2", "C3"]), expected.list);
    assert.equal(message("seat", { seat: "A1" }), expected.seat);
  });

  test(`${locale} bicycle policy formats the limit and has a separate lock note`, () => {
    assert.deepEqual([1, 2, 1000].map((limit) => displaySpaces(bikes(limit))), expected.bikes);
    assert.equal(message("lock"), expected.lock);
  });

  test(`${locale} booking validation, limit, and personalized confirmation`, () => {
    const render = ({ key, values }) => message(key, values);
    assert.equal(render(bookingNotice([], "", "")), expected.noSeats);
    assert.equal(render(bookingNotice(["A1"], "User42", "02108")), expected.invalidName);
    assert.equal(render(bookingNotice(["A1"], "山田 太郎", "100-01")), expected.invalidPostal);
    assert.equal(render(bookingNotice(["A1"], "  山田 太郎 ", "100-0001")), expected.held);

    let booking = initialBooking;
    for (const id of ["A1", "A2", "A4", "B2", "B3", "B4"]) {
      booking = toggleSeat(booking.seats, id);
      assert.equal(booking.notice, null);
    }
    const limited = toggleSeat(booking.seats, "C1");
    assert.deepEqual(limited.seats, ["A1", "A2", "A4", "B2", "B3", "B4"]);
    assert.equal(render(limited.notice), expected.limit);
    const deselected = toggleSeat(limited.seats, "A2");
    assert.deepEqual(deselected, { seats: ["A1", "A4", "B2", "B3", "B4"], notice: null });
    assert.equal(toggleSeat(deselected.seats, "C1").seats.length, 6);
  });
}

test("Unicode passenger names and postal formats are accepted across markets", () => {
  for (const name of ["Jose\u0301 Núñez", "Åsa Öberg", "Zoë O’Neill", "李・さくら", "علی\u200Cرضا"]) {
    for (const postal of ["02108", "114 55", "100-0001", "１００－０００１"]) {
      assert.deepEqual(bookingNotice(["A1"], name, postal), {
        key: "held",
        values: { name, minutes: 10 },
      });
    }
  }
  for (const name of ["", " - ", "123", "A@example", "🙂"]) {
    assert.equal(bookingNotice(["A1"], name, "02108").key, "invalidPassenger");
  }
  for (const postal of ["", "2108", "11455x", "114  55", "1000001", "100-000"]) {
    assert.equal(bookingNotice(["A1"], "Åsa", postal).key, "invalidPostal");
  }
});

test("Enter during composition and the legacy IME Enter are guarded", () => {
  assert.equal(isComposingEnter({ key: "Enter" }, true), true);
  assert.equal(isComposingEnter({ key: "Enter", isComposing: true }, false), true);
  assert.equal(isComposingEnter({ key: "Enter", keyCode: 229 }, false), true);
  assert.equal(isComposingEnter({ key: "Enter", keyCode: 13 }, false), false);
  assert.equal(isComposingEnter({ key: "a", isComposing: true }, true), false);
});

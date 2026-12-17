import test from "node:test";
import assert from "node:assert/strict";
import {
  BICYCLES_PER_SAILING,
  DECK,
  DEPARTURE,
  HOLD_MINUTES,
  MAX_SEATS,
  ROUTE,
  TAKEN,
  bookingReducer,
  createFormHandlers,
  initialBooking,
  isImeEnter,
  isValidName,
  isValidPostalCode,
  normalizeName,
  normalizePostalCode,
} from "./booking.js";

test("operational facts are unchanged from english-v1", () => {
  assert.deepEqual(ROUTE, { id: "NW-204", origin: "Harbor Point", destination: "Gull Island" });
  assert.equal(DEPARTURE, "2027-03-28T15:30:00Z");
  assert.equal(MAX_SEATS, 6);
  assert.equal(HOLD_MINUTES, 10);
  assert.deepEqual(
    DECK.flat(),
    Array.from("ABCDEF").flatMap((row) => [1, 2, 3, 4].map((n) => row + n)),
  );
  assert.deepEqual([...TAKEN], ["A3", "B1", "D2", "D3", "F4"]);
});

test("each sailing allows up to 2 bicycles", () => {
  assert.equal(BICYCLES_PER_SAILING, 2);
});

test("passenger names in any script are accepted", () => {
  for (const name of [
    "Åsa Öberg",
    "José María Pérez",
    "Zoë O’Brien",
    "Siobhán Ní Bhriain",
    "Mary-Jane St. Claire",
    "'t Hooft",
    "François-Xavier Lefèvre",
    "Nguyễn Thị Minh Khai",
    "Nguyễn Văn An".normalize("NFD"),
    "山田 太郎",
    "山田\u3000太郎",
    "佐々木 希",
    "ジョン・スミス",
    "ｼﾞｮﾝ･ｽﾐｽ",
    "Ｔａｒｏ\u3000Ｙａｍａｄａ",
    "محمد علي",
    "דוד לוי",
    "Анна Петрова",
    "Σωκράτης",
    "김민준",
    "देवनागरी नाम",
  ]) {
    assert.ok(isValidName(name), name);
  }
});

test("names without letters, or with digits or symbols, are rejected", () => {
  for (const name of [
    "",
    "   ",
    "\u3000",
    "1234",
    "R2-D2",
    "Anna 2",
    "<script>",
    "a@b.se",
    "😀",
    "---",
    ".",
    "Anna_Berg",
    "Robert'); DROP TABLE",
  ]) {
    assert.equal(isValidName(name), false, JSON.stringify(name));
  }
});

test("names are trimmed and composed before they are shown", () => {
  assert.equal(normalizeName("  Zoe\u0308 Öberg\u3000"), "Zoë Öberg");
  assert.equal(normalizeName(undefined), "");
});

test("US, Swedish and Japanese postal codes are accepted, also as typed with an IME", () => {
  for (const code of [
    "02108",
    "02108-1234",
    "114 55",
    "11455",
    "100-0001",
    "1000001",
    " 114 55 ",
    "114  55",
    "１００－０００１",
    "１１４\u3000５５",
    "〒100-0001",
    "〒 100-0001",
    "100ー0001",
    "100−0001",
    "SW1A 1AA",
    "K1A 0B1",
    "1012 AB",
  ]) {
    assert.ok(isValidPostalCode(code), code);
  }
  assert.equal(normalizePostalCode("１００－０００１"), "100-0001");
  assert.equal(normalizePostalCode("〒100ー0001"), "100-0001");
  assert.equal(normalizePostalCode("１１４\u3000５５"), "114 55");
});

test("postal codes that cannot exist are rejected", () => {
  for (const code of [
    "",
    "   ",
    "12",
    "abcde",
    "ABC DEF",
    "02108-",
    "-02108",
    "114--55",
    "1234567890123",
    "02108!",
  ]) {
    assert.equal(isValidPostalCode(code), false, JSON.stringify(code));
  }
});

test("seats toggle, taken seats stay unavailable and six is the limit", () => {
  let state = bookingReducer(initialBooking, { type: "toggle", seat: "A1" });
  assert.deepEqual(state, { seats: ["A1"], status: null });
  assert.equal(bookingReducer(state, { type: "toggle", seat: "A3" }), state, "taken");
  assert.equal(bookingReducer(state, { type: "toggle", seat: "Z9" }), state, "not on the deck");
  state = bookingReducer(state, { type: "toggle", seat: "A1" });
  assert.deepEqual(state.seats, []);

  for (const seat of ["A1", "A2", "A4", "B2", "B3", "B4"]) {
    state = bookingReducer(state, { type: "toggle", seat });
  }
  state = bookingReducer(state, { type: "toggle", seat: "C1" });
  assert.deepEqual(state.seats, ["A1", "A2", "A4", "B2", "B3", "B4"]);
  assert.deepEqual(state.status, { id: "error.seatLimit", values: { max: 6 } });

  state = bookingReducer(state, { type: "toggle", seat: "B4" });
  assert.equal(state.status, null, "changing the selection clears the message");
});

test("holding seats checks seats, name and postal code in order", () => {
  const seats = { seats: ["C2", "C3"], status: null };
  const submit = (state, passenger, postal) =>
    bookingReducer(state, { type: "submit", passenger, postal }).status;

  assert.deepEqual(submit(initialBooking, "Åsa Öberg", "114 55"), { id: "error.noSeats" });
  assert.deepEqual(submit(seats, "R2-D2", "114 55"), { id: "error.name" });
  assert.deepEqual(submit(seats, "Åsa Öberg", "12"), { id: "error.postal" });
  assert.deepEqual(submit(seats, "  Åsa Öberg ", "114 55"), {
    id: "status.held",
    values: { name: "Åsa Öberg", minutes: 10 },
  });
  for (const [name, postal] of [
    ["Jordan Lee", "02108"],
    ["Åsa Öberg", "114 55"],
    ["山田 太郎", "100-0001"],
  ]) {
    assert.equal(submit(seats, name, postal).id, "status.held", `${name} ${postal}`);
  }

  const held = bookingReducer(seats, { type: "submit", passenger: "Åsa", postal: "02108" });
  assert.equal(bookingReducer(held, { type: "edit" }).status, null, "editing clears the message");
});

function keydown(init) {
  return {
    nativeEvent: { key: "Enter", keyCode: 13, isComposing: false, ...init },
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
}

function submitEvent(passenger, postal) {
  return {
    currentTarget: { elements: { passenger: { value: passenger }, postal: { value: postal } } },
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
}

test("Enter that confirms IME composition never holds the seats", () => {
  const actions = [];
  const form = createFormHandlers((action) => actions.push(action));
  const seats = { seats: ["C2"], status: null };

  // Chrome and Firefox report the composing Enter with isComposing.
  form.onCompositionStart();
  const commit = keydown({ keyCode: 229, isComposing: true });
  form.onKeyDown(commit);
  assert.ok(commit.defaultPrevented, "implicit submission is blocked");

  // A submit that still arrives mid-composition is ignored.
  form.onSubmit(submitEvent("やまだ", "100-0001"));
  assert.deepEqual(actions.at(-1), {
    type: "submit",
    passenger: "やまだ",
    postal: "100-0001",
    composing: true,
  });
  assert.equal(bookingReducer(seats, actions.at(-1)), seats);

  // Safari ends composition first, then sends the Enter keydown with keyCode 229.
  form.onCompositionEnd();
  const safari = keydown({ keyCode: 229 });
  form.onKeyDown(safari);
  assert.ok(safari.defaultPrevented);

  // A plain Enter after composition submits as usual.
  const enter = keydown({});
  form.onKeyDown(enter);
  assert.equal(enter.defaultPrevented, false);
  const submitted = submitEvent("山田 太郎", "100-0001");
  form.onSubmit(submitted);
  assert.ok(submitted.defaultPrevented, "the page does not navigate");
  assert.equal(bookingReducer(seats, actions.at(-1)).status.id, "status.held");

  form.onChange();
  assert.deepEqual(actions.at(-1), { type: "edit" });
});

test("only Enter is treated as an IME confirmation", () => {
  assert.equal(isImeEnter({ key: "Enter", keyCode: 13, isComposing: false }), false);
  assert.equal(isImeEnter({ key: "Enter", keyCode: 13 }, true), true);
  assert.equal(isImeEnter({ key: "Enter", isComposing: true }), true);
  assert.equal(isImeEnter({ key: "Enter", keyCode: 229 }), true);
  assert.equal(isImeEnter({ key: "a", isComposing: true }), false);
  assert.equal(isImeEnter({ key: "Process", keyCode: 229, isComposing: true }), false);
});

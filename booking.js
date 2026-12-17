/**
 * Booking rules for crossing NW-204. Operational facts live here rather than
 * in the translation catalogs, so a translation cannot change them; messages
 * receive them through placeholders.
 */
export const ROUTE = Object.freeze({
  id: "NW-204",
  origin: "Harbor Point",
  destination: "Gull Island",
});
export const DEPARTURE = "2027-03-28T15:30:00Z";
export const DECK = Object.freeze(
  Array.from("ABCDEF", (row) => Object.freeze([1, 2, 3, 4].map((n) => row + n))),
);
export const TAKEN = new Set(["A3", "B1", "D2", "D3", "F4"]);
export const MAX_SEATS = 6;
export const HOLD_MINUTES = 10;
/** Bicycles allowed on each sailing, in total; each must be reserved in advance. */
export const BICYCLES_PER_SAILING = 1;

const SEATS = new Set(DECK.flat());

/** Trims and composes a passenger name the way it is shown back to the passenger. */
export function normalizeName(value) {
  return String(value ?? "")
    .normalize("NFC")
    .trim();
}

// Letters and combining marks in any script, separated by spaces (including
// the ideographic space), apostrophes, periods, hyphens or middle dots as in
// ジョン・スミス. Checked on the NFKC form, so full-width input from an IME
// counts the same as its ASCII equivalent.
const NAME = /^[\p{L}\p{M}\p{Zs}'\u2019\u02bc.\u00b7\u30fb\u2010\-]+$/u;
const LETTER = /\p{L}/u;

export function isValidName(value) {
  const name = normalizeName(value).normalize("NFKC");
  return NAME.test(name) && LETTER.test(name);
}

/**
 * Normalizes postal codes typed in any of the supported markets: full-width
 * digits and spaces from a Japanese IME, a leading 〒 mark, and dash
 * look-alikes such as ー or − in place of the hyphen.
 */
export function normalizePostalCode(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .trim()
    .replace(/^\u3012\s*/u, "")
    .replace(/[\u2010-\u2015\u2212\u30fc]/gu, "-")
    .replace(/\s+/gu, " ");
}

// 3 to 10 letters or digits with at least one digit, optionally split by single
// spaces or hyphens: 02108, 02108-1234, 114 55, 100-0001, SW1A 1AA, K1A 0B1.
const POSTAL_CODE = /^(?=.*\d)[a-z\d](?:[ -]?[a-z\d]){2,9}$/i;

export function isValidPostalCode(value) {
  return POSTAL_CODE.test(normalizePostalCode(value));
}

/**
 * Booking state. `status` is a message descriptor ({ id, values }) rather
 * than rendered text, so it is shown in whichever language is active, even
 * after the reader switches language.
 */
export const initialBooking = Object.freeze({ seats: Object.freeze([]), status: null });

export function bookingReducer(state, action) {
  switch (action.type) {
    case "toggle":
      return toggleSeat(state, action.seat);
    case "edit":
      return state.status ? { ...state, status: null } : state;
    case "submit":
      return submit(state, action);
    default:
      return state;
  }
}

function toggleSeat(state, seat) {
  if (!SEATS.has(seat) || TAKEN.has(seat)) return state;
  if (state.seats.includes(seat)) {
    return { seats: state.seats.filter((id) => id !== seat), status: null };
  }
  if (state.seats.length < MAX_SEATS) return { seats: [...state.seats, seat], status: null };
  return { ...state, status: { id: "error.seatLimit", values: { max: MAX_SEATS } } };
}

function submit(state, { passenger, postal, composing }) {
  // Enter that confirms IME composition must never hold the seats.
  if (composing) return state;
  const name = normalizeName(passenger);
  if (!state.seats.length) return { ...state, status: { id: "error.noSeats" } };
  if (!isValidName(name)) return { ...state, status: { id: "error.name" } };
  if (!isValidPostalCode(postal)) return { ...state, status: { id: "error.postal" } };
  return { ...state, status: { id: "status.held", values: { name, minutes: HOLD_MINUTES } } };
}

/**
 * True for an Enter keydown that belongs to IME composition: while composing
 * (isComposing, or keyCode 229 in browsers that end composition before the
 * keydown, such as Safari). Such a keypress confirms the text, not the form.
 */
export function isImeEnter(event, composing = false) {
  return event.key === "Enter" && (composing || event.isComposing === true || event.keyCode === 229);
}

/**
 * Form event handlers. They track composition so that neither implicit
 * submission from an IME Enter nor a submit fired mid-composition confirms
 * the booking.
 */
export function createFormHandlers(dispatch) {
  let composing = false;
  return {
    onCompositionStart() {
      composing = true;
    },
    onCompositionEnd() {
      composing = false;
    },
    onKeyDown(event) {
      if (isImeEnter(event.nativeEvent ?? event, composing)) event.preventDefault();
    },
    onChange() {
      dispatch({ type: "edit" });
    },
    onSubmit(event) {
      event.preventDefault();
      const { passenger, postal } = event.currentTarget.elements;
      dispatch({ type: "submit", passenger: passenger.value, postal: postal.value, composing });
    },
  };
}

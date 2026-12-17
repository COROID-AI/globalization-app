const seatLimit = 6;
const holdMinutes = 10;

const nameCharacters = /^[\p{L}\p{M}\p{Zs}\u200C\u200D.'’·・‐‑-]+$/u;
const postalCode = /^(?:\p{Nd}{5}|\p{Nd}{3}\p{Zs}\p{Nd}{2}|\p{Nd}{3}[-－]\p{Nd}{4})$/u;

export const initialBooking = { seats: [], notice: null };

export function toggleSeat(seats, seat) {
  if (seats.includes(seat)) {
    return { seats: seats.filter((id) => id !== seat), notice: null };
  }
  if (seats.length >= seatLimit) {
    return { seats, notice: { key: "seatLimit", values: { limit: seatLimit } } };
  }
  return { seats: [...seats, seat], notice: null };
}

export function bookingNotice(seats, passenger, postal) {
  const name = passenger.trim();
  if (!seats.length) return { key: "seatRequired" };
  if (!/\p{L}/u.test(name) || !nameCharacters.test(name)) {
    return { key: "invalidPassenger" };
  }
  if (!postalCode.test(postal.trim())) return { key: "invalidPostal" };
  return { key: "held", values: { name, minutes: holdMinutes } };
}

export function isComposingEnter(event, composing) {
  // Some browsers report the last IME keystroke as Enter with keyCode 229.
  return event.key === "Enter" && (composing || event.isComposing || event.keyCode === 229);
}

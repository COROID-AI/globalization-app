import { useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { bookingNotice, initialBooking, isComposingEnter, toggleSeat } from "./booking.js";
import { createLocalization, departure, localeFromUrl, markets } from "./localization.js";

const deck = Array.from("ABCDEF", (row) => [1, 2, 3, 4].map((n) => row + n));
const taken = new Set(["A3", "B1", "D2", "D3", "F4"]);
const bicycleLimit = 1;

function setDocumentLocale(locale) {
  document.documentElement.lang = locale;
  document.title = markets[locale].catalog.title;
}

function Booking({ initialLocale }) {
  const [locale, setLocale] = useState(initialLocale);
  const [{ seats, notice }, setBooking] = useState(initialBooking);
  const composing = useRef(false);
  const { message, date, seatCount, bikes, selection, total } = useMemo(
    () => createLocalization(locale),
    [locale],
  );

  function changeLocale(event) {
    const nextLocale = event.currentTarget.value;
    const url = new URL(window.location.href);
    url.searchParams.set("locale", nextLocale);
    window.history.replaceState(window.history.state, "", url);
    setDocumentLocale(nextLocale);
    setLocale(nextLocale);
  }

  function confirm(event) {
    event.preventDefault();
    if (composing.current) return;
    const data = new FormData(event.currentTarget);
    const passenger = data.get("passenger");
    const postal = data.get("postal");
    setBooking(({ seats }) => ({ seats, notice: bookingNotice(seats, passenger, postal) }));
  }

  return (
    <>
      <header>
        <strong>≋ Northwake</strong>
        <span>NW-204</span>
        <label className="language">
          {message("language")}
          <select value={locale} onChange={changeLocale}>
            {Object.entries(markets).map(([id, { catalog }]) => (
              <option key={id} value={id} lang={id}>
                {catalog.languageName}
              </option>
            ))}
          </select>
        </label>
      </header>
      <h1>{message("heading")}</h1>
      <p id="route">{message("route")}</p>
      <time id="when" dateTime={departure}>
        {date}
      </time>
      <p id="bikes">{bikes(bicycleLimit)}</p>
      <p id="lock">{message("lock")}</p>
      <div className="layout">
        <section aria-label={message("deck")}>
          <div className="boat">
            <p>{message("front")}</p>
            {deck.map((row) => (
              <div className="row" key={row[0]}>
                {row.map((seat) => (
                  <button
                    type="button"
                    className="seat"
                    id={seat}
                    aria-label={message("seat", { seat })}
                    key={seat}
                    disabled={taken.has(seat)}
                    aria-pressed={seats.includes(seat)}
                    onClick={() => setBooking(({ seats }) => toggleSeat(seats, seat))}
                  >
                    {seat}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <div className="legend">
            <span>{message("available")}</span>
            <span>{message("selected")}</span>
            <span>{message("taken")}</span>
          </div>
        </section>
        <form
          onSubmit={confirm}
          onChange={() => setBooking((state) => (state.notice ? { ...state, notice: null } : state))}
          onCompositionStart={() => { composing.current = true; }}
          onCompositionEnd={() => { composing.current = false; }}
          onKeyDown={(event) => {
            if (isComposingEnter(event.nativeEvent, composing.current)) event.preventDefault();
          }}
        >
          <h2>{message("summary")}</h2>
          <p id="count">{seatCount(seats.length)}</p>
          <p id="selection">{selection(seats)}</p>
          <label htmlFor="passenger">{message("passenger")}</label>
          <input
            id="passenger"
            name="passenger"
            placeholder={message("passengerHint")}
            autoComplete="off"
          />
          <label htmlFor="postal">{message("postal")}</label>
          <input
            id="postal"
            name="postal"
            placeholder={message("postalHint")}
            autoComplete="off"
          />
          <div className="bill">
            <b>{message("total")}</b>
            <output id="total">{total(seats.length)}</output>
          </div>
          <button id="hold" type="submit">
            {message("hold")}
          </button>
          <p role="status" id="status">
            {notice && message(notice.key, notice.values)}
          </p>
          <small>{message("demo")}</small>
        </form>
      </div>
    </>
  );
}
const initialLocale = localeFromUrl(new URL(window.location.href));
setDocumentLocale(initialLocale);
createRoot(document.getElementById("root")).render(<Booking initialLocale={initialLocale} />);

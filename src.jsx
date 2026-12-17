import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  bookingMessages,
  departure,
  localeFromSearch,
  locales,
  validPassenger,
  validPostal,
} from "./i18n.js";

const deck = Array.from("ABCDEF", (row) => [1, 2, 3, 4].map((n) => row + n));
const taken = new Set(["A3", "B1", "D2", "D3", "F4"]);
const route = { origin: "Harbor Point", destination: "Gull Island" };
const bikeLimit = 1;
const seatLimit = 6;
const holdMinutes = 10;
const languageOptions = locales.map((locale) => [
  locale,
  new Intl.DisplayNames(locale, { type: "language" }).of(locale.split("-")[0]),
]);

function Booking() {
  const [locale, setLocale] = useState(() => localeFromSearch(location.search));
  const [seats, select] = useState([]);
  const [status, notify] = useState(null);
  const composing = useRef(new Set());
  const {
    message, messageParts, formatCount, formatBikes, formatTotal, formatDeparture, formatSeats,
    formatNumber,
  } = useMemo(() => bookingMessages(locale), [locale]);

  useEffect(() => {
    function restoreLocale() {
      setLocale(localeFromSearch(location.search));
    }
    window.addEventListener("popstate", restoreLocale);
    return () => window.removeEventListener("popstate", restoreLocale);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = message("title");
  }, [locale, message]);

  function changeLocale(event) {
    const nextLocale = event.currentTarget.value;
    const url = new URL(location.href);
    url.searchParams.set("locale", nextLocale);
    history.pushState(history.state, "", url);
    setLocale(nextLocale);
  }

  function toggle(seat) {
    notify(null);
    if (seats.includes(seat)) select(seats.filter((id) => id !== seat));
    else if (seats.length < seatLimit) select([...seats, seat]);
    else notify({ key: "seatLimit" });
  }

  function preventComposingEnter(event) {
    if (event.key === "Enter" &&
        (composing.current.size || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) {
      event.preventDefault();
    }
  }

  function confirm(event) {
    event.preventDefault();
    if (composing.current.size || event.nativeEvent.isComposing) return;
    if (!seats.length) return notify({ key: "noSeats" });
    const data = new FormData(event.currentTarget);
    const passenger = data.get("passenger").trim();
    if (!validPassenger(passenger)) return notify({ key: "invalidPassenger" });
    if (!validPostal(data.get("postal"))) return notify({ key: "invalidPostal" });
    notify({ key: "confirmation", passenger });
  }

  function isolatedMessage(key, values) {
    return messageParts(key, values).map((part, index) => (
      index % 2 ? <bdi key={index}>{part}</bdi> : part
    ));
  }

  return (
    <>
      <header>
        <strong><span aria-hidden="true">≋ </span><bdi>{message("brand")}</bdi></strong>
        <span><bdi>{message("crossing")}</bdi></span>
        <div className="language">
          <label htmlFor="locale">{message("language")}</label>
          <select id="locale" value={locale} onChange={changeLocale}>
            {languageOptions.map(([tag, name]) => (
              <option key={tag} value={tag} lang={tag}>{name}</option>
            ))}
          </select>
        </div>
      </header>
      <h1>{message("heading")}</h1>
      <p id="route">{isolatedMessage("route", route)}</p>
      <time id="when" dateTime={departure}>
        {formatDeparture()}
      </time>
      <p id="bikes">{formatBikes(bikeLimit)}</p>
      <p id="lock">{message("lock")}</p>
      <div className="layout">
        <section aria-label={message("deck")}>
          <div className="boat">
            <p>{message("front")}</p>
            {deck.map((row) => (
              <div className="row" dir="ltr" key={row[0]}>
                {row.map((seat) => (
                  <button
                    type="button"
                    className="seat"
                    id={seat}
                    aria-label={message("seat", { seat })}
                    key={seat}
                    disabled={taken.has(seat)}
                    aria-pressed={seats.includes(seat)}
                    onClick={() => toggle(seat)}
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
          onChange={() => notify(null)}
          onCompositionStart={(event) => composing.current.add(event.target)}
          onCompositionEnd={(event) => composing.current.delete(event.target)}
          onKeyDown={preventComposingEnter}
        >
          <h2>{message("summary")}</h2>
          <p id="count">{formatCount(seats.length)}</p>
          <p id="selection">
            {seats.length ? <bdi dir="ltr">{formatSeats(seats)}</bdi> : message("emptySelection")}
          </p>
          <label htmlFor="passenger">{message("passengerLabel")}</label>
          <input
            id="passenger"
            name="passenger"
            placeholder={message("passengerHint")}
            autoComplete="off"
            dir="auto"
          />
          <label htmlFor="postal">{message("postalLabel")}</label>
          <input
            id="postal"
            name="postal"
            aria-describedby="postal-hint"
            autoComplete="off"
            dir="auto"
          />
          <small id="postal-hint">{message("postalHint")}</small>
          <div className="bill">
            <b>{message("total")}</b>
            <output id="total"><bdi>{formatTotal(seats.length)}</bdi></output>
          </div>
          <button type="submit" id="hold">{message("hold")}</button>
          <p role="status" id="status">
            {status?.key === "confirmation"
              ? isolatedMessage(status.key, {
                passenger: status.passenger,
                minutes: formatNumber(holdMinutes),
              })
              : status && message(status.key, { limit: formatNumber(seatLimit) })}
          </p>
          <small>{message("demo")}</small>
        </form>
      </div>
    </>
  );
}
createRoot(document.getElementById("root")).render(<Booking />);

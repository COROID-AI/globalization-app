import { useEffect, useMemo, useReducer, useState } from "react";
import { CATALOGS, SUPPORTED_LOCALES, createI18n, resolveLocale } from "./i18n.js";
import {
  BICYCLES_PER_SAILING,
  DECK,
  DEPARTURE,
  ROUTE,
  TAKEN,
  bookingReducer,
  createFormHandlers,
  initialBooking,
} from "./booking.js";

/** The booking page with its state: selected seats, status message and language. */
export function App({ initialLocale }) {
  const [locale, setLocale] = useState(() => resolveLocale(initialLocale));
  const [booking, dispatch] = useReducer(bookingReducer, initialBooking);
  const form = useMemo(() => createFormHandlers(dispatch), []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = createI18n(locale).t("document.title");
  }, [locale]);

  // Switch in place so selected seats, form input and the status message
  // carry over, and keep ?locale= in the address so a reload keeps the language.
  function switchLocale(event, next) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    const url = new URL(window.location.href);
    url.searchParams.set("locale", next);
    window.history.replaceState(window.history.state, "", url);
    setLocale(next);
  }

  return (
    <BookingView
      locale={locale}
      seats={booking.seats}
      status={booking.status}
      form={form}
      onToggleSeat={(seat) => dispatch({ type: "toggle", seat })}
      onSwitchLocale={switchLocale}
    />
  );
}

/** Renders one state of the booking page in one locale. */
export function BookingView({ locale, seats, status, form, onToggleSeat, onSwitchLocale }) {
  const i18n = createI18n(locale);
  const { t } = i18n;
  return (
    <>
      <nav className="languages" aria-labelledby="language-label">
        <span id="language-label">{t("language.label")}</span>
        <ul>
          {SUPPORTED_LOCALES.map((code) => (
            <li key={code}>
              <a
                href={"?locale=" + code}
                hrefLang={code}
                lang={code}
                aria-current={code === i18n.locale ? "page" : undefined}
                onClick={(event) => onSwitchLocale?.(event, code)}
              >
                {CATALOGS[code]["language.name"]}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <header>
        <strong translate="no">
          <span aria-hidden="true">≋</span> Northwake
        </strong>
        <span translate="no">{ROUTE.id}</span>
      </header>
      <h1>{t("heading")}</h1>
      <p id="route">
        <Message
          i18n={i18n}
          id="route"
          values={{ origin: ROUTE.origin, destination: ROUTE.destination }}
        />
      </p>
      <time id="when" dateTime={DEPARTURE}>
        {i18n.formatDateTime(DEPARTURE)}
      </time>
      <p id="bikes">{t("bikes.policy", { limit: BICYCLES_PER_SAILING })}</p>
      <p id="lock">{t("bikes.lock")}</p>
      <div className="layout">
        <section aria-label={t("deck.label")}>
          <div className="boat">
            <p>{t("deck.front")}</p>
            {DECK.map((row) => (
              <div className="row" key={row[0]}>
                {row.map((seat) => (
                  <button
                    type="button"
                    className="seat"
                    id={seat}
                    aria-label={t("seat.label", { seat })}
                    key={seat}
                    disabled={TAKEN.has(seat)}
                    aria-pressed={seats.includes(seat)}
                    onClick={() => onToggleSeat?.(seat)}
                    translate="no"
                  >
                    {seat}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <div className="legend">
            <span>{t("legend.available")}</span>
            <span>{t("legend.selected")}</span>
            <span>{t("legend.taken")}</span>
          </div>
        </section>
        <form {...form}>
          <h2>{t("summary.heading")}</h2>
          <p id="count">{t("summary.count", { count: seats.length })}</p>
          <p id="selection">{seats.length ? i18n.formatList(seats) : t("summary.empty")}</p>
          <label htmlFor="passenger">{t("passenger.label")}</label>
          <input
            id="passenger"
            name="passenger"
            placeholder={t("passenger.placeholder")}
            autoComplete="off"
          />
          <label htmlFor="postal">{t("postal.label")}</label>
          <input
            id="postal"
            name="postal"
            placeholder={t("postal.placeholder")}
            autoComplete="off"
          />
          <div className="bill">
            <b>{t("total.label")}</b>
            <output id="total">{i18n.formatTotal(seats.length)}</output>
          </div>
          <button id="hold">{t("hold.button")}</button>
          <p role="status" id="status">
            {status && <Message i18n={i18n} id={status.id} values={status.values} />}
          </p>
          <small>{t("disclaimer")}</small>
        </form>
      </div>
    </>
  );
}

/**
 * A translated sentence whose interpolated text (passenger names, port names)
 * sits in <bdi translate="no">: isolated from the surrounding text direction
 * and left alone by browser page translation.
 */
function Message({ i18n, id, values }) {
  return i18n.formatToParts(id, values).map((part, index) =>
    part.type === "argument" && typeof part.raw === "string" ? (
      <bdi key={index} translate="no">
        {part.value}
      </bdi>
    ) : (
      part.value
    ),
  );
}

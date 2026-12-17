import { useState } from "react";
import { createRoot } from "react-dom/client";
const deck = Array.from("ABCDEF", (row) => [1, 2, 3, 4].map((n) => row + n));
const taken = new Set(["A3", "B1", "D2", "D3", "F4"]);
function Booking() {
  const [seats, select] = useState([]);
  const [message, notify] = useState("");
  function toggle(seat) {
    notify("");
    if (seats.includes(seat)) select(seats.filter((id) => id !== seat));
    else if (seats.length < 6) select([...seats, seat]);
    else notify("You can reserve up to 6 seats.");
  }
  function confirm(e) {
    e.preventDefault();
    const data = new FormData(e.target);
    const name = data.get("passenger").trim();
    if (!seats.length) return notify("Select at least one seat.");
    if (!/^[A-Za-z .'-]+$/.test(name))
      return notify("Enter a valid passenger name.");
    if (!/^\d{5}$/.test(data.get("postal")))
      return notify("Enter a five-digit ZIP code.");
    notify("Thank you, " + name + ". Your seats are held for 10 minutes.");
  }
  return (
    <>
      <header>
        <strong>≋ Northwake</strong>
        <span>NW-204</span>
      </header>
      <h1>Choose your seats</h1>
      <p id="route">Harbor Point to Gull Island</p>
      <time id="when">
        {new Date("2027-03-28T15:30:00Z").toLocaleString("en-US", {
          timeZone: "America/New_York",
          dateStyle: "medium",
          timeStyle: "short",
        })}
      </time>
      <div className="layout">
        <section aria-label="Passenger deck">
          <div className="boat">
            <p>Front of ferry</p>
            {deck.map((row) => (
              <div className="row" key={row[0]}>
                {row.map((seat) => (
                  <button
                    type="button"
                    className="seat"
                    id={seat}
                    aria-label={"Seat " + seat}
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
            <span>Available</span>
            <span>Selected</span>
            <span>Taken</span>
          </div>
        </section>
        <form onSubmit={confirm} onChange={() => notify("")}>
          <h2>Trip summary</h2>
          <p id="count">
            {seats.length}
            {seats.length === 1 ? " seat" : " seats"}
          </p>
          <p id="selection">
            {seats.length ? seats.join(", ") : "No seats selected"}
          </p>
          <label htmlFor="passenger">Passenger name</label>
          <input
            id="passenger"
            name="passenger"
            placeholder="Full name"
            autoComplete="off"
          />
          <label htmlFor="postal">ZIP code</label>
          <input
            id="postal"
            name="postal"
            placeholder="Five digits"
            autoComplete="off"
          />
          <div className="bill">
            <b>Total</b>
            <output id="total">
              {"$" + (seats.length * 124.5).toFixed(2)}
            </output>
          </div>
          <button id="hold">Hold seats</button>
          <p role="status" id="status">
            {message}
          </p>
          <small>Demo only. No payment is taken.</small>
        </form>
      </div>
    </>
  );
}
createRoot(document.getElementById("root")).render(<Booking />);

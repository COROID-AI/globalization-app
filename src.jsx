import { createRoot } from "react-dom/client";
import { App } from "./app.jsx";

// ?locale=sv-SE or ?locale=ja-JP; anything else falls back to en-US.
const requested = new URLSearchParams(window.location.search).get("locale");
createRoot(document.getElementById("root")).render(<App initialLocale={requested} />);

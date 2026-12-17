(async () => {
  const assert = (condition, label) => {
    if (!condition) throw new Error(label);
  };
  const get = (selector) => document.querySelector(selector);
  const text = (selector) => get(selector).textContent.trim();
  const settle = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const click = async (selector) => {
    get(selector).click();
    await settle();
  };
  const fill = async (field, value) => {
    const input = get("#" + field);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await settle();
  };
  const selector = get("#locale");
  const language = document.documentElement;
  const direction = getComputedStyle(language).direction;
  const market = {
    "en-US": ["USD", 124.5, "America/New_York", "Anne-Marie O'Neil", "02108"],
    "sv-SE": ["SEK", 1290, "Europe/Stockholm", "Åsa Öberg", "114 55"],
    "ja-JP": ["JPY", 18900, "Asia/Tokyo", "山田 太郎", "100-0001"],
  };
  const options = Object.keys(market);
  const localeInUrl = () => new URL(location.href).searchParams.get("locale");
  const initialQuery = localeInUrl();
  const initial = options.includes(initialQuery) ? initialQuery : "en-US";
  const seats = Array.from("ABCDEF", (row) => [1, 2, 3, 4].map((n) => row + n)).flat();
  const taken = ["A3", "B1", "D2", "D3", "F4"];
  const firstSix = ["A1", "A2", "A4", "B2", "B3", "B4"];

  function verifyLayout() {
    const width = language.clientWidth;
    assert(language.scrollWidth <= width, "page has no horizontal overflow");
    const checked = ["#locale", ".boat", ".seat", "form", "input", "#hold", "#total", "#status", "#postal-hint"];
    for (const element of document.querySelectorAll(checked.join(","))) {
      const box = element.getBoundingClientRect();
      assert(box.width > 0 && box.left >= 0 && box.right <= width, "control stays inside the page");
      if (!(element instanceof HTMLInputElement)) {
        assert(element.scrollWidth <= element.clientWidth + 1, "content fits in its control: " + element.id);
      }
    }
    const status = get("#status");
    const box = status.getBoundingClientRect();
    assert(get("#hold").getBoundingClientRect().bottom <= box.top, "status starts after the hold button");
    assert(box.bottom <= status.nextElementSibling.getBoundingClientRect().top, "status leaves room for the demo notice");
    assert(get("#A1").getBoundingClientRect().left < get("#A4").getBoundingClientRect().left, "deck columns retain physical order");
  }

  function verifySelection(locale, selected) {
    const [currency, unitFare] = market[locale];
    const expected = new Intl.NumberFormat(locale, { style: "currency", currency }).format(selected.length * unitFare);
    const count = new Intl.NumberFormat(locale).format(selected.length);
    assert(text("#total") === expected, "fixed market total for " + locale);
    assert(text("#count").includes(count) && text("#count").length > count.length, "localized count");
    if (selected.length) {
      const expectedList = new Intl.ListFormat(locale, { type: "unit" }).format(selected);
      assert(text("#selection") === expectedList, "localized list of seat IDs");
    } else {
      assert(text("#selection").length > 0, "translated empty selection");
    }
    const pressed = seats.filter((id) => get("#" + id).getAttribute("aria-pressed") === "true");
    assert(pressed.join() === selected.join(), "pressed seats match the summary");
  }

  function verifyLocale(locale) {
    assert(language.lang === locale && selector.value === locale, "URL language and selector agree");
    assert(selector.labels.length === 1 && selector.labels[0].textContent.trim(), "selector has a label");
    assert(document.title.includes("Northwake") && document.title.length > 9, "localized title preserves brand");
    assert(text("header").includes("NW-204"), "crossing ID remains visible");
    assert(/Harbor Point.*Gull Island/.test(text("#route")), "route endpoints and order stay fixed");
    const [, , timeZone] = market[locale];
    const sailing = "2027-03-28T15:30:00Z";
    const expected = new Intl.DateTimeFormat(locale, { timeZone, dateStyle: "medium", timeStyle: "short" }).format(new Date(sailing));
    assert(text("#when") === expected && get("#when").dateTime === sailing, "localized sailing time for " + locale);
    assert(get("#bikes").nextElementSibling === get("#lock") && text("#lock"), "separate lock note follows the bicycle policy");
    if (locale === "en-US") {
      assert(text("#bikes") === "Each sailing allows up to 1 bicycle. Advance reservation is required.", "complete English bicycle policy");
      assert(text("#lock") === "Bring your own lock.", "English lock note");
    }
    assert(get("#A1").getAttribute("aria-label").includes("A1"), "seat has a named accessible label");
    assert(get("section").getAttribute("aria-label"), "deck has an accessible label");
    assert(get("#passenger").placeholder, "localized passenger placeholder");
    assert(get("#passenger").labels.length === 1 && get("#postal").labels.length === 1, "form fields have labels");
    for (const [, , , , code] of Object.values(market)) {
      assert(text("#postal-hint").includes(code), "all accepted postal examples are visible");
    }
    assert(get("#postal").getAttribute("aria-describedby") === "postal-hint", "postal hint is associated");
    assert(get("#status").getAttribute("role") === "status", "status remains live");
  }

  async function switchTo(locale) {
    selector.value = locale;
    selector.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    assert(localeInUrl() === locale, "switch updates the URL");
    verifyLocale(locale);
  }

  async function traverse(method, expected) {
    const navigated = new Promise((resolve) => addEventListener("popstate", resolve, { once: true }));
    history[method]();
    await navigated;
    await settle();
    assert(localeInUrl() === expected, "history restored the locale query");
    verifyLocale(expected);
  }

  assert(selector instanceof HTMLSelectElement, "native language select is present");
  assert(Array.from(selector.options, (option) => option.value).join() === options.join(), "three ordered locale options");
  assert(get("#passenger").name === "passenger" && get("#postal").name === "postal", "field names stay stable");
  assert(Array.from(document.querySelectorAll(".seat"), (seat) => seat.id).join() === seats.join(), "seat IDs and order are stable");
  assert(seats.filter((id) => get("#" + id).disabled).join() === taken.join(), "only unavailable seats are disabled");
  verifyLocale(initial);
  verifySelection(initial, []);

  const localeCopy = [];
  for (const locale of options) {
    if (localeInUrl() !== locale) await switchTo(locale);
    verifySelection(locale, []);
    await click("#hold");
    const noSeats = text("#status");
    await click("#A1");
    assert(!text("#status"), "seat selection clears an error");
    verifySelection(locale, ["A1"]);

    await click("#hold");
    const missingName = text("#status");
    await fill("passenger", "A1");
    assert(!text("#status"), "input edits clear an error");
    await click("#hold");
    assert(text("#status") === missingName, "empty and invalid names use the name error");

    const [, , , passenger, postal] = market[locale];
    await fill("passenger", passenger);
    await fill("postal", "invalid");
    await click("#hold");
    const invalidPostal = text("#status");
    assert(new Set([noSeats, missingName, invalidPostal]).size === 3 && noSeats && missingName && invalidPostal, "distinct validation messages");
    verifyLayout();
    await fill("postal", postal);

    for (const id of ["passenger", "postal"]) {
      const input = get("#" + id);
      input.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
      const enter = new KeyboardEvent("keydown", { key: "Enter", cancelable: true, bubbles: true, isComposing: true });
      assert(!input.dispatchEvent(enter), "IME Enter is canceled on " + id);
      get("form").requestSubmit();
      await settle();
      assert(!text("#status"), "IME submit cannot confirm on " + id);
      input.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
      const nativeEnter = new KeyboardEvent("keydown", { key: "Enter", cancelable: true, bubbles: true, isComposing: true });
      assert(!input.dispatchEvent(nativeEnter), "native composing Enter is canceled on " + id);
    }
    await click("#hold");
    assert(text("#status").includes(passenger) && text("#status").includes("10"), "deliberate submit confirms the ten-minute hold");
    assert(!/[{}]/.test(text("#status")), "confirmation interpolates all named arguments");

    localeCopy.push([
      document.title, text("h1"), selector.labels[0].textContent, get("#A1").getAttribute("aria-label"),
      text("label[for=passenger]"), get("#passenger").placeholder, noSeats, missingName, invalidPostal,
    ]);
    await click("#A1");
    assert(!text("#status"), "deselection clears the confirmation");
    verifySelection(locale, []);
    await fill("passenger", "");
    await fill("postal", "");
  }
  for (const [index] of localeCopy[0].entries()) {
    assert(new Set(localeCopy.map((copy) => copy[index])).size === 3, "displayed copy changes in each language");
  }

  await switchTo("en-US");
  await click("#A1");
  await click("#A2");
  verifySelection("en-US", firstSix.slice(0, 2));
  for (const id of firstSix.slice(2)) await click("#" + id);
  verifySelection("en-US", firstSix);
  await click("#C1");
  const limit = text("#status");
  assert(limit.includes("6"), "seventh-seat attempt shows the six-seat limit");
  verifySelection("en-US", firstSix);
  await switchTo("sv-SE");
  assert(text("#status") !== limit && text("#status").includes("6"), "seat limit translates while displayed");
  verifySelection("sv-SE", firstSix);
  await click("#B4");
  verifySelection("sv-SE", firstSix.slice(0, 5));
  assert(!text("#status"), "changing seats clears the seat limit");
  await click("#B4");

  const longName = "ليلى " + "山田太郎".repeat(36);
  await fill("passenger", longName);
  await fill("postal", "100-0001");
  await click("#hold");
  const confirmation = text("#status");
  verifyLayout();
  await switchTo("ja-JP");
  assert(text("#status") !== confirmation && text("#status").includes(longName), "displayed confirmation translates");
  verifyLayout();
  await traverse("back", "sv-SE");
  assert(text("#status") === confirmation, "back localizes the existing confirmation");
  await traverse("forward", "ja-JP");
  assert(get("#passenger").value === longName && get("#postal").value === "100-0001", "switching and history preserve the form");
  assert(get("#status bdi").textContent === longName, "passenger is isolated and rendered as text");
  assert(!decodeURIComponent(location.href).includes(longName), "form data stays out of the URL");
  await switchTo("en-US");
  verifyLayout();
  await switchTo(initial);
  verifySelection(initial, firstSix);

  verifyLayout();
  if (direction === "rtl") {
    assert(getComputedStyle(get("form")).direction === "rtl", "the form flows right to left");
    assert(getComputedStyle(get("#status bdi")).direction === "rtl", "the Arabic name retains its direction");
  }
  const resources = performance.getEntriesByType("resource").map((entry) => new URL(entry.name));
  const staticPaths = ["/style.css", "/dist/app.js", "/favicon.ico"];
  assert(resources.every((url) => url.origin === location.origin && staticPaths.includes(url.pathname) && !url.search), "only static assets are requested");

  return { initial, direction, width: language.clientWidth, scrollWidth: language.scrollWidth, seats: firstSix.length, statusHeight: get("#status").offsetHeight };
})()

window.hideSiteLoading?.();
const FORMSPREE = "https://script.google.com/macros/s/AKfycbwzaDoA3va_RrSkS7fFFY6pS6FYCy3zAt-LxdT-ZeNpnN5CBbGem87uxOGSiBrBfptp/exec";
const WHATSAPP = "https://wa.me/27812890605";

// Prices, services and pictures come from window.SITE. loader.js sets it from Firebase, or from the built-in defaults.
const SITE = window.SITE;
const DELIVERIES = [
  { id: "collect", label: "Collect in person", price: 0 },
  { id: "pep-slow", label: "PEP · 7–9 business days", price: 60, paxi: true },
  { id: "pep-fast", label: "PEP · 3–5 business days", price: 130, paxi: true },
  { id: "driver", label: "Uber / Bolt", price: 0, driver: true },
];
const SERVICES = [
  ...SITE.services.cards
    .filter((card) => card.bookable)
    .flatMap((card) => card.rows.map((row) => card.title + " – " + row.label + " (R" + row.price + ")")),
  "Other / Custom",
];
const SLOTS = ["08:00", "11:00", "14:00", "17:00"];

const CHEVRON = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4 text-rose" data-chevron aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`;
const CHEV_L = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>`;
const CHEV_R = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>`;

const pickers = {};
// Bag icon shown on the cart buttons once a design or appointment is in the cart.
const CART_ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0;"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`;
let cart = loadCart();
let orderMode = null;

function rands(amount) {
  return "R" + amount;
}



function show(el, on) {
  if (!el) return;
  el.hidden = !on;
}

// Short message in the site's style, in place of the phone's pop-up. It hides itself after a few seconds.
let noteTimer = null;
function showNote(text) {
  let note = document.getElementById("siteNote");
  if (!note) {
    note = document.createElement("div");
    note.id = "siteNote";
    note.setAttribute("role", "status");
    note.style.cssText =
      "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:80;width:max-content;max-width:calc(100vw - 32px);box-sizing:border-box;padding:14px 20px;border-radius:16px;background:#fff;color:#8a2a3d;box-shadow:0 10px 30px rgba(0,0,0,.18);font-size:15px;line-height:1.4;text-align:center;";
    document.body.appendChild(note);
  }
  note.textContent = text;
  note.hidden = false;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { note.hidden = true; }, 4000);
}

function showPage(id) {
  if (id === "reviews") loadReviews();
  ["home", "gallery", "appointments", "pressons", "cart", "terms", "contact", "rate", "reviews"].forEach((page) => {
    show(document.getElementById("page-" + page), page === id);
  });
  document.querySelectorAll(".nav-btn").forEach((button) => {
    const active = button.dataset.go === id;
    button.className =
      "nav-btn inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium " +
      (active ? "bg-mist text-wine" : "text-ink hover:bg-mist hover:text-wine");
  });
  window.scrollTo(0, 0);
}

document.querySelectorAll("[data-go]").forEach((button) => {
  button.addEventListener("click", () => showPage(button.dataset.go));
});

// Hides the cards whose name does not match the search text. The own-design card has no name, so it always stays.
function filterCards(grid, input, noResults) {
  const query = input.value.trim().toLowerCase();
  let shown = 0;
  [...grid.children].forEach((card) => {
    // The own-design card is not a design, so it is hidden while a name is being searched.
    if ("own" in card.dataset) {
      card.style.display = query === "" ? "" : "none";
      return;
    }
    if (!("name" in card.dataset)) return;
    const match = card.dataset.name.includes(query);
    card.style.display = match ? "" : "none";
    if (match) shown += 1;
  });
  show(noResults, query !== "" && shown === 0);
}

document.getElementById("pressSearch").addEventListener("input", () =>
  filterCards(document.getElementById("pressGrid"), document.getElementById("pressSearch"), document.getElementById("pressNoResults")));

// What the Gallery button does for a picture: "get" (press-on order), "book" (Book Appointment) or "hidden" (not on the Gallery).
// A picture with no choice shows Get when it is a press-on picture, and is not on the Gallery otherwise.
function galleryChoice(item) {
  if (item.galleryButton === "get" || item.galleryButton === "book") return item.galleryButton;
  // A picture used on a service comes from Appointments, so it books.
  if (SITE.services.cards.some((card) => card.image && card.image === item.src)) return "book";
  // Every picture is on the Gallery. Without a choice it opens the press-on order.
  return "get";
}

// The Gallery pictures, one card each, with the button each one shows.
const galleryPictures = SITE.gallery
  .filter((item) => galleryChoice(item) !== "hidden")
  .map((item) => ({ src: item.src, title: item.title || "", item, button: galleryChoice(item) }));

const galleryGrid = document.getElementById("galleryGrid");
// Every Gallery picture has an Add to cart button. Press-on pictures add a press-on order,
// service pictures add an appointment.
galleryPictures.forEach((picture) => {
  galleryGrid.appendChild(
    buildDesignCard({
      src: picture.src,
      title: picture.title,
      item: picture.item,
      addable: true,
      kind: picture.button === "book" ? "appointment" : "press-on",
      onOpen: () => openGalleryPicture(picture),
      imgClass: "h-56 w-full object-cover",
    })
  );
});


// Tapping a Gallery picture. "get" pictures open the same popup as Press-Ons, with Get.
// "book" pictures open a popup with Book Appointment, which goes to the booking page.
function openGalleryPicture(picture) {
  if (picture.button === "get") {
    openPressPreview(picture.item);
    return;
  }
  previewDesign = picture.item;
  previewMode = "book";
  document.getElementById("pressLightImg").src = picture.src;
  document.getElementById("pressLightImg").alt = picture.title;
  document.getElementById("pressLightName").textContent = picture.title;
  document.getElementById("pressLightPrice").textContent = "";
  document.getElementById("pressLightText").textContent = picture.item.description || "";
  document.getElementById("pressGet").textContent = "Book Appointment";
  document.getElementById("pressLightNote").textContent = "Custom press-on: we confirm the price with you on WhatsApp.";
  document.getElementById("pressLightNote").style.display = "";
  document.getElementById("pressCustom").style.display = "";
  // Service pictures show the ratings of their service.
  const card = SITE.services.cards.find((c) => c.image && c.image === picture.src);
  show(document.getElementById("commentsBox"), false);
  showGalleryRatings(card ? card.title : "");
  show(document.getElementById("pressLightbox"), true);
  document.body.style.overflow = "hidden";
}

// Picture popup used by the Gallery. The page behind it cannot scroll until Close is pressed,
// and only the Close button closes it.
function openLightbox(src, alt, title, text) {
  document.getElementById("lightImg").src = src;
  document.getElementById("lightImg").alt = alt;
  document.getElementById("lightPrice").textContent = title;
  document.getElementById("lightText").textContent = text;
  show(document.getElementById("lightbox"), true);
  document.body.style.overflow = "hidden";
}

function closeLightbox() {
  show(document.getElementById("lightbox"), false);
  document.body.style.overflow = "";
}

document.getElementById("lightClose").addEventListener("click", closeLightbox);
document.getElementById("lightbox").addEventListener("wheel", (event) => event.preventDefault(), { passive: false });
document.getElementById("lightbox").addEventListener("touchmove", (event) => event.preventDefault(), { passive: false });

function mountPicker(name, placeholder, options) {
  const root = document.querySelector('[data-picker="' + name + '"]');
  const state = { value: "", options, placeholder, open: false, locked: false };
  pickers[name] = state;
  root.innerHTML =
    '<span class="sr-only"></span>' +
    '<button type="button" data-btn class="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-line bg-field px-4 py-3 text-left text-base" aria-haspopup="listbox" aria-expanded="false">' +
    '<span data-label class="text-muted"></span>' +
    '<span class="flex items-center gap-2"><span data-hint class="font-semibold text-wine" hidden></span>' +
    CHEVRON +
    "</span></button>" +
    '<ul data-list role="listbox" class="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-2xl border border-line bg-paper py-1 shadow-lg" hidden></ul>';
  root.querySelector(".sr-only").textContent = placeholder;
  const label = root.querySelector("[data-label]");
  label.textContent = placeholder;
  const list = root.querySelector("[data-list]");
  const btn = root.querySelector("[data-btn]");
  const hint = root.querySelector("[data-hint]");
  const chevron = root.querySelector("[data-chevron]");

  function paint() {
    const current = state.options.find((option) => option.value === state.value);
    label.textContent = current ? current.label : state.placeholder;
    label.className = current ? "text-ink" : "text-muted";
    if (current && current.hint) {
      hint.hidden = false;
      hint.textContent = current.hint;
    } else {
      hint.hidden = true;
      hint.textContent = "";
    }
    btn.className =
      "flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border bg-field px-4 py-3 text-left text-base " +
      (state.open ? "border-rose bg-paper ring-4 ring-rose/25" : "border-line");
    btn.setAttribute("aria-expanded", state.open ? "true" : "false");
    btn.disabled = state.locked;
    btn.style.cursor = state.locked ? "default" : "";
    chevron.classList.toggle("rotate-180", state.open);
    list.hidden = !state.open;
    list.innerHTML = "";
    state.options.forEach((option) => {
      const li = document.createElement("li");
      const optionBtn = document.createElement("button");
      optionBtn.type = "button";
      optionBtn.setAttribute("role", "option");
      const selected = option.value === state.value;
      optionBtn.setAttribute("aria-selected", selected ? "true" : "false");
      optionBtn.className =
        "flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left text-base " +
        (selected ? "bg-mist text-wine" : "text-ink hover:bg-blush hover:text-wine");
      optionBtn.innerHTML = "<span></span>" + (option.hint ? '<span class="font-semibold text-wine"></span>' : "");
      optionBtn.querySelector("span").textContent = option.label;
      if (option.hint) optionBtn.querySelectorAll("span")[1].textContent = option.hint;
      optionBtn.addEventListener("click", () => {
        state.value = option.value;
        state.open = false;
        paint();
        root.dispatchEvent(new Event("pick"));
      });
      li.appendChild(optionBtn);
      list.appendChild(li);
    });
  }

  btn.addEventListener("click", () => {
    if (state.locked) return;
    state.open = !state.open;
    paint();
  });
  document.addEventListener("mousedown", (event) => {
    if (!root.contains(event.target) && state.open) {
      state.open = false;
      paint();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.open) {
      state.open = false;
      paint();
    }
  });
  // A locked picker shows its value but the customer cannot open it to change it.
  state.setLocked = (locked) => {
    state.locked = locked;
    if (locked) state.open = false;
    paint();
  };
  state.refresh = (nextOptions) => {
    state.options = nextOptions;
    paint();
  };
  paint();
  return state;
}

mountPicker(
  "apptService",
  "Select a service",
  SERVICES.map((item) => ({ value: item, label: item })),
);

mountPicker(
  "orderDelivery",
  "How should we get them to you?",
  DELIVERIES.map((item) => ({
    value: item.id,
    label: item.label,
    hint: item.driver ? "You pay" : item.price === 0 ? "Free" : rands(item.price),
  })),
);

document.querySelector('[data-picker="orderDelivery"]').addEventListener("pick", renderQuote);

function digitsOnly(id) {
  const input = document.getElementById(id);
  input.addEventListener("input", () => {
    input.value = input.value.replace(/\D/g, "").slice(0, 10);
  });
}
digitsOnly("apptPhone");
digitsOnly("orderPhone");

function fileName(inputId, spanId) {
  document.getElementById(inputId).addEventListener("change", (event) => {
    const files = event.target.files;
    const span = document.getElementById(spanId);
    if (!files || files.length === 0) span.textContent = "No file chosen";
    else if (files.length === 1) span.textContent = files[0].name;
    else span.textContent = files.length + " files selected";
  });
}
fileName("handFiles", "handName");
fileName("thumbFiles", "thumbName");

const appt = { month: new Date(), date: "", time: "", booked: {} };

function bookedSlots() {
  try {
    return JSON.parse(localStorage.getItem("bookedSlots") || "{}");
  } catch {
    return {};
  }
}

document.getElementById("toDate").addEventListener("click", () => {
  const name = document.getElementById("apptName").value.trim();
  const phone = document.getElementById("apptPhone").value.trim();
  const service = pickers.apptService.value;
  const error = document.getElementById("apptError");
  const customGiven = document.getElementById("apptCustomDesc").value.trim() !== "" || document.getElementById("apptCustomPhoto").files.length > 0;
  if (service === "Other / Custom" && !customGiven) {
    error.textContent = "Please describe it or add a picture";
    error.hidden = false;
    return;
  }
  if (!name || !phone || !service) {
    error.textContent = "Please fill out all required fields";
    error.hidden = false;
    return;
  }
  if (!/^\d{10}$/.test(phone)) {
    error.textContent = "Please enter a valid 10-digit WhatsApp number";
    error.hidden = false;
    return;
  }
  error.hidden = true;
  appt.booked = bookedSlots();
  show(document.getElementById("apptStep1"), false);
  show(document.getElementById("apptStep2"), true);
  renderCalendar();
  document.getElementById("calendar").scrollIntoView({ block: "start" });
});

document.getElementById("backDetails").addEventListener("click", () => {
  show(document.getElementById("apptStep2"), false);
  show(document.getElementById("apptStep1"), true);
});

// Returns the slots on a given day that are not booked and have not started yet.
function freeSlots(iso) {
  const taken = appt.booked[iso] || [];
  const now = new Date();
  return SLOTS.filter((slot) => {
    if (taken.includes(slot)) return false;
    const [hour, minute] = slot.split(":").map(Number);
    const start = new Date(iso + "T00:00:00");
    start.setHours(hour, minute, 0, 0);
    return start > now;
  });
}

function renderCalendar() {
  const year = appt.month.getFullYear();
  const month = appt.month.getMonth();
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = [];
  let open = 0;
  for (let day = 1; day <= last.getDate(); day += 1) {
    const current = new Date(year, month, day);
    const iso = year + "-" + String(month + 1).padStart(2, "0") + "-" + String(day).padStart(2, "0");
    let reason = "";
    if (current < today) reason = "past";
    else if (current.getDay() === 0) reason = "sunday";
    else if (freeSlots(iso).length === 0) reason = "full";
    if (!reason) open += 1;
    days.push({ day, iso, reason });
  }
  const hint =
    open === 0
      ? "Nothing left to book in this month. Tap the arrow on the right for the next month."
      : open < 4
        ? "Only " + (open === 1 ? "one day is" : open + " days are") + " still open. Faded days have passed. Tap the right arrow for more dates."
        : "";
  const box = document.getElementById("calendar");
  box.innerHTML =
    '<div class="mb-3 flex items-center justify-between gap-2">' +
    '<button type="button" id="prevMonth" aria-label="Previous month" class="grid size-11 shrink-0 place-items-center rounded-full text-wine hover:bg-mist">' +
    CHEV_L +
    "</button>" +
    '<strong class="text-center">' +
    appt.month.toLocaleString("en-ZA", { month: "long" }) +
    " " +
    year +
    "</strong>" +
    '<button type="button" id="nextMonth" aria-label="Next month" class="grid size-11 shrink-0 place-items-center rounded-full bg-mist text-wine hover:bg-rose/30">' +
    CHEV_R +
    "</button></div>" +
    (hint ? '<p class="mb-3 rounded-xl bg-mist px-3 py-2 text-center text-sm text-wine">' + hint + "</p>" : "") +
    '<div class="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-muted">' +
    ["S", "M", "T", "W", "T", "F", "S"].map((label) => '<div class="py-1">' + label + "</div>").join("") +
    '</div><div class="grid grid-cols-7 gap-1" id="dayCells"></div>' +
    '<p class="mt-3 text-center text-xs text-muted">Faded days have passed, are Sundays or are fully booked. Open days have a box.</p>' +
    '<p id="dayHint" class="mt-2 text-center text-sm font-medium text-wine" hidden></p>';

  const cells = document.getElementById("dayCells");
  for (let i = 0; i < first.getDay(); i += 1) {
    const blank = document.createElement("div");
    cells.appendChild(blank);
  }
  days.forEach((item) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = String(item.day);
    if (item.reason) button.setAttribute("aria-disabled", "true");
    button.className =
      "grid aspect-square place-items-center rounded-xl text-sm font-medium " +
      (item.reason ? "text-rose/40" : item.iso === appt.date ? "bg-wine text-paper" : "border border-line bg-paper text-ink");
    button.addEventListener("click", () => {
      const dayHint = document.getElementById("dayHint");
      if (item.reason === "sunday") {
        dayHint.hidden = false;
        dayHint.textContent = "Sundays are closed. Please pick another day.";
        return;
      }
      if (item.reason === "past") {
        dayHint.hidden = false;
        dayHint.textContent = "That day has already passed. Pick today or a later date.";
        return;
      }
      if (item.reason === "full") {
        dayHint.hidden = false;
        dayHint.textContent = "That day is fully booked. Please pick another day.";
        return;
      }
      appt.date = item.iso;
      appt.time = "";
      renderCalendar();
      renderTimes();
    });
    cells.appendChild(button);
  });
  document.getElementById("prevMonth").addEventListener("click", () => {
    appt.month = new Date(year, month - 1, 1);
    renderCalendar();
  });
  document.getElementById("nextMonth").addEventListener("click", () => {
    appt.month = new Date(year, month + 1, 1);
    renderCalendar();
  });
}

function renderTimes() {
  const box = document.getElementById("timeBox");
  box.hidden = false;
  const open = freeSlots(appt.date);
  if (open.length === 0) {
    box.innerHTML = '<p class="text-center text-sm text-muted">No times left on this day</p>';
  } else {
    box.innerHTML = '<p class="mb-2 text-center font-semibold">Available times</p><div class="flex flex-wrap justify-center gap-2" id="timeRow"></div>';
    const row = document.getElementById("timeRow");
    open.forEach((slot) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = slot;
      button.className =
        "min-h-11 min-w-24 rounded-xl border px-4 font-medium " +
        (slot === appt.time ? "border-wine bg-wine text-paper" : "border-line bg-paper text-ink");
      button.addEventListener("click", () => {
        appt.time = slot;
        renderTimes();
      });
      row.appendChild(button);
    });
  }
  const send = document.getElementById("sendAppt");
  send.hidden = !appt.time;
}

document.getElementById("sendAppt").addEventListener("click", async () => {
  const button = document.getElementById("sendAppt");
  button.disabled = true;
  button.textContent = "Sending...";
  const error = document.getElementById("apptError2");
  error.hidden = true;
  const body = new FormData();
  // The subject shows the name and service, so the email is recognisable in the inbox.
  const apptSubject = "Appointment: " + document.getElementById("apptName").value.trim() + " – " + pickers.apptService.value;
  body.set("_subject", apptSubject);
  body.set("subject", apptSubject);
  body.set("Name", document.getElementById("apptName").value.trim());
  body.set("WhatsApp", document.getElementById("apptPhone").value.trim());
  body.set("Service", pickers.apptService.value);
  const apptNotes = document.getElementById("apptNotes").value.trim();
  if (apptNotes) body.set("Notes", apptNotes);
  body.set("Date", appt.date);
  body.set("Time", appt.time);
  try {
    const describe = document.getElementById("apptCustomDesc").value.trim();
    if (describe) body.set("Describe it", describe);
    const customFile = document.getElementById("apptCustomPhoto").files[0];
    const customLink = customFile ? await uploadPhoto(customFile) : "";
    if (customLink) body.set("Picture for custom request", customLink);
    // The email is sent before the booking is saved, so a problem saving never stops the appointment email.
    const bookingRef = DB.doc(DB.collection(DB.db, "bookings"));
    const group = pickers.apptService.value.split("\u2013")[0].trim();
    const rateCode = await newRateCode();
    // No web link in the email (spam filters flag links). The customer types this code on the Rate service page.
    body.set("Rating code (Rate service page)", rateCode);
    body.set("Rating service", group);
    const response = await fetch(FORMSPREE, { method: "POST", body, headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("Failed");
    try {
      await DB.setDoc(bookingRef, {
        name: document.getElementById("apptName").value.trim(),
        phone: document.getElementById("apptPhone").value.trim(),
        service: pickers.apptService.value,
        group,
        notes: apptNotes,
        date: appt.date,
        time: appt.time,
        appointmentAt: new Date(appt.date + "T" + appt.time + ":00"),
        rateCode,
        status: "booked",
        createdAt: DB.serverTimestamp(),
      });
      await DB.setDoc(DB.doc(DB.db, "rateTokens", rateCode), {
        name: document.getElementById("apptName").value.trim(),
        group,
        custom: Boolean(customLink || describe),
        picture: customLink,
      });
    } catch (saveError) {
      console.error("Booking could not be saved for ratings:", saveError);
    }
    const saved = bookedSlots();
    const taken = saved[appt.date] || [];
    if (!taken.includes(appt.time)) saved[appt.date] = taken.concat(appt.time);
    localStorage.setItem("bookedSlots", JSON.stringify(saved));
    show(document.getElementById("apptForm"), false);
    show(document.getElementById("apptDone"), true);
  } catch {
    error.textContent = "Something went wrong. Please try again or contact us on WhatsApp.";
    error.hidden = false;
  } finally {
    button.disabled = false;
    button.textContent = "Request Appointment";
  }
});

// "Other / Custom" asks for a description.
// Other / Custom uses the description instead, so Additional Notes is hidden (and cleared) for it.
function showCustomFields(custom) {
  show(document.getElementById("apptCustom"), custom);
  show(document.getElementById("apptNotesBox"), !custom);
  if (custom) document.getElementById("apptNotes").value = "";
}

document.querySelector('[data-picker="apptService"]').addEventListener("pick", () => {
  showCustomFields(pickers.apptService.value === "Other / Custom");
});

// Picture for "Other / Custom": a button, then a small preview of the chosen picture.
document.getElementById("apptCustomPick").addEventListener("click", () => document.getElementById("apptCustomPhoto").click());
document.getElementById("apptCustomPhoto").addEventListener("change", () => {
  const file = document.getElementById("apptCustomPhoto").files[0];
  const preview = document.getElementById("apptCustomPreview");
  if (preview.src.startsWith("blob:")) URL.revokeObjectURL(preview.src);
  preview.src = file ? URL.createObjectURL(file) : "";
  preview.hidden = !file;
  document.getElementById("apptCustomPickText").textContent = file ? "Your picture" : "Have a picture in mind? Tap to add it";
  document.getElementById("apptCustomChange").hidden = !file;
  document.getElementById("apptCustomIcon").hidden = Boolean(file);
});

document.getElementById("bookAnother").addEventListener("click", () => {
  document.getElementById("apptName").value = "";
  document.getElementById("apptPhone").value = "";
  document.getElementById("apptNotes").value = "";
  document.getElementById("apptCustomDesc").value = "";
  document.getElementById("apptCustomPhoto").value = "";
  document.getElementById("apptCustomPhoto").dispatchEvent(new Event("change"));
  showCustomFields(false);
  pickers.apptService.value = "";
  pickers.apptService.refresh(pickers.apptService.options);
  appt.date = "";
  appt.time = "";
  show(document.getElementById("apptDone"), false);
  show(document.getElementById("apptForm"), true);
  show(document.getElementById("apptStep2"), false);
  show(document.getElementById("apptStep1"), true);
  show(document.getElementById("timeBox"), false);
  show(document.getElementById("sendAppt"), false);
  showPage("home");
});

let threeD = false;
document.getElementById("threeD").addEventListener("click", () => {
  threeD = !threeD;
  const button = document.getElementById("threeD");
  button.setAttribute("aria-pressed", threeD ? "true" : "false");
  button.className =
    "mb-5 flex min-h-12 w-full items-center justify-between rounded-2xl border px-4 text-left " +
    (threeD ? "border-wine bg-mist" : "border-line bg-field");
  renderQuote();
});

// The designs in this order and their prices. In cart mode these are the cart's designs. An own design has no price here.
function orderItems() {
  if (orderMode === "cart") return cart.map((entry) => ({ title: entry.title, price: entry.price, group: entry.group || entry.title, src: entry.src, custom: Boolean(entry.custom) }));
  return [{ title: "Your own design", price: null }];
}

function currentQuote() {
  const deliveryId = pickers.orderDelivery.value;
  const delivery = DELIVERIES.find((item) => item.id === deliveryId);
  const shipping = delivery ? delivery.price : 0;
  const items = orderItems();
  const set = items.every((item) => item.price != null) ? items.reduce((sum, item) => sum + item.price, 0) : null;
  const extra = threeD ? 20 * items.length : 0;
  return {
    items,
    set,
    extra,
    shipping,
    deliveryLabel: delivery ? delivery.label : "",
    deliveryText: delivery ? deliveryPriceText(delivery) : "",
    total: set == null ? null : set + extra + shipping,
    ready: Boolean(delivery),
  };
}

// The design rows and any 3D details, for the form and the total sheet.
function quoteLines(quote) {
  const lines = quote.items.map((item) => row(item.title, item.price == null ? "" : rands(item.price))).join("");
  return lines + (quote.extra ? row(quote.items.length > 1 ? "3D details (R20 each)" : "3D details", rands(quote.extra)) : "");
}

function row(label, value) {
  return '<div class="flex justify-between gap-4 py-1"><span>' + label + '</span><span class="font-medium">' + value + "</span></div>";
}

function renderQuote() {
  const quote = currentQuote();
  const box = document.getElementById("quoteBox");
  document.getElementById("quoteWait").hidden = true;
  box.hidden = false;
  box.innerHTML =
    quoteLines(quote) +
    (quote.ready
      ? row(quote.deliveryLabel, quote.deliveryText)
      : '<p class="text-muted">Choose collection or delivery to finish the total.</p>') +
    (quote.total == null
      ? ""
      : '<div class="mt-2 flex justify-between border-t border-rose/40 pt-2 font-semibold"><span>Total</span><span class="text-wine">' +
        rands(quote.total) +
        "</span></div>");
}

// Order form steps. The customer fills in one step at a time, then presses Checkout to see the total.
const ORDER_STEPS = 5;
const ORDER_TITLES = ["Your details", "3D details", "Collection or delivery", "Sizing photos", "Notes"];
let orderStep = 1;
let paxiView = false;

// Returns a message if the current step is not finished, or "" if the customer can move on.
function orderStepProblem(step) {
  if (step === 1) {
    const name = document.getElementById("orderName").value.trim();
    const phone = document.getElementById("orderPhone").value.trim();
    if (!name || !phone) return "Please add your name and WhatsApp number";
    if (!/^\d{10}$/.test(phone)) return "Please enter a valid 10-digit WhatsApp number";
  }
  if (step === 3 && !pickers.orderDelivery.value) return "Please choose collection or delivery";
  if (step === 3 && paxiView) {
    if (!document.getElementById("paxiPoint").value.trim()) return "Please enter the PAXI point name";
    if (document.getElementById("paxiStreet").value.trim().length < 3) return "Please enter the street address of the PAXI point";
    if (document.getElementById("paxiTown").value.trim().length < 2) return "Please enter the suburb or town of the PAXI point";
    const code = document.getElementById("paxiCode").value.trim();
    if (code && !/^\d{4}$/.test(code)) return "The postal code must be 4 digits";
  }
  if (step === 4) {
    if (!document.getElementById("handFiles").files.length) return "Please add your hand sizing photo. Press-on orders need it.";
    if (!document.getElementById("thumbFiles").files.length) return "Please add your thumb sizing photo. Press-on orders need it.";
  }
  return "";
}

function showOrderStep(step) {
  orderStep = step;
  document.querySelectorAll("[data-ostep]").forEach((el) => show(el, Number(el.dataset.ostep) === step));
  document.getElementById("orderStepLabel").textContent = "Step " + step + " of " + ORDER_STEPS;
  document.getElementById("orderTitle").textContent = ORDER_TITLES[step - 1];
  document.getElementById("orderNext").textContent = step === ORDER_STEPS ? "Checkout" : "Next";
  show(document.getElementById("orderError"), false);
  // Step 3 always starts on the delivery choice. The PAXI address view only opens for PEP.
  if (step === 3) showDeliveryView(false);
  else paxiView = false;
  window.scrollTo(0, 0);
}

// Step 3 has two views: the delivery choice, and the PAXI address for PEP. Both stay on step 3.
function showDeliveryView(paxi) {
  paxiView = paxi;
  show(document.getElementById("deliveryChoose"), !paxi);
  show(document.getElementById("paxiBox"), paxi);
  document.getElementById("orderTitle").textContent = paxi ? "Your PAXI address" : ORDER_TITLES[2];
  show(document.getElementById("orderError"), false);
  window.scrollTo(0, 0);
}

// True when the chosen delivery is PEP, which needs a PAXI address.
function needsPaxi() {
  const delivery = DELIVERIES.find((item) => item.id === pickers.orderDelivery.value);
  return Boolean(delivery && delivery.paxi);
}

// What the customer sees for the delivery cost: Free, the price, or You pay (Uber / Bolt).
function deliveryPriceText(delivery) {
  if (delivery.driver) return "You pay";
  return delivery.price === 0 ? "Free" : rands(delivery.price);
}


document.getElementById("backGuides").addEventListener("click", () => {
  clearOwnDesign();
  show(document.getElementById("pressStep2"), false);
  show(document.getElementById("pressStep1"), true);
  window.scrollTo(0, 0);
});

document.getElementById("orderBack").addEventListener("click", () => {
  if (orderStep === 3 && paxiView) showDeliveryView(false);
  else if (orderStep === 1) document.getElementById("backGuides").click();
  else showOrderStep(orderStep - 1);
});

document.getElementById("orderNext").addEventListener("click", () => {
  const error = document.getElementById("orderError");
  const problem = orderStepProblem(orderStep);
  if (problem) {
    error.textContent = problem;
    show(error, true);
    return;
  }
  // PEP: first show the PAXI address on this same step, then go on to sizing photos.
  if (orderStep === 3 && !paxiView && needsPaxi()) {
    showDeliveryView(true);
    return;
  }
  if (orderStep < ORDER_STEPS) {
    showOrderStep(orderStep + 1);
    return;
  }
  // Last step: show the total before anything is sent.
  const quote = currentQuote();
  if (!quote.ready) return;
  document.getElementById("sheetLines").innerHTML =
    quoteLines(quote) +
    row(quote.deliveryLabel, quote.deliveryText) +
    (quote.total == null
      ? ""
      : '<div class="mt-3 flex items-baseline justify-between border-t border-line pt-3"><span class="font-semibold">Total</span><span class="font-display text-4xl text-wine">' +
        rands(quote.total) +
        "</span></div>") +
    '<p class="mt-4 text-sm text-muted">We will confirm your total and collection or delivery with you on WhatsApp.</p>';
  document.getElementById("sendError").hidden = true;
  setSheet(true);
});

// The total sheet locks the page behind it: no scrolling or swiping until it is closed.
function setSheet(on) {
  show(document.getElementById("sheet"), on);
  document.body.style.overflow = on ? "hidden" : "";
}
const sheetOverlay = document.getElementById("sheet");
const sheetCard = sheetOverlay.firstElementChild;
sheetOverlay.addEventListener("wheel", (event) => { if (!sheetCard.contains(event.target)) event.preventDefault(); }, { passive: false });
sheetOverlay.addEventListener("touchmove", (event) => { if (!sheetCard.contains(event.target)) event.preventDefault(); }, { passive: false });
document.getElementById("closeSheet").addEventListener("click", () => setSheet(false));

// ---------- Press-On designs ----------
// The Press-Ons tab shows only the gallery pictures marked "Show this picture in the Press-Ons tab".
// Press-Ons lists exactly the pictures whose Gallery button is Get.
const PRESS_ON_ITEMS = SITE.gallery.filter((item) => galleryChoice(item) === "get");
let previewDesign = null;
// "order" = the Get button opens the Press-On order form; "book" = the Book Appointment button opens appointments.
let previewMode = "order";

// The press-on price for a design, or null if no price is set.
function pressOnPrice(item) {
  const price = Number(item.price);
  return price > 0 ? price : null;
}

// Price text on a design card and in its popup.
function designPriceText(item) {
  const price = pressOnPrice(item);
  return price == null ? "" : rands(price);
}


// A design card for the Gallery or Press-Ons. Tapping the picture or name opens the popup.
// Cards for press-on designs also get an Add to cart button.
function buildDesignCard({ src, title, item, addable, kind = "press-on", onOpen, imgClass }) {
  const card = document.createElement("div");
  card.className = "overflow-hidden rounded-2xl bg-paper text-left shadow-md";
  card.dataset.name = title.toLowerCase();

  const img = document.createElement("img");
  img.src = src;
  img.alt = title;
  img.className = imgClass;
  img.style.cursor = "pointer";
  img.addEventListener("click", onOpen);

  // The name only. The price shows when the picture is opened, not on the card.
  const text = document.createElement("div");
  text.style.cssText = addable ? "padding:16px 16px 0;" : "padding:16px;";
  text.style.cursor = "pointer";
  text.addEventListener("click", onOpen);
  const name = document.createElement("span");
  name.className = "block font-display text-2xl text-wine";
  name.textContent = title;
  text.append(name);
  card.append(img, text);

  if (addable && item) {
    const wrap = document.createElement("div");
    // Space around the button, so it never sits on the card's edge.
    wrap.style.cssText = "padding:12px 16px 22px;";
    const add = document.createElement("button");
    add.type = "button";
    add.dataset.add = title;
    add.addEventListener("click", () => {
      // Already in the cart: the button only shows that. It does not move the customer.
      if (!inCart(title)) addToCart(item, kind);
    });
    wrap.append(add);
    card.append(wrap);
  }
  return card;
}

// ---------- Press-on cart ----------
// Designs the customer adds are kept in their own browser, so no account is needed.
function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem("pressCart") || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveCart() {
  try {
    localStorage.setItem("pressCart", JSON.stringify(cart));
  } catch {
    // If the browser blocks storage, the cart still works until the page is closed.
  }
}

function inCart(title) {
  return cart.some((entry) => entry.title === title);
}

// An appointment shows its own price: the price set for its picture, or the service's price if none is set.
function appointmentPrice(item) {
  const price = pressOnPrice(item);
  if (price != null) return price;
  const card = SITE.services.cards.find((c) => c.bookable && c.image && c.image === item.src && c.rows && c.rows.length);
  if (!card) return null;
  const wanted = [item.length, item.style].filter(Boolean).map((v) => String(v).toLowerCase());
  const row = card.rows.find((r) => wanted.includes(String(r.label).toLowerCase())) || card.rows[0];
  return Number(row.price) > 0 ? Number(row.price) : null;
}

// Press-on orders and appointments are never in the same cart, and only one appointment at a time.
function addToCart(item, kind = "press-on") {
  const title = item.title || "";
  if (!title || inCart(title)) return;
  const appointment = kind === "appointment";
  if (appointment && cart.some((entry) => entry.kind !== "appointment")) {
    showNote("Your cart has press-on orders. Checkout them first, or remove them, before adding an appointment.");
    return;
  }
  if (!appointment && cart.some((entry) => entry.kind === "appointment")) {
    showNote("Your cart has an appointment. Book it first, or remove it, before adding press-ons.");
    return;
  }
  if (appointment && cart.length > 0) {
    showNote("You can book one appointment at a time. Book it first, or remove it from your cart.");
    return;
  }
  if (appointment) {
    cart.push({ title, src: item.src, price: appointmentPrice(item), group: title, kind, length: item.length || "", style: item.style || "" });
  } else {
    cart.push({ title, src: item.src, price: pressOnPrice(item), group: title, kind });
  }
  saveCart();
  refreshCartUI();
}

function removeFromCart(title) {
  cart = cart.filter((entry) => entry.title !== title);
  saveCart();
  refreshCartUI();
}

// Total of the cart, or null if any design has no price yet.
function cartTotal() {
  if (cart.some((entry) => entry.price == null)) return null;
  return cart.reduce((sum, entry) => sum + entry.price, 0);
}

// Keeps the cart icon, the Add to cart buttons and the cart page in step with the cart.
function refreshCartUI() {
  const badge = document.getElementById("cartCount");
  badge.textContent = String(cart.length);
  badge.hidden = cart.length === 0;
  badge.style.display = cart.length ? "inline-flex" : "none";
  document.querySelectorAll("[data-add]").forEach((button) => {
    const added = inCart(button.dataset.add);
    button.innerHTML = added ? CART_ICON + "In your cart" : "Add to cart";
    button.style.cssText = "display:flex;align-items:center;justify-content:center;gap:8px;min-height:44px;width:100%;";
    button.className =
      "min-h-11 w-full rounded-full font-semibold " + (added ? "bg-mist text-wine" : "bg-wine text-paper hover:bg-wine-deep");
  });
  renderCartPage();
}

function renderCartPage() {
  const list = document.getElementById("cartList");
  list.replaceChildren();
  document.getElementById("cartEmpty").style.display = cart.length ? "none" : "";
  document.getElementById("cartSummary").style.display = cart.length ? "" : "none";
  cart.forEach((entry) => {
    const line = document.createElement("div");
    line.className = "rounded-2xl bg-paper p-3 shadow-sm";
    line.style.cssText = "display:flex;align-items:center;gap:12px;min-width:0;width:100%;box-sizing:border-box;padding:12px 16px;";
    const img = document.createElement("img");
    img.src = entry.src;
    img.alt = entry.title;
    img.className = "rounded-xl object-cover";
    img.style.cssText = "width:80px;height:80px;flex-shrink:0;object-fit:cover;border-radius:12px;";
    const text = document.createElement("div");
    text.className = "min-w-0";
    text.style.cssText = "flex:1;min-width:0;";
    const name = document.createElement("p");
    name.className = "font-display text-xl text-wine";
    name.textContent = entry.title;
    const price = document.createElement("p");
    price.className = "text-sm text-ink";
    // Only custom designs (someone's own picture) are priced on WhatsApp. Appointments always have a price.
    price.textContent = entry.price != null ? rands(entry.price) : entry.custom ? "Price confirmed on WhatsApp" : "";
    text.append(name, price);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "text-sm font-semibold text-wine";
    remove.style.cssText = "flex-shrink:0;white-space:nowrap;margin-left:4px;background:none;border:0;cursor:pointer;";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => removeFromCart(entry.title));
    line.append(img, text, remove);
    list.append(line);
  });
  const total = cartTotal();
  document.getElementById("cartTotal").textContent = total == null ? "To confirm" : rands(total);
  document.getElementById("cartCheckout").textContent = cart.some((entry) => entry.kind === "appointment") ? "Book appointment" : "Checkout";
}

// A service picture ordered as a press-on is a custom design. Its price is confirmed on WhatsApp.
function addCustomToCart(item) {
  const title = (item.title || "Custom design") + " (custom)";
  if (inCart(title)) return;
  if (cart.some((entry) => entry.kind === "appointment")) {
    showNote("Your cart has an appointment. Book it first, or remove it, before adding press-ons.");
    return;
  }
  // Ratings for a custom design go to its service, so they show on that service's picture.
  const service = SITE.services.cards.find((c) => c.image && c.image === item.src);
  cart.push({ title, src: item.src, price: null, custom: true, kind: "press-on", group: service ? service.title : title });
  saveCart();
  refreshCartUI();
}

document.getElementById("pressCustom").addEventListener("click", () => {
  const item = previewDesign;
  closePressPreview();
  if (item) addCustomToCart(item);
});

document.getElementById("cartCheckout").addEventListener("click", () => {
  const appointment = cart.find((entry) => entry.kind === "appointment");
  if (appointment) {
    // An appointment in the cart goes to the booking page, with its service already chosen.
    preselectBookingService({ src: appointment.src, length: appointment.length, style: appointment.style });
    showPage("appointments");
    return;
  }
  if (cart.length) startCheckout("cart");
});

function renderPressGrid() {
  const grid = document.getElementById("pressGrid");
  grid.replaceChildren();
  show(document.getElementById("pressEmpty"), PRESS_ON_ITEMS.length === 0);
  // Own design card: a gallery icon and the words. Tapping it opens the phone's pictures straight away;
  // the chosen picture then opens the order form.
  const own = document.createElement("button");
  own.type = "button";
  own.className = "overflow-hidden rounded-2xl bg-paper shadow-md";
  own.style.cssText = "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:300px;padding:16px;text-align:center;";
  own.innerHTML =
    '<div style="display:flex;flex-direction:column;align-items:center;gap:12px;"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-wine" style="width:56px;height:56px;" aria-hidden="true"><path d="M18 22H4a2 2 0 0 1-2-2V6"/><path d="m22 13-1.296-1.296a2.41 2.41 0 0 0-3.408 0L11 18"/><circle cx="12" cy="8" r="2"/><rect width="16" height="16" x="6" y="2" rx="2"/></svg>' +
    '<span class="font-display text-2xl text-wine">Want your own design?</span>' +
    '<span class="text-sm text-muted">Tap to upload your pictures</span></div>';
  own.dataset.own = "";
  own.addEventListener("click", () => document.getElementById("ownDesignFile").click());
  grid.append(own);
  PRESS_ON_ITEMS.forEach((item) => {
    grid.append(
      buildDesignCard({
        src: item.src,
        title: item.title || "",
        item,
        addable: true,
        onOpen: () => openPressPreview(item),
        imgClass: "press-card-img w-full object-cover",
      })
    );
  });
  filterCards(grid, document.getElementById("pressSearch"), document.getElementById("pressNoResults"));
}

// Shows the picture, name, price and description, with an Add to cart button.
function openPressPreview(item) {
  previewDesign = item;
  previewMode = "order";
  // Press-ons are rated by design name, the same way as services.
  show(document.getElementById("commentsBox"), false);
  showGalleryRatings(item.title || "");
  document.getElementById("pressGet").innerHTML = inCart(item.title || "") ? CART_ICON + "In your cart" : "Add to cart";
  document.getElementById("pressLightImg").src = item.src;
  document.getElementById("pressLightImg").alt = item.title || "";
  document.getElementById("pressLightPrice").textContent = designPriceText(item);
  document.getElementById("pressLightName").textContent = item.title || "";
  document.getElementById("pressLightText").textContent = item.description || "";
  document.getElementById("pressLightNote").textContent = "3D details (+R20 each) and delivery are added at checkout.";
  document.getElementById("pressLightNote").style.display = "";
  document.getElementById("pressCustom").style.display = "none";
  show(document.getElementById("pressLightbox"), true);
  document.body.style.overflow = "hidden";
}

function closePressPreview() {
  previewDesign = null;
  show(document.getElementById("pressLightbox"), false);
  document.body.style.overflow = "";
}

// While the picture is open, scrolling and swiping over it does nothing, so the page behind stays still.
// The card itself scrolls when it is taller than the screen (tablets), so only the background is locked.
const pressOverlay = document.getElementById("pressLightbox");
const pressCard = pressOverlay.firstElementChild;
pressOverlay.addEventListener("wheel", (event) => { if (!pressCard.contains(event.target)) event.preventDefault(); }, { passive: false });
pressOverlay.addEventListener("touchmove", (event) => { if (!pressCard.contains(event.target)) event.preventDefault(); }, { passive: false });
document.getElementById("pressX")?.addEventListener("click", closePressPreview);

// Closes a popup when the customer taps outside its box or scrolls. Taps and scrolls inside the box do nothing.
function closeWhenOutside(overlay, close) {
  const box = overlay.firstElementChild;
  overlay.addEventListener("pointerdown", (event) => {
    if (!box.contains(event.target)) close();
  });
  overlay.addEventListener("wheel", (event) => {
    if (!box.contains(event.target)) close();
  }, { passive: true });
  overlay.addEventListener("touchmove", (event) => {
    if (!box.contains(event.target)) close();
  }, { passive: true });
}

// Booking from a Gallery picture: choose the service that matches the picture (its length or style),
// so the customer only fills in name, phone and notes. Pictures with no matching service use
// "Other / Custom" with a description of the picture.
function preselectBookingService(item) {
  const choice = pickers.apptService;
  const card = item
    ? SITE.services.cards.find((c) => c.bookable && c.image && c.image === item.src && c.rows && c.rows.length)
    : null;
  let service = "Other / Custom";
  if (card) {
    const wanted = [item.length, item.style].filter(Boolean).map((v) => v.toLowerCase());
    const row = card.rows.find((r) => wanted.includes(String(r.label).toLowerCase())) || card.rows[0];
    service = card.title + " – " + row.label + " (R" + row.price + ")";
  }
  choice.value = service;
  choice.refresh(choice.options);
  const custom = service === "Other / Custom";
  showCustomFields(custom);
  if (custom && item) {
    document.getElementById("apptCustomDesc").value = "I would like something like: " + (item.title || "");
  }
}

document.getElementById("pressClose").addEventListener("click", closePressPreview);
document.getElementById("pressGet").addEventListener("click", () => {
  const item = previewDesign;
  const booking = previewMode === "book";
  if (booking) {
    closePressPreview();
    preselectBookingService(item);
    showPage("appointments");
    return;
  }
  if (item && !inCart(item.title || "")) addToCart(item);
  closePressPreview();
});

document.getElementById("openGuide").addEventListener("click", () => show(document.getElementById("guideBox"), true));
document.getElementById("closeGuide").addEventListener("click", () => show(document.getElementById("guideBox"), false));
closeWhenOutside(document.getElementById("guideBox"), () => show(document.getElementById("guideBox"), false));

// Sizing tutorial: the two example pictures, one at a time, in a popup. "Continue" closes it.
const TUTORIAL_PICTURES = [
  { src: "sizing-hand.jpg", caption: "Hand with a South African coin", alt: "Example: hand with a South African coin next to it" },
  { src: "sizing-thumb.jpg", caption: "Thumb with a South African coin", alt: "Example: thumb with a South African coin next to it" },
];
let tutorialStep = 0;

function showTutorialStep(step) {
  tutorialStep = step;
  const picture = TUTORIAL_PICTURES[step];
  const img = document.getElementById("tutorialImg");
  img.src = picture.src;
  img.alt = picture.alt;
  document.getElementById("tutorialCaption").textContent = picture.caption;
  document.getElementById("tutorialCount").textContent = "Example " + (step + 1) + " of " + TUTORIAL_PICTURES.length;
  document.getElementById("tutorialNext").textContent = step === TUTORIAL_PICTURES.length - 1 ? "Continue" : "Next";
}

function openTutorial() {
  showTutorialStep(0);
  show(document.getElementById("tutorialBox"), true);
  document.body.style.overflow = "hidden";
}

function closeTutorial() {
  show(document.getElementById("tutorialBox"), false);
  document.body.style.overflow = "";
}

document.getElementById("openTutorial").addEventListener("click", openTutorial);
document.getElementById("closeTutorial").addEventListener("click", closeTutorial);
document.getElementById("tutorialNext").addEventListener("click", () => {
  if (tutorialStep < TUTORIAL_PICTURES.length - 1) showTutorialStep(tutorialStep + 1);
  else closeTutorial();
});
document.getElementById("tutorialBox").addEventListener("wheel", (event) => event.preventDefault(), { passive: false });
document.getElementById("tutorialBox").addEventListener("touchmove", (event) => event.preventDefault(), { passive: false });

// Opens the order form. "cart" sends every design in the cart. "own" sends the customer's own picture.
function startCheckout(mode) {
  orderMode = mode;
  setOrderChoice();
  renderQuote();
  show(document.getElementById("pressStep1"), false);
  show(document.getElementById("pressStep2"), true);
  showOrderStep(1);
  showPage("pressons");
}

// The customer's own design picture, chosen from their phone before the order form opens.
let ownDesignFile = null;
let ownDesignUrl = null;

document.getElementById("ownDesignFile").addEventListener("change", (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  const inForm = !document.getElementById("pressStep2").hidden;
  if (ownDesignUrl) URL.revokeObjectURL(ownDesignUrl);
  ownDesignFile = file;
  ownDesignUrl = URL.createObjectURL(file);
  // Changing the picture inside the form keeps the details already chosen.
  if (inForm) {
    orderMode = "own";
    setOrderChoice();
    renderQuote();
  } else {
    startCheckout("own");
  }
});

function clearOwnDesign() {
  if (ownDesignUrl) URL.revokeObjectURL(ownDesignUrl);
  ownDesignFile = null;
  ownDesignUrl = null;
  document.getElementById("ownDesignFile").value = "";
}

// Shows what is in this order: the cart's designs, or the customer's own picture with its file name.
function setOrderChoice() {
  const choice = document.getElementById("orderChoice");
  choice.replaceChildren();
  choice.style.cssText = "";
  choice.hidden = false;
  if (orderMode === "cart") {
    const heading = document.createElement("p");
    heading.className = "mb-2 font-semibold";
    heading.textContent = cart.length === 1 ? "Your design" : "Your designs";
    choice.append(heading);
    cart.forEach((entry) => {
      const line = document.createElement("div");
      line.style.cssText = "display:flex;justify-content:space-between;gap:12px;padding:2px 0;";
      const name = document.createElement("span");
      name.textContent = entry.title;
      const price = document.createElement("span");
      price.style.fontWeight = "600";
      price.textContent = entry.price == null ? "" : rands(entry.price);
      line.append(name, price);
      choice.append(line);
    });
    return;
  }
  if (!ownDesignUrl) {
    choice.textContent = "Your own design";
    return;
  }
  choice.style.cssText = "display:flex;align-items:center;gap:12px;";
  const thumb = document.createElement("img");
  thumb.src = ownDesignUrl;
  thumb.alt = "Your design picture";
  thumb.style.cssText = "width:56px;height:56px;flex-shrink:0;object-fit:cover;border-radius:12px;";
  const text = document.createElement("span");
  text.style.cssText = "display:block;min-width:0;flex:1;";
  const title = document.createElement("span");
  title.style.cssText = "display:block;font-weight:600;";
  title.textContent = "Your preferred design";
  text.append(title);
  const change = document.createElement("button");
  change.type = "button";
  change.textContent = "Change";
  change.className = "font-semibold text-wine";
  change.style.cssText = "flex-shrink:0;background:none;border:0;padding:4px 2px;cursor:pointer;";
  change.addEventListener("click", () => document.getElementById("ownDesignFile").click());
  choice.append(thumb, text, change);
}

function clearChosenDesign() {
  orderMode = null;
  pickers.orderDelivery.setLocked(false);
}

renderPressGrid();
refreshCartUI();

// Photo settings. 2000 px on the longest side is far more than a phone screen shows.
const PHOTO_MAX_SIDE = 2000;
const PHOTO_QUALITY = 0.9;

// Cloudinary account details. The upload preset must be "unsigned" and limited to JPG images.
const CLOUDINARY_CLOUD_NAME = "onqbwpzc";
const CLOUDINARY_UPLOAD_PRESET = "press-on-orders";

// Shrinks a photo, uploads it to Cloudinary and returns the link to the uploaded copy.
// If the browser cannot shrink the photo (some phone formats such as HEIC), the original file is uploaded instead.
async function uploadPhoto(file) {
  let upload = file;
  try {
    upload = await shrinkPhoto(file);
  } catch {
    upload = file;
  }
  const data = new FormData();
  data.set("file", upload);
  data.set("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  const response = await fetch("https://api.cloudinary.com/v1_1/" + CLOUDINARY_CLOUD_NAME + "/image/upload", {
    method: "POST",
    body: data,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.secure_url) {
    throw new Error((result.error && result.error.message) || "Photo upload failed");
  }
  return result.secure_url;
}

// Tries the upload again once, in case the connection dropped.
async function uploadPhotoSafe(file) {
  try {
    return await uploadPhoto(file);
  } catch (firstError) {
    console.warn("Photo upload failed, trying again:", firstError);
    return await uploadPhoto(file);
  }
}

const PHOTO_FIELDS = [
  ["handFiles", "Hand photo"],
  ["thumbFiles", "Thumb photo"],
];

// The converter for HEIC photos (iPhone and some Samsung photos). It loads only when a photo needs it.
const HEIC_SCRIPT = "https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js";
const scriptLoads = {};
function loadScript(src) {
  if (!scriptLoads[src]) {
    scriptLoads[src] = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = () => {
        delete scriptLoads[src];
        reject(new Error("Could not load " + src));
      };
      document.head.appendChild(script);
    });
  }
  return scriptLoads[src];
}

function looksLikeHeic(file) {
  return /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
}

// The reason a photo did not upload, in plain words for the order email.
function plainPhotoReason(file) {
  if (file.size > 10 * 1024 * 1024) return "the picture is oversized";
  if (looksLikeHeic(file)) return "the picture could not be converted";
  return "the picture could not be read or uploaded";
}

// Reads a photo so it can be drawn and shrunk. Normal photos are read directly. Very large photos are read at a
// smaller size, so the phone's memory is not used up. HEIC photos are converted to JPEG first.
async function decodePhoto(file) {
  if (!looksLikeHeic(file)) {
    try {
      return await createImageBitmap(file);
    } catch {
      try {
        return await createImageBitmap(file, { resizeWidth: 1600, resizeQuality: "high" });
      } catch {
        // Not a photo the browser reads. The converter below is the last try.
      }
    }
  }
  await loadScript(HEIC_SCRIPT);
  const converted = await window.heic2any({ blob: file, toType: "image/jpeg", quality: 0.9 });
  return createImageBitmap(Array.isArray(converted) ? converted[0] : converted);
}

// Makes a smaller JPEG copy of a photo. Throws only if no step can read the photo.
async function shrinkPhoto(file) {
  const bitmap = await decodePhoto(file);
  const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", PHOTO_QUALITY));
  if (!blob) throw new Error("Photo could not be shrunk");
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}

// Clears the order form and returns the customer to the home page.
function resetOrderAndGoHome() {
  ["orderName", "orderPhone", "orderNotes", "paxiPoint", "paxiStreet", "paxiTown", "paxiCode", "handFiles", "thumbFiles"].forEach((id) => {
    document.getElementById(id).value = "";
  });
  document.getElementById("handName").textContent = "No file chosen";
  document.getElementById("thumbName").textContent = "No file chosen";
  clearChosenDesign();
  clearOwnDesign();
  pickers.orderDelivery.value = "";
  pickers.orderDelivery.refresh(pickers.orderDelivery.options);
  if (threeD) document.getElementById("threeD").click();
  renderQuote();
  showOrderStep(1);
  show(document.getElementById("orderDone"), false);
  show(document.getElementById("pressStep2"), false);
  show(document.getElementById("pressStep1"), true);
  showPage("home");
}

document.getElementById("sendOrder").addEventListener("click", async () => {
  const quote = currentQuote();
  if (!quote.ready) return;
  const emptyError = document.getElementById("sendError");
  if (orderMode === "cart" && cart.length === 0) {
    emptyError.textContent = "Your cart is empty. Add a design first.";
    emptyError.hidden = false;
    return;
  }
  const button = document.getElementById("sendOrder");
  button.disabled = true;
  button.textContent = "Sending...";
  const error = document.getElementById("sendError");
  error.hidden = true;
  const items = quote.items;
  const isOwn = orderMode !== "cart";
  const name = document.getElementById("orderName").value.trim();
  const orderSubject =
    "Press-On Order: " + name + " – " + (isOwn ? "Own design" : items.length > 1 ? items.length + " designs" : items[0].title);
  const body = new FormData();
  body.set("_subject", orderSubject);
  body.set("subject", orderSubject);
  body.set("Name", name);
  body.set("WhatsApp", document.getElementById("orderPhone").value.trim());
  body.set("Design", isOwn ? "Own design (photo below)" : items.map((item) => item.title).join(", "));
  if (!isOwn) {
    body.set("Design price", items.map((item) => item.title + ": " + (item.price == null ? "to confirm" : rands(item.price))).join("\n"));
  }
  body.set("3D details", threeD ? "Yes (+R20 each)" : "No");
  body.set("Collection or delivery", quote.deliveryLabel);
  body.set("Delivery cost", quote.deliveryText);
  if (needsPaxi()) {
    const code = document.getElementById("paxiCode").value.trim();
    body.set("PAXI point", document.getElementById("paxiPoint").value.trim());
    body.set("PAXI address", [document.getElementById("paxiStreet").value.trim(), document.getElementById("paxiTown").value.trim(), code].filter(Boolean).join(", "));
  }
  if (quote.total != null) body.set("Total", rands(quote.total));
  const orderNotes = document.getElementById("orderNotes").value.trim();
  if (orderNotes) body.set("Notes", orderNotes);
  try {
    // Each photo is shrunk in the browser, uploaded to Cloudinary, and its link is put in the order email.
    // The customer's original file is not changed. Only photos that were chosen appear in the email.
    // A photo that cannot be uploaded does not stop the order. The email flags it, with the reason,
    // and the team asks the customer for it on WhatsApp.
    const failed = [];
    let ownLink = "";
    for (const [inputId, field] of PHOTO_FIELDS) {
      const links = [];
      for (const file of document.getElementById(inputId).files) {
        try {
          links.push(await uploadPhotoSafe(file));
        } catch {
          failed.push(file.name + " (" + plainPhotoReason(file) + ")");
        }
      }
      if (links.length) body.set(field, links.join("\n"));
    }
    // The customer's own design picture, if they chose one instead of designs from the site.
    if (isOwn && ownDesignFile) {
      try {
        ownLink = await uploadPhotoSafe(ownDesignFile);
        body.set("Own design photo", ownLink);
      } catch {
        failed.push(ownDesignFile.name + " (" + plainPhotoReason(ownDesignFile) + ")");
      }
    }
    // Any sizing photo (or own design picture) that is not in the form is listed too, so the email never
    // goes out without saying so.
    const notReceived = PHOTO_FIELDS.filter(([inputId]) => !document.getElementById(inputId).files.length).map(([, field]) => field + " – NOT RECEIVED");
    if (isOwn && !ownDesignFile) notReceived.push("Own design photo – NOT RECEIVED");
    const missing = [...notReceived, ...failed];
    if (missing.length) {
      body.set("Photos that did not upload", missing.join("\n") + "\nAsk the customer for these on WhatsApp.");
      body.set("_subject", orderSubject + " – PHOTOS MISSING");
      body.set("subject", orderSubject + " – PHOTOS MISSING");
    }
    const rateCode = await newRateCode();
    // Ratings are tied to one design name, so an order with several designs uses its first design.
    const rateGroup = isOwn ? "Own design" : items[0].group;
    body.set("Rating code (Rate service page)", rateCode);
    body.set("Rating service", rateGroup);
    const response = await fetch(FORMSPREE, { method: "POST", body, headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("Failed");
    try {
      const customOrder = isOwn || items.some((item) => item.custom);
      const picture = isOwn ? ownLink : (items.find((item) => item.custom) || {}).src || "";
      await DB.setDoc(DB.doc(DB.db, "rateTokens", rateCode), { name, group: rateGroup, custom: customOrder, picture });
    } catch (saveError) {
      console.error("Order could not be saved for ratings:", saveError);
    }
    if (!isOwn) {
      cart = [];
      saveCart();
      refreshCartUI();
    }
    setSheet(false);
    show(document.getElementById("pressStep2"), false);
    show(document.getElementById("orderDone"), true);
    // Show the Done message for 3.5 seconds, then go back to the home page.
    setTimeout(resetOrderAndGoHome, 3500);
  } catch {
    error.textContent = "Something went wrong. Please try again or contact us on WhatsApp.";
    error.hidden = false;
  } finally {
    button.disabled = false;
    button.textContent = "Send request";
  }
});

// Stop the right-click menu, image saving and copying of site text.
// Typing fields (name, phone, notes, design description) are left alone so people can still type, paste and copy their own text.
function inFormField(target) {
  const element = target instanceof Element ? target : target && target.parentElement;
  return Boolean(element && element.closest("input, textarea"));
}
document.addEventListener("contextmenu", (event) => {
  if (!inFormField(event.target)) event.preventDefault();
});
document.addEventListener("dragstart", (event) => {
  event.preventDefault();
});
document.addEventListener("selectstart", (event) => {
  if (!inFormField(event.target)) event.preventDefault();
});
document.addEventListener("copy", (event) => {
  if (!inFormField(event.target)) event.preventDefault();
});
document.addEventListener("cut", (event) => {
  if (!inFormField(event.target)) event.preventDefault();
});


void WHATSAPP;

// ---------- Reviews ----------
// The Reviews tab shows every rating, newest first, with the average. It reads the same ratings
// the Rate service page writes.
let reviewsToken = 0;

async function loadReviews() {
  const token = ++reviewsToken;
  const summary = document.getElementById("reviewSummary");
  const list = document.getElementById("reviewList");
  summary.textContent = "Loading reviews...";
  list.replaceChildren();
  try {
    const snapshot = await DB.getDocs(DB.collection(DB.db, "ratings"));
    if (token !== reviewsToken) return;
    const reviews = snapshot.docs
      .map((entry) => {
        const data = entry.data();
        return {
          name: data.name || "",
          service: data.service || "",
          stars: Number(data.stars) || 0,
          comment: data.comment || "",
          custom: data.custom === true,
          picture: typeof data.picture === "string" ? data.picture : "",
          when: data.createdAt && data.createdAt.toDate ? data.createdAt.toDate() : null,
        };
      })
      .sort((a, b) => (b.when ? b.when.getTime() : 0) - (a.when ? a.when.getTime() : 0));
    if (reviews.length === 0) {
      summary.textContent = "No reviews yet. Be the first to rate your visit.";
      return;
    }
    const average = reviews.reduce((total, review) => total + review.stars, 0) / reviews.length;
    summary.textContent =
      "★ " + average.toFixed(1) + " average from " + reviews.length + (reviews.length === 1 ? " review" : " reviews");
    reviews.forEach((review) => list.append(buildReviewCard(review)));
  } catch (error) {
    console.warn(error);
    if (token === reviewsToken) summary.textContent = "Reviews could not load right now. Please refresh the page.";
  }
}

function buildReviewCard(review) {
  const card = document.createElement("div");
  card.className = "rounded-2xl bg-paper p-5 shadow-sm";
  const top = document.createElement("div");
  top.style.cssText = "display:flex;justify-content:space-between;align-items:baseline;gap:12px;";
  const name = document.createElement("p");
  name.className = "font-semibold text-ink";
  name.style.overflowWrap = "anywhere";
  name.textContent = review.name;
  const stars = document.createElement("span");
  stars.style.cssText = "flex-shrink:0;color:#8a2a3d;letter-spacing:1px;";
  stars.textContent = "★".repeat(review.stars) + "☆".repeat(5 - review.stars);
  top.append(name, stars);
  const meta = document.createElement("p");
  meta.className = "mt-1 text-sm text-muted";
  const service = review.custom || review.service === "Own design" ? "Custom press-on" : review.service;
  meta.textContent = [service, review.when ? review.when.toLocaleDateString("en-ZA") : ""].filter(Boolean).join(" · ");
  const comment = document.createElement("p");
  comment.className = "mt-3 text-ink";
  comment.style.cssText = "white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.5;";
  comment.textContent = review.comment;
  if (review.picture) {
    const picture = document.createElement("img");
    picture.src = review.picture;
    picture.alt = "Custom design picture";
    picture.style.cssText = "display:block;width:100%;max-height:280px;object-fit:cover;border-radius:12px;margin-top:12px;";
    card.append(top, meta, picture, comment);
  } else {
    card.append(top, meta, comment);
  }
  return card;
}

// ---------- Frequently asked questions ----------
// The questions and answers come from admin (or the built-in defaults). Each answer opens when its question is tapped.
function renderFaq() {
  const list = document.getElementById("faqList");
  list.replaceChildren();
  (SITE.faq || []).forEach((item) => {
    if (!item.question) return;
    const details = document.createElement("details");
    details.className = "rounded-2xl bg-paper p-5 shadow-sm";
    const summary = document.createElement("summary");
    summary.className = "cursor-pointer font-semibold text-ink";
    summary.textContent = item.question;
    const answer = document.createElement("p");
    answer.className = "mt-3 text-muted";
    answer.style.whiteSpace = "pre-line";
    answer.textContent = item.answer || "";
    details.append(summary, answer);
    list.append(details);
  });
}
renderFaq();

// ---------- Ratings ----------
// A rating is only accepted through the link the admin sends after the appointment: index.html?rate=<booking id>&service=<service>.
// The Firebase rules check that the booking is ready and that the name matches the booking.
let ratingStars = 0;
function paintStars() {
  document.querySelectorAll("[data-star]").forEach((button) => {
    button.style.color = Number(button.dataset.star) <= ratingStars ? "#c76b8c" : "#d9bfc9";
  });
}
document.querySelectorAll("[data-star]").forEach((button) => {
  button.addEventListener("click", () => {
    ratingStars = Number(button.dataset.star);
    paintStars();
  });
});
paintStars();

// ---------- Rate service ----------
// The customer types the code from their appointment email. The code gives their name and service,
// so they never type those again. The code works at any time.
let ratingBookingId = "";
let ratingName = "";
let ratingGroup = "";
let ratingExtra = { custom: false, picture: "" };

function showRatingPanel(bookingId, name, group) {
  ratingBookingId = bookingId;
  ratingName = name;
  ratingGroup = group;
  document.getElementById("rateCodeBox").hidden = true;
  document.getElementById("ratingFields").hidden = false;
  document.getElementById("ratingDone").hidden = true;
  document.getElementById("ratingError").hidden = true;
  document.getElementById("ratingFor").textContent = name + " \u00b7 " + group;
  document.getElementById("ratingPanel").hidden = false;
  window.scrollTo(0, 0);
}

// Short rating codes: no 0, O, 1, I or L, so they are easy to read and type.
const RATE_CODE_CHARS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
function makeRateCode() {
  const numbers = new Uint32Array(6);
  crypto.getRandomValues(numbers);
  return Array.from(numbers, (n) => RATE_CODE_CHARS[n % RATE_CODE_CHARS.length]).join("");
}
// A code that is not already in use. If the check fails, the random code is still used.
async function newRateCode() {
  let code = makeRateCode();
  try {
    for (let tries = 0; tries < 5; tries++) {
      const taken = await DB.getDoc(DB.doc(DB.db, "rateTokens", code));
      if (!taken.exists()) break;
      code = makeRateCode();
    }
  } catch (error) {
    console.warn(error);
  }
  return code;
}

async function checkRateCode(typed) {
  const error = document.getElementById("rateCodeError");
  const button = document.getElementById("rateStart");
  error.hidden = true;
  const code = String(typed || "").trim();
  if (!/^[A-Za-z0-9]{6,40}$/.test(code)) {
    error.textContent = "Please type the code exactly as it is in your email.";
    error.hidden = false;
    return;
  }
  button.disabled = true;
  button.textContent = "Checking...";
  try {
    // New codes are capitals. Older codes were mixed case, so the typed version is tried too.
    let found = null;
    let foundCode = code;
    for (const candidate of [...new Set([code, code.toUpperCase()])]) {
      const snapshot = await DB.getDoc(DB.doc(DB.db, "rateTokens", candidate));
      if (snapshot.exists()) {
        found = snapshot;
        foundCode = candidate;
        break;
      }
    }
    if (!found) {
      error.textContent = "We could not find that code. Check that it matches your email exactly.";
      error.hidden = false;
      return;
    }
    // Each code works once. If this visit has already been rated, do not show the form.
    const alreadyRated = await DB.getDoc(DB.doc(DB.db, "ratings", foundCode));
    if (alreadyRated.exists()) {
      error.textContent = "This code has already been used. Each visit can be rated once. Thank you for rating your visit!";
      error.hidden = false;
      return;
    }
    const data = found.data();
    ratingExtra = { custom: data.custom === true, picture: typeof data.picture === "string" ? data.picture : "" };
    showRatingPanel(foundCode, data.name || "", data.group || "");
  } catch (err) {
    console.warn(err);
    error.textContent = "We could not check the code. Check your internet connection and try again.";
    error.hidden = false;
  } finally {
    button.disabled = false;
    button.textContent = "Continue";
  }
}

document.getElementById("rateStart").addEventListener("click", () => {
  checkRateCode(document.getElementById("rateCode").value.trim());
});

document.getElementById("rateBack").addEventListener("click", () => {
  document.getElementById("ratingPanel").hidden = true;
  document.getElementById("rateCodeBox").hidden = false;
  document.getElementById("rateCode").value = "";
  window.scrollTo(0, 0);
});

// Older links with ?rate=CODE open the Rate service page with the code filled in.
const rateParams = new URLSearchParams(window.location.search);
const linkedCode = rateParams.get("rate") || "";
if (linkedCode) {
  document.getElementById("rateCode").value = linkedCode;
  showPage("rate");
  checkRateCode(linkedCode);
}

paintStars();

document.getElementById("ratingSend").addEventListener("click", async () => {
  const error = document.getElementById("ratingError");
  const done = document.getElementById("ratingDone");
  const button = document.getElementById("ratingSend");
  error.hidden = true;
  const comment = document.getElementById("ratingComment").value.trim();
  const problem = !ratingStars
    ? "Please tap a star rating"
    : !comment
      ? "Please write a comment about your visit"
      : comment.length > 500
        ? "Please keep your comment under 500 characters"
        : "";
  if (problem) {
    error.textContent = problem;
    error.hidden = false;
    return;
  }
  button.disabled = true;
  button.textContent = "Sending...";
  try {
    await DB.setDoc(DB.doc(DB.db, "ratings", ratingBookingId), {
      bookingId: ratingBookingId,
      name: ratingName,
      service: ratingGroup,
      custom: ratingExtra.custom,
      picture: ratingExtra.picture,
      stars: ratingStars,
      comment,
      createdAt: DB.serverTimestamp(),
    });
    document.getElementById("ratingFields").hidden = true;
    done.hidden = false;
  } catch (err) {
    console.warn(err);
    error.textContent = "We could not save this rating. It may already have been rated. If it still fails, message us on WhatsApp.";
    error.hidden = false;
  } finally {
    button.disabled = false;
    button.textContent = "Send rating";
  }
});

// The ratings shown in the Gallery popup for a service.
let galleryRatings = [];
let galleryRatingToken = 0;

async function fetchRatings(group) {
  const snapshot = await DB.getDocs(DB.query(DB.collection(DB.db, "ratings"), DB.where("service", "==", group)));
  return snapshot.docs
    .map((entry) => {
      const data = entry.data();
      return { name: data.name || "", stars: Number(data.stars) || 0, comment: data.comment || "", when: data.createdAt && data.createdAt.toDate ? data.createdAt.toDate() : null };
    })
    .sort((a, b) => (b.when ? b.when.getTime() : 0) - (a.when ? a.when.getTime() : 0));
}

function showGalleryRatings(group) {
  const row = document.getElementById("pressRating");
  const text = document.getElementById("pressRatingText");
  galleryRatings = [];
  row.hidden = !group;
  if (!group) return;
  text.textContent = "Loading ratings...";
  const token = ++galleryRatingToken;
  fetchRatings(group)
    .then((list) => {
      if (token !== galleryRatingToken) return;
      galleryRatings = list;
      if (list.length === 0) {
        text.textContent = "No ratings yet";
        return;
      }
      const average = list.reduce((total, rating) => total + rating.stars, 0) / list.length;
      text.textContent = "★ " + average.toFixed(1) + " · " + list.length + (list.length === 1 ? " rating" : " ratings");
    })
    .catch((error) => {
      console.warn(error);
      if (token === galleryRatingToken) text.textContent = "Ratings are unavailable right now";
    });
}

function openComments() {
  const list = document.getElementById("commentsList");
  list.replaceChildren();
  if (galleryRatings.length === 0) {
    list.textContent = "No comments yet.";
  }
  galleryRatings.forEach((rating) => {
    const item = document.createElement("div");
    item.style.cssText = "border-bottom:1px solid #f0d7de;padding-bottom:12px;min-width:0;overflow-wrap:anywhere;";
    const top = document.createElement("p");
    top.style.cssText = "display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:0;font-weight:600;";
    const name = document.createElement("span");
    name.style.cssText = "min-width:0;overflow-wrap:anywhere;";
    name.textContent = rating.name;
    const stars = document.createElement("span");
    stars.style.cssText = "flex-shrink:0;color:#8a2a3d;letter-spacing:1px;";
    stars.textContent = "★".repeat(rating.stars) + "☆".repeat(5 - rating.stars);
    top.append(name, stars);
    const when = document.createElement("p");
    when.style.cssText = "margin:2px 0 0;font-size:12px;opacity:0.7;";
    when.textContent = rating.when ? rating.when.toLocaleDateString("en-ZA") : "";
    const comment = document.createElement("p");
    comment.style.cssText = "margin:6px 0 0;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere;";
    comment.textContent = rating.comment;
    item.append(top, when, comment);
    list.append(item);
  });
  show(document.getElementById("commentsBox"), true);
}

document.getElementById("pressCommentsBtn").addEventListener("click", openComments);
document.getElementById("commentsClose").addEventListener("click", () => show(document.getElementById("commentsBox"), false));

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.1/firebase-app.js";
import {
  getAuth,
  inMemoryPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.12.1/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, collection, getDocs } from "https://www.gstatic.com/firebasejs/10.12.1/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
import { DEFAULT_SITE } from "./content-defaults.js";

// Gallery pictures are uploaded to Cloudinary with this preset.
// The preset must be unsigned and must save into the "gallery" folder.
const CLOUDINARY_CLOUD_NAME = "onqbwpzc";
const GALLERY_UPLOAD_PRESET = "gallery-uploads";
const PHOTO_MAX_SIDE = 2000;
const PHOTO_QUALITY = 0.9;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
// Sign-in is kept only in this page's memory. Closing the page, reloading it, or restarting the phone means the password is asked for again.
await setPersistence(auth, inMemoryPersistence);
const db = getFirestore(app);

// What is on screen. Nothing reaches the site until the matching Save button is pressed.
const state = { gallery: [], services: { cards: [] }, faq: [] };
// False until the saved content has been read. Nothing is saved before that, so an old copy can never overwrite new content.
let loaded = false;
const saveTimers = {};

const $ = (id) => document.getElementById(id);

// Creates an element with attributes, text and child elements.
function make(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "text") node.textContent = value;
    else if (key === "value") node.value = value;
    else if (key === "checked") node.checked = value;
    else if (key === "on") {
      for (const [event, handler] of Object.entries(value)) node.addEventListener(event, handler);
    } else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

// What the Gallery button does for a picture: "get" (press-on order) or "book" (Book Appointment).
// Every picture is on the Gallery. A picture with no choice shows Get, unless it is used on a service, which books.
const GALLERY_BUTTON_OPTIONS = [
  ["get", "Get (press-on order)"],
  ["book", "Book Appointment"],
];

function galleryChoice(item) {
  if (item.galleryButton === "get" || item.galleryButton === "book") return item.galleryButton;
  // A picture used on a service comes from Appointments, so it books.
  if (state.services.cards.some((card) => card.image && card.image === item.src)) return "book";
  return "get";
}

// The Gallery button decides where a picture appears. Get means it is on the Press-Ons tab too.
function galleryButtonSelect(item) {
  const select = make("select", {
    on: {
      change: (event) => {
        item.galleryButton = event.target.value;
        renderPressList();
      },
    },
  }, GALLERY_BUTTON_OPTIONS.map(([value, text]) => make("option", { value, text })));
  select.value = galleryChoice(item);
  return select;
}

// Shows the chosen picture as a small preview instead of its file name. Clearing the input resets the preview.
function pictureChooser(inputId, buttonId, previewId) {
  const input = $(inputId);
  const button = $(buttonId);
  const preview = $(previewId);
  button.addEventListener("click", () => input.click());
  input.addEventListener("change", () => {
    const file = input.files[0];
    if (preview.src.startsWith("blob:")) URL.revokeObjectURL(preview.src);
    preview.src = file ? URL.createObjectURL(file) : "";
    preview.hidden = !file;
    button.textContent = file ? "Change picture" : "Choose picture";
  });
}
pictureChooser("newFile", "newFilePick", "newPreview");
pictureChooser("pNewFile", "pNewFilePick", "pNewPreview");

function setStatus(id, text, isError = false) {
  const node = $(id);
  node.textContent = text;
  node.style.color = isError ? "var(--color-wine)" : "";
}

// Returns a whole-rand price, or null if the value is not a usable price.
function validPrice(value) {
  if (String(value).trim() === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return null;
  return Math.round(number);
}

// Gives up after a few seconds, so the page never sits on "Loading" forever.
function withTimeout(promise, ms, message) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function readSection(name) {
  const snap = await withTimeout(getDoc(doc(db, "site", name)), 10000, "Reading the saved content took too long.");
  return snap.exists() ? snap.data() : null;
}

async function saveSection(name, data, statusId, doneText) {
  try {
    await withTimeout(setDoc(doc(db, "site", name), data), 20000, "Saving took too long.");
    setStatus(statusId, doneText);
  } catch (error) {
    console.error(error);
    setStatus(statusId, "Could not save. Make sure you are logged in with the admin account.", true);
  }
}

// ---------- Login ----------

$("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("loginError").hidden = true;
  try {
    await signInWithEmailAndPassword(auth, $("email").value.trim(), $("password").value);
  } catch (error) {
    $("loginError").textContent = "That email or password is not right.";
    $("loginError").hidden = false;
  }
});

$("logout").addEventListener("click", () => signOut(auth));

onAuthStateChanged(auth, async (user) => {
  $("loginPanel").hidden = Boolean(user);
  $("dashboard").hidden = !user;
  $("logout").hidden = !user;
  if (!user) return;
  showTab("gallery");
  try {
    await loadEverything();
  } catch (error) {
    console.error(error);
    setStatus("galleryStatus", "Could not load the content. Check your internet connection and try again.", true);
    setStatus("pressListStatus", "Could not load the content. Check your internet connection and try again.", true);
  }
});

// ---------- Tabs ----------

function showTab(name) {
  for (const tab of ["gallery", "services", "pressons", "faq"]) {
    $("tab-" + tab).hidden = tab !== name;
  }
  document.querySelectorAll("[data-tab]").forEach((button) => {
    button.setAttribute("aria-selected", String(button.dataset.tab === name));
  });
}

document.querySelectorAll("[data-tab]").forEach((button) => {
  button.addEventListener("click", () => showTab(button.dataset.tab));
});

// ---------- Loading ----------

async function loadEverything() {
  loaded = false;
  setStatus("pressListStatus", "Loading the saved pictures...");
  const gallery = await readSection("gallery");
  const services = await readSection("services");
  state.gallery = structuredClone((gallery && gallery.items) || DEFAULT_SITE.gallery);
  state.services = structuredClone(services || DEFAULT_SITE.services);
  const faq = await readSection("faq");
  state.faq = structuredClone((faq && faq.items) || DEFAULT_SITE.faq);
  renderGallery();
  renderServices();
  renderFaq();
  loadBookings();
  loaded = true;
  setStatus("pressListStatus", "");
  setStatus("galleryStatus", "");
}

// ---------- Pictures ----------

// Makes a smaller JPEG copy of a photo, the same way the order form does.
async function shrinkPhoto(file) {
  const bitmap = await createImageBitmap(file);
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

async function uploadPicture(file) {
  const data = new FormData();
  data.set("file", await shrinkPhoto(file));
  data.set("upload_preset", GALLERY_UPLOAD_PRESET);
  const response = await fetch("https://api.cloudinary.com/v1_1/" + CLOUDINARY_CLOUD_NAME + "/image/upload", {
    method: "POST",
    body: data,
  });
  if (!response.ok) throw new Error("Upload failed");
  const result = await response.json();
  return result.secure_url;
}

function renderGallery() {
  const list = $("galleryList");
  list.replaceChildren();
  state.gallery.forEach((item, index) => {
    list.append(
      make("div", { class: "item" }, [
        make("img", { src: item.src, alt: "" }),
        make("div", {}, [
          make("label", { text: "Name" }),
          make("input", {
            type: "text",
            value: item.title || "",
            on: { input: (event) => (item.title = event.target.value) },
          }),
          make("label", { text: "Price (R)" }),
          make("input", {
            type: "number",
            min: "0",
            step: "1",
            value: item.price,
            on: { input: (event) => (item.price = event.target.value) },
          }),
          make("label", { text: "Description" }),
          make("textarea", {
            value: item.description || "",
            on: { input: (event) => (item.description = event.target.value) },
          }),
          make("label", { text: "Gallery button" }),
          galleryButtonSelect(item),
          make("div", { class: "row" }, [
            make("button", { type: "button", class: "small", text: "Move up", on: { click: () => moveGallery(index, -1) } }),
            make("button", { type: "button", class: "small", text: "Move down", on: { click: () => moveGallery(index, 1) } }),
            make("button", { type: "button", class: "small danger", text: "Remove", on: { click: () => removeGallery(index) } }),
          ]),
        ]),
      ]),
    );
  });
  renderPressList();
}

// The Press-Ons list: the pictures whose Gallery button is Get. Changes here are the same as in the Gallery tab.
function renderPressList() {
  const list = $("pressList");
  list.replaceChildren();
  const pictures = state.gallery.filter((item) => galleryChoice(item) === "get");
  if (pictures.length === 0) {
    list.append(make("p", { class: "status", text: "No press-on pictures yet. Add one below, or choose Get on a picture in the Gallery tab." }));
  }
  pictures.forEach((item) => {
    list.append(
      make("div", { class: "item" }, [
        make("img", { src: item.src, alt: "" }),
        make("div", {}, [
          make("label", { text: "Name" }),
          make("input", {
            type: "text",
            value: item.title || "",
            on: { input: (event) => (item.title = event.target.value) },
          }),
          make("label", { text: "Price (R)" }),
          make("input", {
            type: "number",
            min: "0",
            step: "1",
            value: item.price,
            on: { input: (event) => (item.price = event.target.value) },
          }),
          make("label", { text: "Description" }),
          make("textarea", {
            value: item.description || "",
            on: { input: (event) => (item.description = event.target.value) },
          }),
        ]),
      ]),
    );
  });
}

function moveGallery(index, direction) {
  const target = index + direction;
  if (target < 0 || target >= state.gallery.length) return;
  [state.gallery[index], state.gallery[target]] = [state.gallery[target], state.gallery[index]];
  renderGallery();
  autoSavePictures("galleryStatus");
}

function removeGallery(index) {
  if (!confirm("Remove this picture from the site?")) return;
  state.gallery.splice(index, 1);
  renderGallery();
  autoSavePictures("galleryStatus");
}

// Saves every picture. The message appears under the tab the button was pressed on.
function savePictures(statusId) {
  if (!loaded) return setStatus(statusId, "Still loading the saved pictures. Please wait a moment.", true);
  const items = [];
  for (const item of state.gallery) {
    const price = validPrice(item.price);
    if (price === null) {
      setStatus(statusId, `Check the price for "${item.title || item.src}".`, true);
      return;
    }
    const entry = { src: item.src, title: item.title || "", price, description: item.description || "", pressOn: galleryChoice(item) === "get" };
    if (item.galleryButton === "get" || item.galleryButton === "book") entry.galleryButton = item.galleryButton;
    items.push(entry);
  }
  saveSection("gallery", { items }, statusId, "Saved. The site shows these pictures from now on.");
}

// Every change in the Gallery tab saves a moment later, the same as the Press-Ons tab.
$("galleryList").addEventListener("input", () => autoSavePictures("galleryStatus"));
$("galleryList").addEventListener("change", () => autoSavePictures("galleryStatus"));

$("addPicture").addEventListener("click", async () => {
  const file = $("newFile").files[0];
  const price = validPrice($("newPrice").value);
  if (!file) return setStatus("addStatus", "Choose a picture first.", true);
  if (price === null) return setStatus("addStatus", "Type the price in rand.", true);
  setStatus("addStatus", "Uploading...");
  try {
    const src = await uploadPicture(file);
    state.gallery.push({
      src,
      title: $("newTitle").value.trim(),
      price,
      description: $("newDescription").value.trim(),
      galleryButton: $("newGalleryButton").value,
    });
    $("newGalleryButton").value = "get";
    $("newFile").value = "";
    $("newFile").dispatchEvent(new Event("change"));
    $("newTitle").value = "";
    $("newPrice").value = "";
    $("newDescription").value = "";
    renderGallery();
    savePictures("addStatus");
  } catch (error) {
    console.error(error);
    setStatus("addStatus", "The upload failed. Check your internet connection and try again.", true);
  }
});

// Adds a picture straight to the Press-Ons list.
$("pAddPicture").addEventListener("click", async () => {
  if (!loaded) return setStatus("pAddStatus", "Still loading the saved pictures. Please wait a moment.", true);
  const file = $("pNewFile").files[0];
  const price = validPrice($("pNewPrice").value);
  if (!file) return setStatus("pAddStatus", "Choose a picture first.", true);
  if (price === null) return setStatus("pAddStatus", "Type the price in rand.", true);
  setStatus("pAddStatus", "Uploading...");
  try {
    const src = await uploadPicture(file);
    state.gallery.push({
      src,
      title: $("pNewTitle").value.trim(),
      price,
      description: $("pNewDescription").value.trim(),
      galleryButton: "get",
    });
    $("pNewFile").value = "";
    $("pNewFile").dispatchEvent(new Event("change"));
    $("pNewTitle").value = "";
    $("pNewPrice").value = "";
    $("pNewDescription").value = "";
    renderGallery();
    // Saves straight away, so the picture is on the site without another click.
    savePictures("pAddStatus");
  } catch (error) {
    console.error(error);
    setStatus("pAddStatus", "The upload failed. Check your internet connection and try again.", true);
  }
});

// Saves a moment after the last change, so the Press-Ons pictures and prices never need a Save button.
function scheduleSave(key, statusId, save) {
  if (!loaded) return setStatus(statusId, "Still loading the saved content. Please wait a moment.", true);
  clearTimeout(saveTimers[key]);
  setStatus(statusId, "Saving...");
  saveTimers[key] = setTimeout(save, 700);
}

function autoSavePictures(statusId = "pressListStatus") {
  scheduleSave("pictures", statusId, () => savePictures(statusId));
}

$("pressList").addEventListener("input", () => autoSavePictures());
$("pressList").addEventListener("change", () => autoSavePictures());

// ---------- Services ----------

function renderServices() {
  const list = $("servicesList");
  list.replaceChildren();
  state.services.cards.forEach((card, cardIndex) => {
    const priceLines = card.rows.map((row, rowIndex) =>
      make("div", { class: "row" }, [
        make("input", {
          type: "text",
          placeholder: "Name",
          value: row.label,
          style: "flex:2",
          on: { input: (event) => (row.label = event.target.value) },
        }),
        make("input", {
          type: "number",
          min: "0",
          step: "1",
          placeholder: "Price (R)",
          value: row.price,
          style: "flex:1",
          on: { input: (event) => (row.price = event.target.value) },
        }),
        make("button", {
          type: "button",
          class: "small danger",
          text: "Remove",
          on: {
            click: () => {
              card.rows.splice(rowIndex, 1);
              renderServices();
            },
          },
        }),
      ]),
    );

    list.append(
      make("div", { class: "item", style: "grid-template-columns:1fr" }, [
        make("div", {}, [
          make("label", { text: "Group name" }),
          make("input", {
            type: "text",
            value: card.title,
            on: { input: (event) => (card.title = event.target.value) },
          }),
          make("label", { text: "Picture file (for example french.jpg)" }),
          make("input", {
            type: "text",
            value: card.image || "",
            on: { input: (event) => (card.image = event.target.value) },
          }),
          make("label", {}, [
            make("input", {
              type: "checkbox",
              checked: Boolean(card.bookable),
              style: "width:auto",
              on: { change: (event) => (card.bookable = event.target.checked) },
            }),
            document.createTextNode(" Customers can book these in the appointment form"),
          ]),
          make("label", { text: "Note under the prices (optional)" }),
          make("textarea", {
            value: card.note || "",
            on: { input: (event) => (card.note = event.target.value) },
          }),
          ...priceLines,
          make("div", { class: "row" }, [
            make("button", {
              type: "button",
              class: "small",
              text: "Add price line",
              on: {
                click: () => {
                  card.rows.push({ label: "", price: "" });
                  renderServices();
                },
              },
            }),
            make("button", {
              type: "button",
              class: "small danger",
              text: "Delete group",
              on: {
                click: () => {
                  if (!confirm("Delete this whole group? Press Save services to publish the change.")) return;
                  state.services.cards.splice(cardIndex, 1);
                  renderServices();
                },
              },
            }),
          ]),
        ]),
      ]),
    );
  });
}

$("addCard").addEventListener("click", () => {
  state.services.cards.push({ title: "New group", image: "", bookable: false, note: "", rows: [] });
  renderServices();
});

$("saveServices").addEventListener("click", () => {
  const cards = [];
  for (const card of state.services.cards) {
    const rows = [];
    for (const row of card.rows) {
      const price = validPrice(row.price);
      if (!row.label.trim() || price === null) {
        setStatus("servicesStatus", `Check the names and prices in "${card.title}".`, true);
        return;
      }
      rows.push({ label: row.label.trim(), price });
    }
    cards.push({
      title: card.title.trim(),
      image: (card.image || "").trim(),
      bookable: Boolean(card.bookable),
      note: (card.note || "").trim(),
      rows,
    });
  }
  saveSection("services", { cards }, "servicesStatus", "Services saved. The site shows these prices from now on.");
});

// ---------- FAQ ----------

function renderFaq() {
  const list = $("faqEditor");
  list.replaceChildren();
  state.faq.forEach((item, index) => {
    list.append(
      make("div", { class: "item", style: "grid-template-columns:1fr" }, [
        make("div", {}, [
          make("label", { text: "Question" }),
          make("input", {
            type: "text",
            value: item.question || "",
            on: { input: (event) => (item.question = event.target.value) },
          }),
          make("label", { text: "Answer" }),
          make("textarea", {
            value: item.answer || "",
            on: { input: (event) => (item.answer = event.target.value) },
          }),
          make("div", { class: "row" }, [
            make("button", { type: "button", class: "small", text: "Move up", on: { click: () => moveFaq(index, -1) } }),
            make("button", { type: "button", class: "small", text: "Move down", on: { click: () => moveFaq(index, 1) } }),
            make("button", { type: "button", class: "small danger", text: "Remove", on: { click: () => removeFaq(index) } }),
          ]),
        ]),
      ]),
    );
  });
}

function moveFaq(index, direction) {
  const target = index + direction;
  if (target < 0 || target >= state.faq.length) return;
  [state.faq[index], state.faq[target]] = [state.faq[target], state.faq[index]];
  renderFaq();
}

function removeFaq(index) {
  if (!confirm("Remove this question?")) return;
  state.faq.splice(index, 1);
  renderFaq();
}

$("addFaq").addEventListener("click", () => {
  state.faq.push({ question: "", answer: "" });
  renderFaq();
});

$("saveFaq").addEventListener("click", () => {
  if (!loaded) return setStatus("faqStatus", "Still loading the saved content. Please wait a moment.", true);
  const items = [];
  for (const item of state.faq) {
    const question = (item.question || "").trim();
    const answer = (item.answer || "").trim();
    if (!question || !answer) return setStatus("faqStatus", "Each question needs both a question and an answer. Fill it in or remove it.", true);
    items.push({ question, answer });
  }
  saveSection("faq", { items }, "faqStatus", "FAQ saved. The Contact page shows it from now on.");
});

// ---------- Bookings ----------
// Each booking's rating link is in its appointment email. It opens once the appointment starts.

function appointmentStart(booking) {
  const start = new Date(booking.date + "T" + booking.time + ":00").getTime();
  return Number.isFinite(start) ? start : 0;
}

async function loadBookings() {
  setStatus("bookingStatus", "Loading bookings...");
  try {
    const snapshot = await withTimeout(getDocs(collection(db, "bookings")), 15000, "Loading bookings took too long.");
    const bookings = snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() }));
    bookings.sort((a, b) => appointmentStart(b) - appointmentStart(a));
    renderBookings(bookings);
    setStatus("bookingStatus", bookings.length ? "" : "No bookings yet.");
  } catch (error) {
    console.error(error);
    setStatus("bookingStatus", "Could not load bookings. Check your internet connection and try again.", true);
  }
}

function renderBookings(bookings) {
  const list = $("bookingList");
  list.replaceChildren();
  bookings.forEach((booking) => {
    const group = booking.group || String(booking.service || "").split("\u2013")[0].trim();
    list.append(
      make("div", { class: "item", style: "grid-template-columns:1fr" }, [
        make("div", {}, [
          make("p", { text: booking.name + " · " + group, style: "font-weight:600;margin:0" }),
          make("p", { text: (booking.date || "") + " at " + (booking.time || "") + " · " + (booking.phone || ""), style: "margin:4px 0", class: "status" }),
          make("p", { text: "Rating code: " + (booking.rateCode || booking.id) + " (customer enters it on the Rate service page)", style: "margin:4px 0;overflow-wrap:anywhere;", class: "status" }),
        ]),
      ]),
    );
  });
}

$("refreshBookings").addEventListener("click", loadBookings);

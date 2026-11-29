// Loads the prices, services, pictures and FAQ from Firebase, then starts the site (app.js).
// If Firebase is slow or unreachable, the built-in content in content-defaults.js is used instead.
// window.DB gives app.js the Firebase functions it needs to save bookings and ratings, and read ratings.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.1/firebase-app.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  query,
  where,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.1/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
import { DEFAULT_SITE } from "./content-defaults.js";

const TIMEOUT_MS = 4000;

// The loading screen in index.html covers the page until app.js is ready, so taps and scrolls wait.
const loadingScreen = document.getElementById("siteLoading");
const loadingText = document.getElementById("siteLoadingText");
function hideSiteLoading() {
  if (!loadingScreen) return;
  loadingScreen.remove();
  document.documentElement.classList.remove("site-loading");
}
window.hideSiteLoading = hideSiteLoading;
if (loadingScreen) {
  const blockGesture = (event) => event.preventDefault();
  loadingScreen.addEventListener("touchmove", blockGesture, { passive: false });
  loadingScreen.addEventListener("wheel", blockGesture, { passive: false });
  setTimeout(() => {
    if (loadingScreen.isConnected && loadingText) loadingText.textContent = "This is taking longer than usual. Please wait, or refresh the page.";
  }, 8000);
}
const db = getFirestore(initializeApp(firebaseConfig));
window.DB = { db, doc, getDoc, setDoc, collection, getDocs, query, where, serverTimestamp };

async function fetchSite() {
  const [gallery, services, pressons, faq] = await Promise.all([
    getDoc(doc(db, "site", "gallery")),
    getDoc(doc(db, "site", "services")),
    getDoc(doc(db, "site", "pressons")),
    getDoc(doc(db, "site", "faq")),
  ]);
  return {
    gallery: gallery.exists() && gallery.data().items ? gallery.data().items : DEFAULT_SITE.gallery,
    services: services.exists() ? services.data() : DEFAULT_SITE.services,
    pressOnPrices: pressons.exists() && pressons.data().prices ? pressons.data().prices : DEFAULT_SITE.pressons.prices,
    faq: faq.exists() && faq.data().items ? faq.data().items : DEFAULT_SITE.faq,
  };
}

function timeout(ms) {
  return new Promise((resolve) => setTimeout(() => resolve(null), ms));
}

async function start() {
  let site = null;
  try {
    site = await Promise.race([fetchSite(), timeout(TIMEOUT_MS)]);
  } catch (error) {
    console.warn("Could not load site content from Firebase, using built-in content.", error);
  }
  window.SITE = site || {
    gallery: DEFAULT_SITE.gallery,
    services: DEFAULT_SITE.services,
    pressOnPrices: DEFAULT_SITE.pressons.prices,
    faq: DEFAULT_SITE.faq,
  };
  const script = document.createElement("script");
  script.src = "app.js";
  script.onerror = () => {
    if (loadingText) loadingText.textContent = "The site could not load. Please check your connection and refresh the page.";
  };
  document.body.appendChild(script);
}

start();

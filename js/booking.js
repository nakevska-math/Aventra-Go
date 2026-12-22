/* =========================================
   Aventra Go — booking form on the home page
   Saves a new booking in the Supabase "bookings" table.

   Security lives in the database, not here:
   - RLS "Customers can create own bookings": user_id must be the logged-in user.
   - Trigger handle_booking_change: sets status = Pending, admin_comment = null
     and calculates total_price = tour price × travelers.
   The checks below only give the user friendly messages.
   ========================================= */

import { supabase } from "./supabaseClient.js";

const $ = (sel, ctx = document) => ctx.querySelector(sel);

const form = $("#booking-form");
const fields = $("#booking-fields");
const loginBox = $("#booking-login");
const tourSelect = $("#tour");
const travelersInput = $("#travelers");
const phoneInput = $("#phone");
const noteInput = $("#note");
const terms = $("#terms");
const termsError = $("#terms-error");
const summary = $("#price-summary");
const summaryTour = $("#summary-tour");
const summaryDates = $("#summary-dates");
const summaryTravelers = $("#summary-travelers");
const summaryTotal = $("#summary-total");
const submitHint = $("#submit-hint");
const message = $("#booking-message");
const submitBtn = $("#booking-submit");
const success = $("#form-success");
const successText = $("#success-text");

const MAX_TRAVELERS = 20;
const MAX_NOTE = 500;
const PHONE_PATTERN = /^[+\d\s()-]{6,}$/;

let tours = [];          // tours that can still be booked (start date today or later, or no date)
let toursLoaded = false;
let toursFailed = false;
let user = null;         // the logged-in user, or null
let pendingTourId = null; // a "Book" click that came before the tours were loaded
let saving = false;

/* ---------- Formatting helpers ---------- */
const priceFormat = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

function formatDate(value) {
  if (!value) return "Flexible dates";
  return dateFormat.format(new Date(`${value}T00:00:00`)); // local date, so the day does not shift
}

// The tours table has start_date and days, but no end date: end = start + days - 1
function formatDates(tour) {
  if (!tour.start_date) return "Flexible dates";
  if (!tour.days || tour.days <= 1) return formatDate(tour.start_date);
  const end = new Date(`${tour.start_date}T00:00:00`);
  end.setDate(end.getDate() + tour.days - 1);
  return `${formatDate(tour.start_date)} – ${dateFormat.format(end)} (${tour.days} days)`;
}

function destinationLabel(dest) {
  if (!dest) return "Other";
  return dest.country ? `${dest.name}, ${dest.country}` : dest.name;
}

// Today as "YYYY-MM-DD" in the user's own time zone
function todayString() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().split("T")[0];
}

/* ---------- Errors and messages ---------- */
function setError(input, text) {
  const field = input.closest(".field");
  field.classList.add("has-error");
  $(".error", field).textContent = text;
  input.setAttribute("aria-invalid", "true");
}

function clearError(input) {
  const field = input.closest(".field");
  field.classList.remove("has-error");
  $(".error", field).textContent = "";
  input.removeAttribute("aria-invalid");
}

function showMessage(text) {
  message.textContent = text;
  message.hidden = false;
}

function hideMessage() {
  message.hidden = true;
}

/* ---------- Form state: logged in? tours loaded? ---------- */
function updateFormState() {
  loginBox.hidden = Boolean(user);
  // fieldset.disabled turns off every field and the button inside it
  fields.disabled = !user || !toursLoaded || toursFailed;
  if (toursFailed) showMessage("Could not load tours. Please try again.");
  updateSubmitHint();
}

// Short reason under the button while it is greyed out
function updateSubmitHint() {
  let text = "";
  if (saving) text = "Sending your booking, please wait…";
  else if (toursFailed) text = "The button is off because the tours could not be loaded. Please refresh the page.";
  else if (user && !toursLoaded) text = "The button turns on as soon as the tours are loaded.";
  submitHint.textContent = text;
  submitHint.hidden = !text;
}

/* ---------- Tour dropdown ---------- */
function findTour(id) {
  return tours.find((t) => t.id === id);
}

function renderTourOptions() {
  const first = new Option("Select a tour", "");
  const options = tours.map((t) =>
    // new Option() sets the text safely: text from the database is never read as HTML
    new Option(`${t.title} — ${destinationLabel(t.destination)} — ${formatDate(t.start_date)}`, t.id)
  );
  tourSelect.replaceChildren(first, ...options);
}

function updateSummary() {
  const tour = findTour(tourSelect.value);
  const travelers = Number(travelersInput.value);
  if (!tour) {
    summary.hidden = true;
    return;
  }
  const people = Number.isInteger(travelers) && travelers >= 1 ? travelers : 1;
  // textContent: text from the database is never read as HTML
  summaryTour.textContent = `${tour.title} — ${destinationLabel(tour.destination)}`;
  summaryDates.textContent = formatDates(tour);
  summaryTravelers.textContent =
    `${people} × ${priceFormat.format(tour.price)} per person`;
  summaryTotal.textContent = priceFormat.format(tour.price * people);
  summary.hidden = false;
}

// Called by a "Book" button on a destination flip card (see js/destinations.js)
function chooseTour(id) {
  if (!toursLoaded) {
    pendingTourId = id; // chosen as soon as the tours arrive
    return;
  }
  clearError(tourSelect);
  if (findTour(id)) {
    tourSelect.value = id;
  } else {
    // Not in the dropdown: the tour has already started
    tourSelect.value = "";
    setError(tourSelect, "This tour has already started. Please choose another tour.");
  }
  updateSummary();
}

async function loadTours() {
  const { data, error } = await supabase
    .from("tours")
    .select("id, title, price, start_date, days, destination:destinations(name, country)")
    .order("start_date", { ascending: true, nullsFirst: false }); // soonest first, no date last

  if (error) {
    console.error("Could not load tours for the booking form:", error);
    toursFailed = true;
    tourSelect.replaceChildren(new Option("Could not load tours", ""));
    updateFormState();
    return;
  }

  // Hide tours that have already started (browser only, see spec/booking-form.md)
  const today = todayString();
  tours = data.filter((t) => !t.start_date || t.start_date >= today);
  toursLoaded = true;
  renderTourOptions();
  updateFormState();

  if (pendingTourId) {
    chooseTour(pendingTourId);
    pendingTourId = null;
  }
}

/* ---------- Validation (browser only, for friendly messages) ---------- */
function validate() {
  let valid = true;
  [tourSelect, travelersInput, phoneInput, noteInput].forEach(clearError);
  termsError.textContent = "";

  if (!findTour(tourSelect.value)) {
    setError(tourSelect, "Please choose a tour.");
    valid = false;
  }

  const travelers = Number(travelersInput.value);
  if (travelersInput.value.trim() === "" || !Number.isInteger(travelers) || travelers < 1 || travelers > MAX_TRAVELERS) {
    setError(travelersInput, `Please enter a whole number from 1 to ${MAX_TRAVELERS}.`);
    valid = false;
  }

  const phone = phoneInput.value.trim();
  if (!phone) {
    setError(phoneInput, "Please enter your phone number.");
    valid = false;
  } else if (!PHONE_PATTERN.test(phone)) {
    setError(phoneInput, "Please enter a valid phone number (digits, spaces, +, - and brackets).");
    valid = false;
  }

  if (noteInput.value.trim().length > MAX_NOTE) {
    setError(noteInput, `The note can be at most ${MAX_NOTE} characters.`);
    valid = false;
  }

  if (!terms.checked) {
    termsError.textContent = "Please agree so we can contact you.";
    valid = false;
  }
  return valid;
}

/* ---------- Submit ---------- */
function setSaving(on) {
  saving = on;
  submitBtn.disabled = on;
  // change only the text, so the arrow icon stays
  (submitBtn.querySelector(".btn-arrow-label") || submitBtn).textContent = on ? "Sending…" : "Book this trip";
  updateSubmitHint();
}

function resetForm() {
  form.reset(); // phone and note become empty, travelers goes back to 1
  [tourSelect, travelersInput, phoneInput, noteInput].forEach(clearError);
  termsError.textContent = "";
  hideMessage();
  updateSummary();
}

async function handleSubmit(e) {
  e.preventDefault();
  if (saving) return; // the booking is already being sent
  hideMessage();

  if (!validate()) {
    const firstError = $(".has-error input, .has-error select, .has-error textarea", form) || terms;
    firstError.focus();
    return;
  }

  setSaving(true);

  // The session may have ended in another tab
  const { data: sessionData } = await supabase.auth.getSession();
  const session = sessionData.session;
  if (!session) {
    setSaving(false);
    user = null;
    updateFormState();
    loginBox.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }

  const tour = findTour(tourSelect.value);
  const note = noteInput.value.trim();

  // Only these columns are sent. status, admin_comment and total_price are set by the database.
  const { data, error } = await supabase
    .from("bookings")
    .insert({
      user_id: session.user.id,
      tour_id: tour.id,
      travelers: Number(travelersInput.value),
      phone: phoneInput.value.trim(),
      note: note || null,
    })
    .select("id, status, total_price")
    .single();

  setSaving(false);

  if (error) {
    console.error("Could not save the booking:", error);
    showMessage("Could not save your booking. Please try again.");
    return;
  }

  successText.replaceChildren(
    `${tour.title} · status ${data.status}`,
    document.createElement("br"),
    "Total: "
  );
  const total = document.createElement("strong");
  total.className = "form-success-total";
  total.textContent = priceFormat.format(data.total_price);
  successText.append(total);
  resetForm();
  success.hidden = false;
}

/* ---------- Events ---------- */
tourSelect.addEventListener("change", () => { clearError(tourSelect); updateSummary(); });
travelersInput.addEventListener("input", () => { clearError(travelersInput); updateSummary(); });
phoneInput.addEventListener("input", () => clearError(phoneInput));
noteInput.addEventListener("input", () => clearError(noteInput));
terms.addEventListener("change", () => { termsError.textContent = ""; });
form.addEventListener("submit", handleSubmit);

$("#form-reset").addEventListener("click", () => {
  success.hidden = true;
  tourSelect.focus();
});

// "Book" buttons on tour cards. One listener on the page also works for
// cards that js/destinations.js adds later, after the data arrives from Supabase.
document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-tour-id]");
  if (btn) chooseTour(btn.dataset.tourId);
});

// Keep the price up to date when the number of travelers changes
travelersInput.addEventListener("change", updateSummary);

// Logged in or out (also when it changes in another tab)
supabase.auth.onAuthStateChange((event, session) => {
  user = session ? session.user : null;
  updateFormState();
});

loadTours().catch((err) => {
  console.error(err);
  toursFailed = true;
  updateFormState();
});

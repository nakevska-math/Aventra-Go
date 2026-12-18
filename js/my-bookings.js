/* =========================================
   Aventra Go — My bookings page
   Shows the logged-in user's own bookings. Pending bookings can be
   edited (travelers, phone, note) or deleted.

   Security lives in the database, not here:
   - RLS "Customers can read own bookings": only own rows are returned.
   - RLS "Customers can update / delete own pending bookings": only own
     bookings, and only while the status is Pending.
   - Trigger handle_booking_change: calculates total_price again and blocks
     changes to status and admin_comment.
   The checks below only give the user friendly messages.
   ========================================= */

import { supabase } from "./supabaseClient.js";

const $ = (sel, ctx = document) => ctx.querySelector(sel);

const list = $("#bookings-list");
const statusEl = $("#bookings-status");
const messageEl = $("#bookings-message");

const MAX_TRAVELERS = 20;
const MAX_NOTE = 500;
const PHONE_PATTERN = /^[+\d\s()-]{6,}$/;

const BOOKING_COLUMNS =
  "id, tour_id, travelers, phone, note, total_price, status, admin_comment, created_at, " +
  "tour:tours(title, start_date, destination:destinations(name, country))";

let user = null;
let bookings = [];
let editingId = null; // the booking whose edit form is open
let busy = false;     // a save or delete is running

/* ---------- Formatting helpers ---------- */
const priceFormat = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

function formatTourDate(value) {
  if (!value) return "Flexible dates";
  return dateFormat.format(new Date(`${value}T00:00:00`)); // local date, so the day does not shift
}

function destinationLabel(dest) {
  if (!dest) return "Other";
  return dest.country ? `${dest.name}, ${dest.country}` : dest.name;
}

// Small helper: create an element with a class and text
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text; // textContent: text from the database is never run as HTML
  return node;
}

/* ---------- Page messages ---------- */
function showMessage(text, type = "success") {
  messageEl.textContent = text;
  messageEl.className = `auth-message auth-message--${type}`;
  messageEl.hidden = false;
}

function hideMessage() {
  messageEl.hidden = true;
}

function showStatus(text, withLink = false) {
  statusEl.replaceChildren(el("p", null, text));
  if (withLink) {
    const link = el("a", "btn btn-small", "Browse tours");
    link.href = "/#destinations";
    statusEl.append(link);
  }
  statusEl.hidden = false;
}

/* ---------- Drawing ---------- */
function detail(label, value) {
  const wrap = el("div");
  wrap.append(el("dt", null, label), el("dd", null, value));
  return wrap;
}

function field(id, label, input) {
  const wrap = el("div", "field");
  const lab = el("label", null, label);
  lab.htmlFor = id;
  input.id = id;
  wrap.append(lab, input, el("small", "error"));
  return wrap;
}

function renderEditForm(booking) {
  const form = el("form", "booking-edit");
  form.noValidate = true;

  const travelers = el("input");
  travelers.type = "number";
  travelers.min = "1";
  travelers.max = String(MAX_TRAVELERS);
  travelers.step = "1";
  travelers.value = booking.travelers;
  travelers.name = "travelers";

  const phone = el("input");
  phone.type = "tel";
  phone.value = booking.phone;
  phone.name = "phone";

  const note = el("textarea");
  note.rows = 3;
  note.value = booking.note || "";
  note.name = "note";

  const row = el("div", "form-row");
  row.append(
    field(`travelers-${booking.id}`, "Travelers *", travelers),
    field(`phone-${booking.id}`, "Phone *", phone)
  );

  const actions = el("div", "booking-card-actions");
  const save = el("button", "btn btn-small", "Save");
  save.type = "submit";
  const cancel = el("button", "btn btn-small btn-ghost", "Cancel editing");
  cancel.type = "button";
  cancel.addEventListener("click", () => { editingId = null; render(); });
  actions.append(save, cancel);

  form.append(row, field(`note-${booking.id}`, "Note", note), actions);

  [travelers, phone, note].forEach((input) => input.addEventListener("input", () => clearError(input)));
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    saveBooking(booking, form, { travelers, phone, note }, save);
  });
  return form;
}

function renderCard(booking) {
  const tour = booking.tour || {};
  const card = el("article", "booking-card");

  const head = el("div", "booking-card-head");
  const titleWrap = el("div");
  titleWrap.append(
    el("h2", "booking-card-title", tour.title || "Tour"),
    el("p", "booking-card-dest", destinationLabel(tour.destination))
  );
  const status = el("span", `status-badge status-badge--${booking.status.toLowerCase()}`, booking.status);
  head.append(titleWrap, status);
  card.append(head);

  const details = el("dl", "booking-details");
  details.append(
    detail("Start date", formatTourDate(tour.start_date)),
    detail("Travelers", String(booking.travelers)),
    detail("Total price", priceFormat.format(booking.total_price)),
    detail("Phone", booking.phone)
  );
  card.append(details);

  if (booking.note) {
    card.append(el("p", "booking-note", `Note: ${booking.note}`));
  }

  if (booking.admin_comment) {
    const comment = el("div", "admin-comment");
    comment.append(el("h3", null, "Comment from Aventra Go"), el("p", null, booking.admin_comment));
    card.append(comment);
  }

  card.append(el("p", "booked-on", `Booked on ${dateFormat.format(new Date(booking.created_at))}`));

  // Edit and Delete only while Pending (the database checks this too)
  if (booking.status === "Pending") {
    if (editingId === booking.id) {
      card.append(renderEditForm(booking));
    } else {
      const actions = el("div", "booking-card-actions");
      const edit = el("button", "btn btn-small btn-ghost", "Edit");
      edit.type = "button";
      edit.addEventListener("click", () => {
        hideMessage();
        editingId = booking.id;
        render();
        const first = list.querySelector(".booking-edit input");
        if (first) first.focus();
      });
      const del = el("button", "btn btn-small btn-danger", "Delete");
      del.type = "button";
      del.addEventListener("click", () => deleteBooking(booking, del));
      actions.append(edit, del);
      card.append(actions);
    }
  }
  return card;
}

function render() {
  list.replaceChildren(...bookings.map(renderCard));
  if (bookings.length === 0) showStatus("You have no bookings yet.", true);
  else statusEl.hidden = true;
}

/* ---------- Load ---------- */
async function loadBookings() {
  const { data, error } = await supabase
    .from("bookings")
    .select(BOOKING_COLUMNS)
    .eq("user_id", user.id) // an admin may read all bookings; this page shows only their own
    .order("created_at", { ascending: false }); // newest first

  if (error) {
    console.error("Could not load bookings:", error);
    list.replaceChildren();
    showStatus("Could not load your bookings. Please try again.");
    return;
  }
  bookings = data;
  editingId = null;
  render();
}

// The booking was not Pending any more (an admin changed it): nothing was saved
async function notChangeable() {
  await loadBookings();
  showMessage("This booking can no longer be changed.", "error");
}

/* ---------- Edit ---------- */
function setError(input, text) {
  const wrap = input.closest(".field");
  wrap.classList.add("has-error");
  $(".error", wrap).textContent = text;
  input.setAttribute("aria-invalid", "true");
}

function clearError(input) {
  const wrap = input.closest(".field");
  wrap.classList.remove("has-error");
  $(".error", wrap).textContent = "";
  input.removeAttribute("aria-invalid");
}

function validate({ travelers, phone, note }) {
  let valid = true;
  [travelers, phone, note].forEach(clearError);

  const count = Number(travelers.value);
  if (travelers.value.trim() === "" || !Number.isInteger(count) || count < 1 || count > MAX_TRAVELERS) {
    setError(travelers, `Please enter a whole number from 1 to ${MAX_TRAVELERS}.`);
    valid = false;
  }
  const phoneValue = phone.value.trim();
  if (!phoneValue) {
    setError(phone, "Please enter your phone number.");
    valid = false;
  } else if (!PHONE_PATTERN.test(phoneValue)) {
    setError(phone, "Please enter a valid phone number (digits, spaces, +, - and brackets).");
    valid = false;
  }
  if (note.value.trim().length > MAX_NOTE) {
    setError(note, `The note can be at most ${MAX_NOTE} characters.`);
    valid = false;
  }
  return valid;
}

async function saveBooking(booking, form, inputs, saveBtn) {
  if (busy) return;
  hideMessage();
  if (!validate(inputs)) {
    const firstError = $(".has-error input, .has-error textarea", form);
    if (firstError) firstError.focus();
    return;
  }

  busy = true;
  saveBtn.disabled = true;
  saveBtn.textContent = "Saving…";

  // Only these three columns are sent. The database calculates total_price again.
  const { data, error } = await supabase
    .from("bookings")
    .update({
      travelers: Number(inputs.travelers.value),
      phone: inputs.phone.value.trim(),
      note: inputs.note.value.trim() || null,
    })
    .eq("id", booking.id)
    .eq("status", "Pending")
    .select(BOOKING_COLUMNS);

  busy = false;

  if (error) {
    console.error("Could not save the booking:", error);
    saveBtn.disabled = false;
    saveBtn.textContent = "Save";
    showMessage("Could not save your changes. Please try again.", "error");
    return;
  }
  if (data.length === 0) {
    await notChangeable();
    return;
  }

  bookings = bookings.map((b) => (b.id === booking.id ? data[0] : b));
  editingId = null;
  render();
  showMessage("Booking updated.");
}

/* ---------- Delete ---------- */
async function deleteBooking(booking, button) {
  if (busy) return;
  hideMessage();
  const title = booking.tour ? booking.tour.title : "this tour";
  if (!window.confirm(`Delete this booking for ${title}? This cannot be undone.`)) return;

  busy = true;
  button.disabled = true;

  const { data, error } = await supabase
    .from("bookings")
    .delete()
    .eq("id", booking.id)
    .eq("status", "Pending")
    .select("id");

  busy = false;

  if (error) {
    console.error("Could not delete the booking:", error);
    button.disabled = false;
    showMessage("Could not delete the booking. Please try again.", "error");
    return;
  }
  if (data.length === 0) {
    await notChangeable();
    return;
  }

  bookings = bookings.filter((b) => b.id !== booking.id);
  if (editingId === booking.id) editingId = null;
  render();
  showMessage("Booking deleted.");
}

/* ---------- Start ---------- */
// Not logged in? Go to the login page before any booking data is loaded.
const { data: sessionData } = await supabase.auth.getSession();
if (!sessionData.session) {
  window.location.replace("/login.html");
} else {
  user = sessionData.session.user;

  // Log out (here or in another tab) -> home page
  supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") window.location.replace("/");
  });

  loadBookings().catch((err) => {
    console.error(err);
    showStatus("Could not load your bookings. Please try again.");
  });
}

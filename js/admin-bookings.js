/* =========================================
   Aventra Go — Admin bookings page
   Shows every booking from every customer to an admin. The admin can
   filter the list and change the status and the comment of a booking.

   Security lives in the database, not here:
   - is_admin(): true only for users whose profiles.role is 'admin'.
   - RLS "Admins can read all bookings" / "Admins can read all profiles":
     only an admin gets every booking and every customer name. A customer
     gets only their own rows, even if they open this page.
   - RLS "Admins can update all bookings" and trigger handle_booking_change:
     only an admin can change status and admin_comment. The trigger keeps
     total_price unless travelers or tour_id change (005_lock_booking_price.sql).
   The role check and the checks below only give friendly messages.
   ========================================= */

import { supabase } from "./supabaseClient.js";

const $ = (sel, ctx = document) => ctx.querySelector(sel);

const list = $("#bookings-list");
const statusEl = $("#bookings-status");
const messageEl = $("#bookings-message");
const filtersEl = $("#admin-filters");
const countEl = $("#admin-count");
const statusFilter = $("#filter-status");
const destinationFilter = $("#filter-destination");
const tourFilter = $("#filter-tour");
const tabsEl = $("#admin-tabs");

const OTHER_DESTINATION = "other"; // filter value for tours with no destination

const STATUSES = ["Pending", "Confirmed", "Cancelled"];
const MAX_COMMENT = 500;

const BOOKING_COLUMNS =
  "id, user_id, tour_id, travelers, phone, note, total_price, status, admin_comment, created_at, updated_at, " +
  "customer:profiles(full_name), " +
  "tour:tours(title, start_date, destination_id, destination:destinations(name, country))";

let bookings = [];
let managingId = null; // the booking whose Manage form is open
let busy = false;      // a save is running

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

function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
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

function showStatus(text, button) {
  statusEl.replaceChildren(el("p", null, text));
  if (button) statusEl.append(button);
  statusEl.hidden = false;
}

/* ---------- Filters ---------- */
function filteredBookings() {
  const status = statusFilter.value;
  const destination = destinationFilter.value;
  const tourId = tourFilter.value;
  return bookings.filter((b) => {
    const destinationId = (b.tour && b.tour.destination_id) || OTHER_DESTINATION;
    return (
      (!status || b.status === status) &&
      (!destination || destinationId === destination) &&
      (!tourId || b.tour_id === tourId)
    );
  });
}

function clearFiltersButton() {
  const button = el("button", "btn btn-small", "Clear filters");
  button.type = "button";
  button.addEventListener("click", () => {
    statusFilter.value = "";
    destinationFilter.value = "";
    tourFilter.value = "";
    render();
  });
  return button;
}

// Every destination that has at least one tour, sorted by name; "Other" last, only when needed
function fillDestinationFilter(tours) {
  const destinations = new Map();
  let hasOther = false;
  tours.forEach((tour) => {
    if (tour.destination_id && tour.destination) destinations.set(tour.destination_id, destinationLabel(tour.destination));
    else hasOther = true;
  });

  destinationFilter.replaceChildren(el("option", null, "All destinations"));
  destinationFilter.firstChild.value = "";
  [...destinations.entries()]
    .sort((a, b) => a[1].localeCompare(b[1]))
    .forEach(([id, label]) => {
      const option = el("option", null, label);
      option.value = id;
      destinationFilter.append(option);
    });
  if (hasOther) {
    const option = el("option", null, "Other");
    option.value = OTHER_DESTINATION;
    destinationFilter.append(option);
  }
}

function fillTourFilter(tours) {
  tourFilter.replaceChildren(el("option", null, "All tours"));
  tourFilter.firstChild.value = "";
  tours.forEach((tour) => {
    const option = el("option", null, tour.title);
    option.value = tour.id;
    tourFilter.append(option);
  });
}

/* ---------- Form helpers ---------- */
function field(id, label, input) {
  const wrap = el("div", "field");
  const lab = el("label", null, label);
  lab.htmlFor = id;
  input.id = id;
  wrap.append(lab, input, el("small", "error"));
  return wrap;
}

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

/* ---------- Drawing ---------- */
function detail(label, value) {
  const wrap = el("div");
  wrap.append(el("dt", null, label), el("dd", null, value));
  return wrap;
}

function renderManageForm(booking) {
  const form = el("form", "booking-edit");
  form.noValidate = true;

  const status = el("select");
  STATUSES.forEach((value) => {
    const option = el("option", null, value);
    option.value = value;
    status.append(option);
  });
  status.value = booking.status;

  const comment = el("textarea");
  comment.rows = 3;
  comment.value = booking.admin_comment || "";
  comment.placeholder = "Shown to the customer on My bookings";

  const statusField = field(`status-${booking.id}`, "Status *", status);
  const commentField = field(`comment-${booking.id}`, "Comment", comment);

  // The comment is required for Cancelled: show it in the label
  const commentLabel = $("label", commentField);
  const updateCommentLabel = () => {
    commentLabel.textContent = status.value === "Cancelled" ? "Comment *" : "Comment";
  };
  updateCommentLabel();

  const actions = el("div", "booking-card-actions");
  const save = el("button", "btn btn-small", "Save");
  save.type = "submit";
  const cancel = el("button", "btn btn-small btn-ghost", "Cancel");
  cancel.type = "button";
  cancel.addEventListener("click", () => { managingId = null; render(); });
  actions.append(save, cancel);

  form.append(statusField, commentField, actions);

  status.addEventListener("change", () => { clearError(status); clearError(comment); updateCommentLabel(); });
  comment.addEventListener("input", () => clearError(comment));
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    saveBooking(booking, form, { status, comment }, save);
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
    detail("Customer", (booking.customer && booking.customer.full_name) || "Unknown customer"),
    detail("Phone", booking.phone),
    detail("Start date", formatTourDate(tour.start_date)),
    detail("Travelers", String(booking.travelers)),
    detail("Total price", priceFormat.format(booking.total_price))
  );
  card.append(details);

  if (booking.note) {
    const note = el("div", "customer-note");
    note.append(el("h3", null, "Note from customer"), el("p", null, booking.note));
    card.append(note);
  }

  if (booking.admin_comment) {
    const comment = el("div", "admin-comment");
    comment.append(el("h3", null, "Your comment"), el("p", null, booking.admin_comment));
    card.append(comment);
  }

  const bookedOn = dateFormat.format(new Date(booking.created_at));
  const updatedOn = booking.updated_at ? dateFormat.format(new Date(booking.updated_at)) : bookedOn;
  const dates = updatedOn === bookedOn ? `Booked on ${bookedOn}` : `Booked on ${bookedOn} · Updated on ${updatedOn}`;
  card.append(el("p", "booked-on", dates));

  if (managingId === booking.id) {
    card.append(renderManageForm(booking));
  } else {
    const actions = el("div", "booking-card-actions");
    const manage = el("button", "btn btn-small btn-ghost", "Manage");
    manage.type = "button";
    manage.addEventListener("click", () => {
      hideMessage();
      managingId = booking.id;
      render();
      const first = list.querySelector(".booking-edit select");
      if (first) first.focus();
    });
    actions.append(manage);
    card.append(actions);
  }
  return card;
}

function render() {
  const shown = filteredBookings();
  list.replaceChildren(...shown.map(renderCard));

  if (bookings.length === 0) {
    countEl.hidden = true;
    showStatus("There are no bookings yet.");
    return;
  }

  const pending = shown.filter((b) => b.status === "Pending").length;
  countEl.textContent = `Showing ${plural(shown.length, "booking")} (${pending} Pending)`;
  countEl.hidden = false;

  if (shown.length === 0) showStatus("No bookings match these filters.", clearFiltersButton());
  else statusEl.hidden = true;
}

/* ---------- Load ---------- */
async function loadBookings() {
  const { data, error } = await supabase
    .from("bookings")
    .select(BOOKING_COLUMNS)
    .order("created_at", { ascending: false }); // newest first

  if (error) {
    console.error("Could not load bookings:", error);
    list.replaceChildren();
    countEl.hidden = true;
    showStatus("Could not load bookings. Please try again.");
    return;
  }
  bookings = data;
  managingId = null;
  render();
}

async function loadTours() {
  const { data, error } = await supabase
    .from("tours")
    .select("id, title, start_date, destination_id, destination:destinations(name, country)")
    .order("start_date", { ascending: true, nullsFirst: false });

  if (error) {
    console.error("Could not load tours for the filters:", error);
    return; // the list still works, only with "All destinations" and "All tours"
  }
  fillDestinationFilter(data);
  fillTourFilter(data);
}

/* ---------- Save status and comment ---------- */
function validate({ status, comment }) {
  let valid = true;
  [status, comment].forEach(clearError);

  if (!STATUSES.includes(status.value)) {
    setError(status, "Please choose a status.");
    valid = false;
  }
  const text = comment.value.trim();
  if (text.length > MAX_COMMENT) {
    setError(comment, `The comment can be at most ${MAX_COMMENT} characters.`);
    valid = false;
  } else if (status.value === "Cancelled" && !text) {
    setError(comment, "Please add a comment when cancelling a booking.");
    valid = false;
  }
  return valid;
}

async function saveBooking(booking, form, inputs, saveBtn) {
  if (busy) return;
  hideMessage();
  if (!validate(inputs)) {
    const firstError = $(".has-error select, .has-error textarea", form);
    if (firstError) firstError.focus();
    return;
  }

  busy = true;
  saveBtn.disabled = true;
  saveBtn.textContent = "Saving…";

  // Only these two columns are sent. total_price stays the same (trigger).
  const { data, error } = await supabase
    .from("bookings")
    .update({
      status: inputs.status.value,
      admin_comment: inputs.comment.value.trim() || null,
    })
    .eq("id", booking.id)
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
    // The customer deleted it meanwhile (or this user is no longer an admin)
    await loadBookings();
    showMessage("This booking no longer exists.", "error");
    return;
  }

  bookings = bookings.map((b) => (b.id === booking.id ? data[0] : b));
  managingId = null;
  render();
  showMessage("Booking updated.");
}

/* ---------- Start ---------- */
async function start(user) {
  // Is this user an admin? (RLS lets every user read their own profile)
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    console.error("Could not read the profile:", error);
    showStatus("Could not load bookings. Please try again.");
    return;
  }

  if (!profile || profile.role !== "admin") {
    const back = el("a", "btn btn-small", "Back to home");
    back.href = "/";
    showStatus("You do not have access to this page.", back);
    return;
  }

  tabsEl.hidden = false;
  filtersEl.hidden = false;
  [statusFilter, destinationFilter, tourFilter].forEach((select) =>
    select.addEventListener("change", () => { managingId = null; hideMessage(); render(); })
  );

  await Promise.all([loadTours(), loadBookings()]);
}

// Not logged in? Go to the login page before any booking data is loaded.
const { data: sessionData } = await supabase.auth.getSession();
if (!sessionData.session) {
  window.location.replace("/login.html");
} else {
  // Log out (here or in another tab) -> home page
  supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") window.location.replace("/");
  });

  start(sessionData.session.user).catch((err) => {
    console.error(err);
    showStatus("Could not load bookings. Please try again.");
  });
}

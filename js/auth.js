/* =========================================
   Aventra Go — authentication
   Sign up, log in, log out (Supabase Auth, email + password)
   and the user area in the header.
   Used on index.html, login.html, signup.html, my-bookings.html,
   admin-dashboard.html and admin-bookings.html.
   ========================================= */

import { supabase } from "./supabaseClient.js";

const $ = (sel, ctx = document) => ctx.querySelector(sel);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 6;

/* ---------- Friendly error messages ---------- */
function friendlyError(error) {
  const msg = (error && error.message) || "";
  if (/invalid login credentials/i.test(msg)) return "Wrong email or password.";
  if (/email not confirmed/i.test(msg)) return "Please confirm your email first. Check your inbox.";
  if (/already registered/i.test(msg)) return "An account with this email already exists. Please log in.";
  if (/rate limit|too many/i.test(msg)) return "Too many attempts. Please wait a minute and try again.";
  if (/password/i.test(msg)) return msg;
  return "Something went wrong. Please try again.";
}

/* ---------- Form helpers ---------- */
function setError(input, message) {
  const field = input.closest(".field");
  field.classList.add("has-error");
  $(".error", field).textContent = message;
  input.setAttribute("aria-invalid", "true");
}

function clearError(input) {
  const field = input.closest(".field");
  field.classList.remove("has-error");
  $(".error", field).textContent = "";
  input.removeAttribute("aria-invalid");
}

function showMessage(text, type = "error") {
  const box = $("#auth-message");
  box.textContent = text;
  box.className = `auth-message auth-message--${type}`;
  box.hidden = false;
}

function hideMessage() {
  const box = $("#auth-message");
  if (box) box.hidden = true;
}

function setLoading(form, loading, label) {
  const button = $('button[type="submit"]', form);
  // Arrow buttons: change only the text, so the arrow icon stays
  const textEl = button.querySelector(".btn-arrow-label") || button;
  if (!button.dataset.label) button.dataset.label = textEl.textContent;
  button.disabled = loading;
  textEl.textContent = loading ? label : button.dataset.label;
}

function clearErrorsOnInput(form) {
  form.querySelectorAll("input").forEach((input) => {
    input.addEventListener("input", () => { clearError(input); hideMessage(); });
  });
}

/* ---------- Sign up ---------- */
function initSignUp(form) {
  const nameInput = $("#signup-name");
  const emailInput = $("#signup-email");
  const passwordInput = $("#signup-password");
  clearErrorsOnInput(form);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideMessage();
    [nameInput, emailInput, passwordInput].forEach(clearError);

    const fullName = nameInput.value.trim();
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    let valid = true;
    if (fullName.length < 2) { setError(nameInput, "Please enter your full name."); valid = false; }
    if (!EMAIL_PATTERN.test(email)) { setError(emailInput, "Please enter a valid email address."); valid = false; }
    if (password.length < MIN_PASSWORD) { setError(passwordInput, `Password must be at least ${MIN_PASSWORD} characters.`); valid = false; }
    if (!valid) return;

    setLoading(form, true, "Creating account…");

    // full_name goes into the user metadata; the database trigger
    // handle_new_user copies it into the profiles table.
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: `${window.location.origin}/`,
      },
    });

    setLoading(form, false);

    if (error) {
      console.error("Sign up failed:", error);
      showMessage(friendlyError(error));
      return;
    }

    // With email confirmation on, Supabase returns a user with no identities
    // when the email is already registered.
    if (data.user && data.user.identities && data.user.identities.length === 0) {
      showMessage("An account with this email already exists. Please log in.");
      return;
    }

    if (data.session) {
      // Email confirmation is off: the user is already logged in.
      window.location.href = "/";
      return;
    }

    form.reset();
    showMessage(`Almost there! We sent a confirmation link to ${email}. Check your email to confirm your account, then log in.`, "success");
  });
}

/* ---------- Log in ---------- */
function initLogIn(form) {
  const emailInput = $("#login-email");
  const passwordInput = $("#login-password");
  clearErrorsOnInput(form);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideMessage();
    [emailInput, passwordInput].forEach(clearError);

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    let valid = true;
    if (!EMAIL_PATTERN.test(email)) { setError(emailInput, "Please enter a valid email address."); valid = false; }
    if (!password) { setError(passwordInput, "Please enter your password."); valid = false; }
    if (!valid) return;

    setLoading(form, true, "Logging in…");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(form, false);

    if (error) {
      console.error("Log in failed:", error);
      showMessage(friendlyError(error));
      return;
    }
    window.location.href = "/";
  });
}

/* ---------- Header: user name + Log out ---------- */
async function getProfile(user) {
  // RLS lets a user read only their own profile row.
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .maybeSingle();

  return {
    name: (profile && profile.full_name) || user.user_metadata?.full_name || user.email,
    // Only for showing the "Admin" link. The database (RLS) decides what an admin may do.
    isAdmin: Boolean(profile && profile.role === "admin"),
  };
}

// On the admin pages the header stays minimal: name, "Admin" and "Log out"
function isAdminPage() {
  return window.location.pathname.startsWith("/admin-");
}

// One "Admin" link opens the dashboard; the admin pages have their own tabs (Overview, Bookings)
function addAdminLink(area) {
  const link = document.createElement("a");
  link.href = "/admin-dashboard.html";
  link.className = "auth-link auth-admin";
  link.textContent = "Admin";
  if (isAdminPage()) link.setAttribute("aria-current", "page");
  $(".auth-logout", area).before(link);
}

function renderLoggedOut(area) {
  area.innerHTML = `
    <a href="/login.html" class="auth-link">Log in</a>
    <a href="/signup.html" class="btn btn-small btn-ghost auth-signup">Sign up</a>
  `;
}

async function renderLoggedIn(area, user) {
  area.innerHTML = `
    <span class="auth-user"><span class="auth-user-hello">Hi,</span> <strong class="auth-user-name"></strong></span>
    <a href="/my-bookings.html" class="auth-link auth-my-bookings">My bookings</a>
    <button type="button" class="btn btn-small btn-ghost auth-logout">Log out</button>
  `;
  if (isAdminPage()) {
    $(".auth-my-bookings", area).remove(); // fewer links on the admin pages
  } else if (window.location.pathname.startsWith("/my-bookings")) {
    // Mark the link when we are already on the My bookings page
    $(".auth-my-bookings", area).setAttribute("aria-current", "page");
  }
  const nameEl = $(".auth-user-name", area);
  nameEl.textContent = user.user_metadata?.full_name || user.email; // quick first value
  const profile = await getProfile(user); // values from profiles
  if (!area.contains(nameEl)) return; // the header was redrawn meanwhile (e.g. logged out)
  nameEl.textContent = profile.name;
  if (profile.isAdmin) addAdminLink(area);

  $(".auth-logout", area).addEventListener("click", async (e) => {
    e.currentTarget.disabled = true;
    const { error } = await supabase.auth.signOut();
    if (error) {
      e.currentTarget.disabled = false;
      alert("Could not log out. Please try again.");
    }
    // onAuthStateChange below redraws the header after a successful log out.
  });
}

function initHeader(area) {
  supabase.auth.onAuthStateChange((event, session) => {
    // Run outside the callback: Supabase advises not to await other
    // Supabase calls directly inside onAuthStateChange.
    setTimeout(() => {
      if (session && session.user) renderLoggedIn(area, session.user);
      else renderLoggedOut(area);
    }, 0);
  });
}

/* ---------- Show / hide password (eye button) ---------- */
function initPasswordToggles() {
  document.querySelectorAll(".password-toggle").forEach((button) => {
    const input = document.getElementById(button.getAttribute("aria-controls"));
    if (!input) return;
    button.addEventListener("click", () => {
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      button.setAttribute("aria-label", show ? "Hide password" : "Show password");
      button.dataset.visible = String(show);
      input.focus();
    });
  });
}

/* ---------- Start ---------- */
const loginForm = $("#login-form");
const signupForm = $("#signup-form");
const authArea = $("#auth-area");

initPasswordToggles();

if (loginForm || signupForm) {
  // Already logged in? The login and sign up pages are not needed.
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    window.location.replace("/");
  } else {
    if (loginForm) initLogIn(loginForm);
    if (signupForm) initSignUp(signupForm);
  }
}

if (authArea) initHeader(authArea);

// Year in the small footer (login, sign up, my bookings and admin pages)
const yearEl = $("#year");
if (yearEl) yearEl.textContent = new Date().getFullYear();

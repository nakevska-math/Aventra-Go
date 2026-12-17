/* =========================================
   Aventra Go — main script
   ========================================= */

document.addEventListener("DOMContentLoaded", () => {
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

  /* ---------- Toast helper ---------- */
  const toast = $("#toast");
  let toastTimer;
  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 3200);
  }

  /* ---------- Sticky header ---------- */
  const header = $(".site-header");
  const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 40);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  /* ---------- Mobile navigation ---------- */
  const navToggle = $(".nav-toggle");
  const nav = $("#site-nav");

  function setNav(open) {
    nav.classList.toggle("is-open", open);
    document.body.classList.toggle("nav-open", open);
    navToggle.setAttribute("aria-expanded", String(open));
    navToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  }
  navToggle.addEventListener("click", () => setNav(!nav.classList.contains("is-open")));
  $$("a", nav).forEach((link) => link.addEventListener("click", () => setNav(false)));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setNav(false); });

  /* ---------- Highlight current section in nav ---------- */
  const navLinks = $$('.site-nav a[href^="#"]:not(.btn)');
  const sectionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        navLinks.forEach((a) => a.classList.toggle("is-current", a.getAttribute("href") === `#${entry.target.id}`));
      });
    },
    { rootMargin: "-45% 0px -50% 0px" }
  );
  navLinks.forEach((a) => {
    const section = $(a.getAttribute("href"));
    if (section) sectionObserver.observe(section);
  });

  /* ---------- Reveal on scroll ---------- */
  const revealObserver = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          obs.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 }
  );
  $$(".reveal").forEach((el, i) => {
    el.style.transitionDelay = `${(i % 3) * 90}ms`;
    revealObserver.observe(el);
  });

  /* ---------- Destination filter ---------- */
  // Only the chips in "Featured destinations"; the tour chips are handled by js/tours.js
  const chips = $$("#destinations .chip");
  const cards = $$(".dest-card");
  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      chips.forEach((c) => c.classList.remove("is-active"));
      chip.classList.add("is-active");
      const filter = chip.dataset.filter;
      cards.forEach((card) => {
        const show = filter === "all" || card.dataset.category === filter;
        card.classList.toggle("is-hidden", !show);
        if (show) card.classList.add("is-visible");
      });
    });
  });

  /* ---------- Booking form elements ---------- */
  const form = $("#booking-form");
  const destinationSelect = $("#destination");
  const departure = $("#departure");
  const returnDate = $("#return");
  const adults = $("#adults");

  // Dates can't be in the past; return must be after departure
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().split("T")[0]; // local date
  departure.min = today;
  returnDate.min = today;
  departure.addEventListener("change", () => {
    returnDate.min = departure.value || today;
    if (returnDate.value && returnDate.value < departure.value) returnDate.value = "";
  });

  /* ---------- "Book" buttons on destination and tour cards prefill the form ---------- */
  // Event delegation: one listener on the page also works for tour cards
  // that js/tours.js adds later, after the data arrives from Supabase.
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-book]");
    if (!btn) return;
    destinationSelect.value = btn.dataset.book;
    clearError(destinationSelect);
    setTimeout(() => $("#full-name").focus({ preventScroll: true }), 600);
  });

  /* ---------- Hero quick search prefills the form ---------- */
  $("#quick-search").addEventListener("submit", (e) => {
    e.preventDefault();
    const dest = $("#qs-destination").value;
    const month = $("#qs-month").value; // "YYYY-MM"
    const travelers = $("#qs-travelers").value;

    if (dest) destinationSelect.value = dest;
    if (travelers) adults.value = travelers;
    if (month) {
      const first = `${month}-01`;
      departure.value = first < today ? today : first;
      returnDate.min = departure.value;
    }
    $("#book").scrollIntoView({ behavior: "smooth" });
    showToast("We've filled in the booking form for you ✈️");
  });

  /* ---------- Form validation (front-end only) ---------- */
  function setError(input, message) {
    const field = input.closest(".field");
    if (!field) return;
    field.classList.add("has-error");
    const err = $(".error", field);
    if (err) err.textContent = message;
    input.setAttribute("aria-invalid", "true");
  }

  function clearError(input) {
    const field = input.closest(".field");
    if (!field) return;
    field.classList.remove("has-error");
    const err = $(".error", field);
    if (err) err.textContent = "";
    input.removeAttribute("aria-invalid");
  }

  function validate() {
    let valid = true;
    const name = $("#full-name");
    const email = $("#email");
    const phone = $("#phone");
    const terms = $("#terms");
    const termsError = $("#terms-error");

    [name, email, phone, destinationSelect, departure, returnDate, adults].forEach(clearError);
    termsError.textContent = "";

    if (name.value.trim().length < 2) {
      setError(name, "Please enter your full name.");
      valid = false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
      setError(email, "Please enter a valid email address.");
      valid = false;
    }
    if (phone.value.trim() && !/^[+\d\s()-]{6,}$/.test(phone.value.trim())) {
      setError(phone, "Please enter a valid phone number.");
      valid = false;
    }
    if (!destinationSelect.value) {
      setError(destinationSelect, "Please choose a destination.");
      valid = false;
    }
    if (!departure.value) {
      setError(departure, "Please pick a departure date.");
      valid = false;
    } else if (departure.value < today) {
      setError(departure, "Departure can't be in the past.");
      valid = false;
    }
    if (!returnDate.value) {
      setError(returnDate, "Please pick a return date.");
      valid = false;
    } else if (departure.value && returnDate.value <= departure.value) {
      setError(returnDate, "Return must be after departure.");
      valid = false;
    }
    if (!adults.value || Number(adults.value) < 1) {
      setError(adults, "At least 1 adult is required.");
      valid = false;
    }
    if (!terms.checked) {
      termsError.textContent = "Please agree so we can contact you.";
      valid = false;
    }
    return valid;
  }

  // Clear an error as soon as the user edits the field
  $$("input, select, textarea", form).forEach((el) => {
    el.addEventListener("input", () => clearError(el));
    el.addEventListener("change", () => clearError(el));
  });
  $("#terms").addEventListener("change", () => { $("#terms-error").textContent = ""; });

  /* ---------- Submit (not connected to a backend yet) ---------- */
  const success = $("#form-success");

  form.addEventListener("submit", (e) => {
    e.preventDefault();

    if (!validate()) {
      const firstError = $(".has-error input, .has-error select", form);
      if (firstError) firstError.focus();
      showToast("Please check the highlighted fields.");
      return;
    }

    const data = Object.fromEntries(new FormData(form));
    const nights = Math.round((new Date(data.return) - new Date(data.departure)) / 86400000);
    const firstName = data.fullName.trim().split(" ")[0];

    $("#success-text").textContent =
      `Thanks, ${firstName}! Your request for ${data.destination} (${nights} night${nights === 1 ? "" : "s"}) ` +
      `has been noted. A travel designer will contact you at ${data.email} within 24 hours.`;
    success.hidden = false;

    // TODO: send `data` to a backend / email service when available.
    console.info("Booking request (demo, not sent):", data);
  });

  $("#form-reset").addEventListener("click", () => {
    form.reset();
    success.hidden = true;
    returnDate.min = today;
    $("#full-name").focus();
  });

  /* ---------- Reviews slider ---------- */
  const track = $("#review-track");
  const slides = $$(".review", track);
  const dotsWrap = $("#review-dots");
  let current = 0;
  let autoplay;

  slides.forEach((_, i) => {
    const dot = document.createElement("button");
    dot.setAttribute("aria-label", `Show review ${i + 1}`);
    dot.addEventListener("click", () => { goTo(i); restartAutoplay(); });
    dotsWrap.appendChild(dot);
  });
  const dots = $$("button", dotsWrap);

  function goTo(index) {
    current = (index + slides.length) % slides.length;
    track.style.transform = `translateX(-${current * 100}%)`;
    dots.forEach((d, i) => d.classList.toggle("is-active", i === current));
  }
  function restartAutoplay() {
    clearInterval(autoplay);
    autoplay = setInterval(() => goTo(current + 1), 6000);
  }

  $("#review-prev").addEventListener("click", () => { goTo(current - 1); restartAutoplay(); });
  $("#review-next").addEventListener("click", () => { goTo(current + 1); restartAutoplay(); });
  goTo(0);
  restartAutoplay();

  /* ---------- Newsletter (demo) ---------- */
  $("#newsletter").addEventListener("submit", (e) => {
    e.preventDefault();
    $("#newsletter-msg").textContent = "Thanks for subscribing! (demo)";
    e.target.reset();
  });

  /* ---------- Footer year ---------- */
  $("#year").textContent = new Date().getFullYear();
});

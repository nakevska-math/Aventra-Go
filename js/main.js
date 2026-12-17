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

  /* ---------- Hero quick search: fills Travelers in the booking form ---------- */
  // The booking form itself (tours, saving to Supabase) lives in js/booking.js.
  // The destination and month of the quick search are not used by the booking form.
  const travelersInput = $("#travelers");
  $("#quick-search").addEventListener("submit", (e) => {
    e.preventDefault();
    const travelers = Number($("#qs-travelers").value);
    if (Number.isInteger(travelers) && travelers >= 1) {
      travelersInput.value = Math.min(travelers, 20);
      // js/booking.js listens for "change" and updates the price summary
      travelersInput.dispatchEvent(new Event("change"));
    }
    $("#book").scrollIntoView({ behavior: "smooth" });
    showToast("We've filled in the number of travelers for you ✈️");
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

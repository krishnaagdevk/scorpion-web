// Highlight the current section in browsers without scroll-target-group, and expose it to screen readers.
const links = document.querySelectorAll(".toc a");
const observer = new IntersectionObserver(
  (entries) => {
    entries
      .filter((e) => e.isIntersecting)
      .forEach(({ target }) => {
        links.forEach((a) => {
          const on = a.hash === "#" + target.id;
          a.classList.toggle(
            "is-current",
            on && !CSS.supports("scroll-target-group: auto"),
          );
          a.setAttribute("aria-current", on);
        });
      });
  },
  { rootMargin: "-20% 0px -70% 0px" },
);
document
  .querySelectorAll("main section")
  .forEach((s) => observer.observe(s));

// Mobile navigation toggle
const navToggle = document.getElementById("nav-toggle");
const primaryNav = document.getElementById("primary-nav");
if (navToggle && primaryNav) {
  navToggle.addEventListener("click", () => {
    const open = primaryNav.classList.toggle("is-open");
    navToggle.setAttribute("aria-expanded", String(open));
  });
  primaryNav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      primaryNav.classList.remove("is-open");
      navToggle.setAttribute("aria-expanded", "false");
    });
  });
}

// Pop-up lightbox viewer for annotated guide screenshots
document.querySelectorAll("[data-lightbox-open]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const dialog = document.getElementById(btn.dataset.lightboxOpen);
    if (dialog && typeof dialog.showModal === "function") {
      dialog.showModal();
    }
  });
});
document.querySelectorAll("dialog.img-lightbox").forEach((dialog) => {
  dialog
    .querySelector("[data-lightbox-close]")
    ?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
});

// Pages start as free (class is-free). Only Free mode switched off in /admin brings the prices back.
if (document.documentElement.classList.contains("is-free")) {
  fetch("/api/status")
    .then((res) => res.json())
    .then(({ freeMode }) =>
      document.documentElement.classList.toggle("is-free", freeMode !== false),
    )
    .catch(() => {}); // the page is right without it
}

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

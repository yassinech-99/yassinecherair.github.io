/*
 * Skills that come and go above Experience.
 * The words are read from the list in index.html, which stays in the page for
 * screen readers and is shown as it is when motion is turned off.
 */
(() => {
  const list = document.querySelector(".skills");
  if (!list) return;

  const words = [...list.children].map((li) => li.textContent);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const EVERY = 420; /* ms between one change and the next */
  const ORDER = [4, 0, 8, 2, 6, 1, 5, 3, 7]; /* places on the 3 by 3 field, never two neighbours in a row */

  const field = document.createElement("div");
  field.className = "words";
  field.setAttribute("aria-hidden", "true");
  const places = ORDER.map(() => field.appendChild(document.createElement("span")));
  list.after(field);

  /* Only opacity and transform, so phones can keep it smooth. */
  const hidden = (y) => ({ opacity: 0, transform: `translateY(${y})` });
  const shown = { opacity: 1, transform: "translateY(0)" };

  let turn = 0;
  let timer = 0;
  let visible = false;
  let held = false;

  const change = () => {
    const place = places[ORDER[turn % ORDER.length]];
    const word = words[turn % words.length];
    turn++;
    const leave = place.animate([shown, hidden("-0.6em")], {
      duration: place.textContent ? 500 : 0,
      easing: "ease-in",
      fill: "forwards",
    });
    leave.onfinish = () => {
      place.textContent = word;
      place.animate([hidden("0.6em"), shown], { duration: 900, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      leave.cancel();
    };
  };

  const update = () => {
    list.classList.toggle("is-spoken-only", !calm.matches);
    field.hidden = calm.matches;
    clearInterval(timer);
    if (visible && !held && !calm.matches) timer = setInterval(change, EVERY);
  };

  /* Resting the mouse on the words holds them still. */
  field.addEventListener("pointerenter", (e) => {
    held = e.pointerType === "mouse";
    update();
  });
  field.addEventListener("pointerleave", () => {
    held = false;
    update();
  });
  calm.addEventListener("change", update);
  update();
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(field);
})();

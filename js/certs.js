/*
 * Certifications as a ring of cards seen slightly from above. It turns by itself,
 * one card at a time, and can be dragged, clicked or moved with the arrow keys.
 * Without motion (or without this script) the cards are a plain grid.
 */
(() => {
  const ring = document.querySelector(".certs");
  if (!ring) return;

  const cards = [...ring.children];
  const faces = cards.map((card) => card.firstElementChild);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const TAU = Math.PI * 2;
  const GAP = TAU / cards.length;
  const REST = 2.3; /* seconds a card stays in front */

  let angle = 0; /* where the ring is */
  let target = 0; /* where it is heading */
  let speed = 0;
  let rest = 0;
  let radius = 0;
  let tilt = 0;
  let frame = 0;
  let last = 0;
  let visible = false;
  let hover = false;
  let drag = null;

  const measure = () => {
    const card = cards[0].offsetWidth;
    radius = Math.min(30 * 16, (ring.clientWidth - card * 0.74) / 2);
    tilt = (ring.clientHeight - cards[0].offsetHeight) / 2;
  };

  const draw = () => {
    cards.forEach((card, i) => {
      const a = i * GAP + angle;
      const near = (Math.cos(a) + 1) / 2; /* 1 in front, 0 at the back */
      const size = 0.5 + 0.5 * near;
      const x = Math.sin(a) * radius;
      const y = Math.cos(a) * tilt;
      card.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${size.toFixed(4)})`;
      card.style.zIndex = Math.round(near * 100);
      faces[i].style.opacity = (0.25 + 0.75 * near * near).toFixed(3);
    });
  };

  const front = () => ((Math.round(-target / GAP) % cards.length) + cards.length) % cards.length;
  const mark = () => cards.forEach((card, i) => card.classList.toggle("is-front", i === front()));

  const turnTo = (next) => {
    target = Math.round(next / GAP) * GAP;
    rest = 0;
    mark();
  };

  const tick = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!drag) {
      /* A spring with just enough damping to arrive without wobbling. */
      const steps = 4;
      for (let i = 0; i < steps; i++) {
        speed += ((target - angle) * 26 - speed * 10.2) * (dt / steps);
        angle += speed * (dt / steps);
      }
      if (!hover) rest += dt;
      if (rest > REST) turnTo(target - GAP);
    }
    draw();
    frame = requestAnimationFrame(tick);
  };

  const update = () => {
    const on = !calm.matches;
    ring.classList.toggle("is-ring", on);
    cancelAnimationFrame(frame);
    if (on) {
      ring.tabIndex = 0;
      measure();
      mark();
      draw();
      if (visible) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    } else {
      ring.removeAttribute("tabindex");
      cards.forEach((card, i) => {
        card.removeAttribute("style");
        faces[i].removeAttribute("style");
      });
    }
  };

  /* ---------- hands on ---------- */

  ring.addEventListener("pointerdown", (e) => {
    if (calm.matches || e.button) return;
    drag = { id: e.pointerId, x: e.clientX, from: angle, moved: 0, at: e.timeStamp, card: e.target.closest("li") };
    speed = 0;
  });
  addEventListener("pointermove", (e) => {
    if (drag?.id !== e.pointerId) return;
    const before = angle;
    angle = drag.from + (e.clientX - drag.x) / radius;
    drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.x));
    const dt = Math.max(1, e.timeStamp - drag.at) / 1000;
    speed = speed * 0.6 + ((angle - before) / dt) * 0.4;
    drag.at = e.timeStamp;
    ring.classList.toggle("is-dragging", drag.moved > 4);
  });
  const release = (e) => {
    if (drag?.id !== e.pointerId) return;
    const { moved, card, at } = drag;
    drag = null;
    ring.classList.remove("is-dragging");
    if (moved > 4) {
      if (e.timeStamp - at > 90) speed = 0; /* held still before letting go */
      speed = Math.max(-9, Math.min(9, speed));
      turnTo(angle + speed * 0.3);
    } else if (card) {
      /* A click brings that card to the front, the short way round. */
      const a = cards.indexOf(card) * GAP + target;
      turnTo(target - Math.atan2(Math.sin(a), Math.cos(a)));
    }
  };
  addEventListener("pointerup", release);
  addEventListener("pointercancel", release);

  ring.addEventListener("keydown", (e) => {
    const way = { ArrowRight: -1, ArrowLeft: 1 }[e.key];
    if (!way || calm.matches) return;
    e.preventDefault();
    turnTo(target + way * GAP);
  });

  ring.addEventListener("pointerenter", (e) => (hover = e.pointerType === "mouse"));
  ring.addEventListener("pointerleave", () => (hover = false));
  ring.addEventListener("focus", () => (hover = ring.matches(":focus-visible")));
  ring.addEventListener("blur", () => (hover = false));

  calm.addEventListener("change", update);
  update();
  new ResizeObserver(() => {
    if (calm.matches) return;
    measure();
    draw();
  }).observe(ring);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(ring);
})();

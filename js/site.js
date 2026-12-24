/* Shared by every page: theme switch, the sliding row highlight, code colours. */
(() => {
  const root = document.documentElement;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- theme ---------- */

  const setTheme = (theme) => {
    root.dataset.theme = theme;
    try {
      localStorage.setItem("pi:theme", theme);
    } catch {
      /* storage blocked: the choice lasts for this page only */
    }
    dispatchEvent(new Event("themechange"));
  };

  document.addEventListener("click", async (e) => {
    const button = e.target.closest("[data-theme-toggle]");
    if (!button) return;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    if (!document.startViewTransition || calm.matches) return setTheme(next);

    const box = button.getBoundingClientRect();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

    root.classList.add("theme-switch");
    const change = document.startViewTransition(() => setTheme(next));
    change.finished.finally(() => root.classList.remove("theme-switch"));
    try {
      await change.ready;
    } catch {
      return; /* skipped, for example by a second click: the theme is already set */
    }
    root.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
      { duration: 650, easing: "cubic-bezier(0.65, 0, 0.35, 1)", pseudoElement: "::view-transition-new(root)" }
    );
  });

  /* ---------- one highlight that slides from row to row, or box to box ---------- */

  document.querySelectorAll(".picks").forEach((list) => {
    const glide = document.createElement("li");
    glide.className = "glide";
    glide.setAttribute("aria-hidden", "true");
    list.append(glide);

    const pad = list.classList.contains("boxes") ? 0 : 13;
    const moveTo = (row) => {
      /* First contact: appear in place. After that: slide. */
      glide.classList.toggle("is-moving", glide.classList.contains("is-on"));
      glide.style.height = `${row.offsetHeight + pad * 2}px`;
      if (!pad) glide.style.width = `${row.offsetWidth}px`;
      glide.style.transform = `translate(${pad ? 0 : row.offsetLeft}px, ${row.offsetTop - pad}px)`;
      glide.classList.add("is-on");
    };
    const enter = (e) => {
      const row = [...list.children].find((li) => li !== glide && li.contains(e.target));
      if (row) moveTo(row);
    };
    const leave = () => glide.classList.remove("is-on");

    list.addEventListener("pointerover", (e) => e.pointerType === "mouse" && enter(e));
    list.addEventListener("pointerleave", leave);
    list.addEventListener("focusin", (e) => e.target.matches(":focus-visible") && enter(e));
    list.addEventListener("focusout", leave);
  });

  /* ---------- colours for <code class="language-python"> ---------- */

  const python =
    /(#[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b(import|from|for|in|if|else|def|return|class|with|as|not|and|or|True|False|None|print)\b/g;

  document.querySelectorAll("code.language-python").forEach((code) => {
    const text = code.textContent;
    const out = [];
    let at = 0;
    for (const m of text.matchAll(python)) {
      const span = document.createElement("span");
      span.className = m[1] ? "tok-com" : m[2] ? "tok-str" : "tok-key";
      span.textContent = m[0];
      out.push(text.slice(at, m.index), span);
      at = m.index + m[0].length;
    }
    code.replaceChildren(...out, text.slice(at));
  });
})();

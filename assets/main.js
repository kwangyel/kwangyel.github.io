const header = document.querySelector("[data-header]");
const navToggle = document.querySelector("[data-nav-toggle]");
const mobileNav = document.querySelector("[data-mobile-nav]");
const themeToggle = document.querySelector("[data-theme-toggle]");
const yearEl = document.querySelector("[data-year]");

const THEME_KEY = "kinley-site-theme";

function getPreferredTheme() {
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === "light" || stored === "dark") return stored;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(THEME_KEY, theme);
}

applyTheme(getPreferredTheme());

if (themeToggle) {
  themeToggle.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
  });
}

if (yearEl) {
  yearEl.textContent = String(new Date().getFullYear());
}

function setHeaderScrolled() {
  if (!header) return;
  header.classList.toggle("is-scrolled", window.scrollY > 8);
}

setHeaderScrolled();
window.addEventListener("scroll", setHeaderScrolled, { passive: true });

if (navToggle && mobileNav) {
  navToggle.addEventListener("click", () => {
    const open = navToggle.getAttribute("aria-expanded") === "true";
    navToggle.setAttribute("aria-expanded", String(!open));
    mobileNav.hidden = open;
  });

  mobileNav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      navToggle.setAttribute("aria-expanded", "false");
      mobileNav.hidden = true;
    });
  });
}

/* --- Reveal animation --- */

const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        revealObserver.unobserve(entry.target);
      }
    });
  },
  { rootMargin: "0px 0px -8% 0px", threshold: 0.1 }
);

function observeReveal(el) {
  el.setAttribute("data-reveal", "");
  revealObserver.observe(el);
}

document
  .querySelectorAll(".section-head, .about-layout > *, .contact-card, .hero-content > *")
  .forEach(observeReveal);

/* --- Blogs & Projects list --- */

function escapeHtml(str) {
  return String(str || "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );
}

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

async function loadPosts() {
  const list = document.querySelector("[data-posts]");
  if (!list) return;
  const status = list.querySelector("[data-posts-status]");

  try {
    const res = await fetch("data/posts.json", { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    const posts = (Array.isArray(data) ? data : data.posts || [])
      .filter((p) => p && p.title)
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));

    if (!posts.length) {
      if (status) status.textContent = "No posts yet — check back soon.";
      return;
    }

    list.innerHTML = posts
      .map((p) => {
        const slug = encodeURIComponent(p.slug || "");
        const tags = (p.tags || [])
          .map((t) => `<span>${escapeHtml(t)}</span>`)
          .join("");
        return `
          <li>
            <a class="project-card" href="post.html?slug=${slug}">
              ${p.date ? `<p class="post-date">${escapeHtml(formatDate(p.date))}</p>` : ""}
              <h3>${escapeHtml(p.title)}</h3>
              <p>${escapeHtml(p.excerpt || "")}</p>
              ${tags ? `<div class="post-tags">${tags}</div>` : ""}
              <p class="post-read">Read →</p>
            </a>
          </li>`;
      })
      .join("");

    list.querySelectorAll(".project-card").forEach((card, i) => {
      card.style.setProperty("--i", String(i));
      observeReveal(card);
    });
  } catch (err) {
    if (status) status.textContent = "Couldn't load posts right now.";
  }
}

loadPosts();

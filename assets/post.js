const THEME_KEY = "kinley-site-theme";

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(THEME_KEY, theme);
}

(function initTheme() {
  const stored = localStorage.getItem(THEME_KEY);
  const theme =
    stored === "light" || stored === "dark"
      ? stored
      : window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
  applyTheme(theme);
})();

const themeToggle = document.querySelector("[data-theme-toggle]");
if (themeToggle) {
  themeToggle.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
  });
}

const yearEl = document.querySelector("[data-year]");
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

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
  return d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

function renderMarkdown(md) {
  const raw = window.marked ? window.marked.parse(md || "") : escapeHtml(md || "");
  return window.DOMPurify ? window.DOMPurify.sanitize(raw) : raw;
}

async function loadPost() {
  const body = document.querySelector("[data-post-body]");
  if (!body) return;

  const slug = new URLSearchParams(location.search).get("slug");
  if (!slug) {
    body.innerHTML = '<p class="post-meta">Post not found.</p>';
    return;
  }

  try {
    const res = await fetch("data/posts.json", { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    const posts = Array.isArray(data) ? data : data.posts || [];
    const post = posts.find((p) => p && p.slug === slug);

    if (!post) {
      body.innerHTML = '<p class="post-meta">Post not found.</p>';
      return;
    }

    document.title = `${post.title} · Kinley Wangyel`;
    const tags = (post.tags || [])
      .map((t) => `<span class="post-tags"><span>${escapeHtml(t)}</span></span>`)
      .join(" ");

    body.innerHTML = `
      <h1>${escapeHtml(post.title)}</h1>
      <p class="post-meta">
        ${post.date ? `<span>${escapeHtml(formatDate(post.date))}</span>` : ""}
        ${tags}
      </p>
      <div class="post-body">${renderMarkdown(post.body)}</div>
    `;
  } catch (err) {
    body.innerHTML = '<p class="post-meta">Couldn\'t load this post right now.</p>';
  }
}

loadPost();

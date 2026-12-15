/* Shared blog helpers — loaded before main.js / post.js */
window.Blog = (function () {
  const BLOG_DIR = "blogs";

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

  // Only allow safe slug characters (prevents fetching outside blogs/).
  function safeSlug(slug) {
    return /^[a-z0-9][a-z0-9_-]*$/i.test(String(slug || "")) ? slug : null;
  }

  // Parse a leading `---` front-matter block into { meta, body }.
  function parseFrontMatter(text) {
    const meta = {};
    let body = text;
    const m = /^﻿?---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?/.exec(text);
    if (m) {
      body = text.slice(m[0].length);
      m[1].split(/\r?\n/).forEach((line) => {
        const i = line.indexOf(":");
        if (i === -1) return;
        const key = line.slice(0, i).trim();
        let val = line.slice(i + 1).trim().replace(/^["']|["']$/g, "");
        meta[key] = val;
      });
    }
    if (typeof meta.tags === "string") {
      meta.tags = meta.tags.split(",").map((t) => t.trim()).filter(Boolean);
    }
    return { meta, body: body.trim() };
  }

  function renderMarkdown(md) {
    const raw = window.marked ? window.marked.parse(md || "") : escapeHtml(md || "");
    return window.DOMPurify ? window.DOMPurify.sanitize(raw) : raw;
  }

  async function fetchIndex() {
    const res = await fetch(`${BLOG_DIR}/index.json`, { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    return Array.isArray(data) ? data : data.posts || [];
  }

  async function fetchPost(slug) {
    const s = safeSlug(slug);
    if (!s) return null;
    const res = await fetch(`${BLOG_DIR}/${s}.md`, { cache: "no-store" });
    if (!res.ok) return null;
    const text = await res.text();
    const { meta, body } = parseFrontMatter(text);
    return { slug: s, title: meta.title || s, date: meta.date || "", tags: meta.tags || [], excerpt: meta.excerpt || "", body };
  }

  async function fetchAll() {
    const slugs = await fetchIndex();
    const posts = await Promise.all(slugs.map((s) => fetchPost(s).catch(() => null)));
    return posts
      .filter(Boolean)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }

  return { escapeHtml, formatDate, safeSlug, parseFrontMatter, renderMarkdown, fetchAll, fetchPost };
})();

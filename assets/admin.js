/* Theme (match the rest of the site) */
(function initTheme() {
  const stored = localStorage.getItem("kinley-site-theme");
  const theme =
    stored === "light" || stored === "dark"
      ? stored
      : window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
  document.documentElement.setAttribute("data-theme", theme);
})();

const CRED_KEY = "kinley-admin-cred";
const FILE_PATH = "data/posts.json";

const $ = (sel) => document.querySelector(sel);

const els = {
  status: $("#status"),
  login: $("[data-login]"),
  dashboard: $("[data-dashboard]"),
  editor: $("[data-editor]"),
  editorTitle: $("[data-editor-title]"),
  postList: $("[data-post-list]"),
  logout: $("[data-logout]"),
  owner: $("#owner"),
  repo: $("#repo"),
  branch: $("#branch"),
  token: $("#token"),
  remember: $("#remember"),
  f: {
    title: $("#f-title"),
    slug: $("#f-slug"),
    date: $("#f-date"),
    tags: $("#f-tags"),
    excerpt: $("#f-excerpt"),
    body: $("#f-body"),
  },
  preview: $("[data-preview]"),
  previewBody: $("[data-preview-body]"),
};

let cred = null; // { owner, repo, branch, token }
let posts = [];
let fileSha = null;
let editingSlug = null; // null = new, string = editing existing

/* --- helpers --- */

function showStatus(msg, kind = "info") {
  els.status.textContent = msg;
  els.status.className = `status show ${kind}`;
}
function clearStatus() {
  els.status.className = "status";
}

function escapeHtml(str) {
  return String(str || "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );
}

function b64EncodeUnicode(str) {
  return btoa(
    encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (_, p1) => String.fromCharCode("0x" + p1))
  );
}
function b64DecodeUnicode(str) {
  return decodeURIComponent(
    atob(str)
      .split("")
      .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
      .join("")
  );
}

function slugify(s) {
  return String(s)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function renderMarkdown(md) {
  const raw = window.marked ? window.marked.parse(md || "") : escapeHtml(md || "");
  return window.DOMPurify ? window.DOMPurify.sanitize(raw) : raw;
}

async function gh(path, options = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${cred.token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    let detail = "";
    try {
      detail = (await res.json()).message || "";
    } catch (_) {}
    throw new Error(`GitHub ${res.status}${detail ? ` — ${detail}` : ""}`);
  }
  return res.status === 204 ? null : res.json();
}

/* --- data --- */

async function loadFile() {
  const path = `/repos/${cred.owner}/${cred.repo}/contents/${FILE_PATH}?ref=${encodeURIComponent(
    cred.branch
  )}`;
  try {
    const data = await gh(path);
    fileSha = data.sha;
    const parsed = JSON.parse(b64DecodeUnicode(data.content.replace(/\n/g, "")));
    posts = Array.isArray(parsed) ? parsed : parsed.posts || [];
  } catch (err) {
    if (String(err.message).includes("404")) {
      // File doesn't exist yet — start fresh; it will be created on first save.
      fileSha = null;
      posts = [];
    } else {
      throw err;
    }
  }
}

async function saveFile(message) {
  const content = b64EncodeUnicode(JSON.stringify({ posts }, null, 2) + "\n");
  const body = {
    message,
    content,
    branch: cred.branch,
  };
  if (fileSha) body.sha = fileSha;
  const data = await gh(`/repos/${cred.owner}/${cred.repo}/contents/${FILE_PATH}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
  fileSha = data.content.sha;
}

/* --- UI --- */

function sortPosts() {
  posts.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
}

function renderList() {
  sortPosts();
  if (!posts.length) {
    els.postList.innerHTML = '<p class="hint">No posts yet. Click “New post” to write one.</p>';
    return;
  }
  els.postList.innerHTML = posts
    .map(
      (p) => `
      <div class="post-row">
        <div>
          <strong>${escapeHtml(p.title)}</strong>
          <div class="meta">${escapeHtml(p.date || "")} · /${escapeHtml(p.slug || "")}</div>
        </div>
        <div class="btn-row">
          <button class="btn btn-ghost" type="button" data-edit="${escapeHtml(p.slug)}">Edit</button>
          <button class="btn btn-danger" type="button" data-del="${escapeHtml(p.slug)}">Delete</button>
        </div>
      </div>`
    )
    .join("");
}

function openEditor(slug) {
  editingSlug = slug || null;
  const p = slug ? posts.find((x) => x.slug === slug) : null;
  els.editorTitle.textContent = p ? `Edit: ${p.title}` : "New post";
  els.f.title.value = p ? p.title || "" : "";
  els.f.slug.value = p ? p.slug || "" : "";
  els.f.date.value = p ? (p.date || "").slice(0, 10) : new Date().toISOString().slice(0, 10);
  els.f.tags.value = p ? (p.tags || []).join(", ") : "";
  els.f.excerpt.value = p ? p.excerpt || "" : "";
  els.f.body.value = p ? p.body || "" : "";
  delete els.f.slug.dataset.touched;
  els.preview.hidden = true;
  els.editor.hidden = false;
  els.editor.scrollIntoView({ behavior: "smooth", block: "start" });
}

function closeEditor() {
  els.editor.hidden = true;
  editingSlug = null;
}

async function savePost() {
  const title = els.f.title.value.trim();
  if (!title) return showStatus("Please enter a title.", "err");

  let slug = slugify(els.f.slug.value || title);
  if (!slug) return showStatus("Please enter a valid slug.", "err");

  // Prevent slug collision with a different post.
  const clash = posts.find((p) => p.slug === slug && p.slug !== editingSlug);
  if (clash) return showStatus(`Slug “${slug}” is already used by another post.`, "err");

  const post = {
    slug,
    title,
    date: els.f.date.value || new Date().toISOString().slice(0, 10),
    tags: els.f.tags.value
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
    excerpt: els.f.excerpt.value.trim(),
    body: els.f.body.value,
  };

  const idx = editingSlug ? posts.findIndex((p) => p.slug === editingSlug) : -1;
  if (idx >= 0) posts[idx] = post;
  else posts.unshift(post);

  showStatus("Publishing…", "info");
  try {
    await saveFile(`${idx >= 0 ? "Update" : "Add"} post: ${title}`);
    showStatus("Published. Your site will rebuild in a minute or so.", "ok");
    closeEditor();
    renderList();
  } catch (err) {
    showStatus(`Couldn't publish: ${err.message}`, "err");
  }
}

async function deletePost(slug) {
  const p = posts.find((x) => x.slug === slug);
  if (!p) return;
  if (!confirm(`Delete “${p.title}”? This can't be undone.`)) return;
  posts = posts.filter((x) => x.slug !== slug);
  showStatus("Deleting…", "info");
  try {
    await saveFile(`Delete post: ${p.title}`);
    showStatus("Deleted.", "ok");
    renderList();
  } catch (err) {
    showStatus(`Couldn't delete: ${err.message}`, "err");
  }
}

/* --- auth flow --- */

async function doLogin(fromStorage) {
  if (!fromStorage) {
    cred = {
      owner: els.owner.value.trim(),
      repo: els.repo.value.trim(),
      branch: els.branch.value.trim() || "main",
      token: els.token.value.trim(),
    };
  }
  if (!cred || !cred.token) return showStatus("Please paste a GitHub token.", "err");

  showStatus("Signing in…", "info");
  try {
    // Verify token + repo access.
    await gh(`/repos/${cred.owner}/${cred.repo}`);
    await loadFile();
    if (!fromStorage && els.remember.checked) {
      localStorage.setItem(CRED_KEY, JSON.stringify(cred));
    }
    els.login.hidden = true;
    els.dashboard.hidden = false;
    els.logout.hidden = false;
    renderList();
    clearStatus();
  } catch (err) {
    cred = null;
    showStatus(`Login failed: ${err.message}`, "err");
  }
}

function logout() {
  localStorage.removeItem(CRED_KEY);
  cred = null;
  posts = [];
  fileSha = null;
  els.dashboard.hidden = true;
  els.logout.hidden = true;
  els.login.hidden = false;
  els.token.value = "";
  clearStatus();
}

/* --- wire up --- */

$("[data-login-btn]").addEventListener("click", () => doLogin(false));
els.token.addEventListener("keydown", (e) => {
  if (e.key === "Enter") doLogin(false);
});
els.logout.addEventListener("click", logout);
$("[data-new]").addEventListener("click", () => openEditor(null));
$("[data-save]").addEventListener("click", savePost);
$("[data-cancel]").addEventListener("click", closeEditor);

$("[data-preview-btn]").addEventListener("click", () => {
  const showing = !els.preview.hidden;
  if (showing) {
    els.preview.hidden = true;
  } else {
    els.previewBody.innerHTML = renderMarkdown(els.f.body.value);
    els.preview.hidden = false;
  }
});

// Auto-fill slug from title while creating a new post.
els.f.title.addEventListener("input", () => {
  if (!editingSlug && !els.f.slug.dataset.touched) {
    els.f.slug.value = slugify(els.f.title.value);
  }
});
els.f.slug.addEventListener("input", () => {
  els.f.slug.dataset.touched = "1";
});

els.postList.addEventListener("click", (e) => {
  const edit = e.target.closest("[data-edit]");
  const del = e.target.closest("[data-del]");
  if (edit) openEditor(edit.getAttribute("data-edit"));
  if (del) deletePost(del.getAttribute("data-del"));
});

// Resume a remembered session.
(function restore() {
  const saved = localStorage.getItem(CRED_KEY);
  if (!saved) return;
  try {
    cred = JSON.parse(saved);
    if (cred && cred.token) doLogin(true);
  } catch (_) {
    localStorage.removeItem(CRED_KEY);
  }
})();

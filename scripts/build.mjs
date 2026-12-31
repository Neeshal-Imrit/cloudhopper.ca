// Builds the static site into _site/.
//
// - Copies the hand-written files (index.html, styles.css, script.js, assets/, admin/).
// - Turns every Markdown file in content/writing and content/projects into its own page.
// - Fills the "Personal projects" and "Writing" sections on the home page with the latest entries.
//
// - Builds the French home page (fr/index.html) at /fr/.
// - Copies the entvi interview app (interviewer/public) to /interviewer/.
//
// Drafts (draft: true) are only included outside production, so they show up in
// Netlify deploy previews and locally but never on cloudhopper.ca.

import { createHash } from "node:crypto";
import { cp, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";
import { Marked } from "marked";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "_site");
const isProduction = process.env.CONTEXT === "production";

// Sections switched off for now. Set one to true to bring back its home page
// section, its menu link and its pages. Entries in content/ and the editor at
// /admin/ keep working while a section is off.
const SHOW = { writing: false, projects: false };
const SITE_URL = "https://cloudhopper.ca";
const HOME_LIMIT = 3;

// GFM turns bare URLs (https://… and www.…) into links automatically.
const marked = new Marked({ gfm: true });
marked.use({
  renderer: {
    link({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens);
      const external = /^https?:\/\//i.test(href) && !href.startsWith(SITE_URL);
      const attrs = [
        `href="${escapeAttr(href)}"`,
        title ? `title="${escapeAttr(title)}"` : "",
        external ? 'target="_blank" rel="noopener noreferrer"' : "",
      ].filter(Boolean).join(" ");
      return `<a ${attrs}>${text}</a>`;
    },
  },
});

const SECTIONS = {
  writing: { title: "Writing", singular: "post", blurb: "Notes on software, cloud and the things I’m learning along the way." },
  projects: { title: "Personal projects", singular: "project", blurb: "Things I’ve built on my own time, with write-ups, links and files." },
};

// ---------- helpers ----------

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
const escapeAttr = escapeHtml;

function formatDate(date, opts = { year: "numeric", month: "long", day: "numeric" }, locale = "en-US") {
  if (!date) return "";
  return new Date(date).toLocaleDateString(locale, { ...opts, timeZone: "UTC" });
}

function isoDate(date) {
  return date ? new Date(date).toISOString().slice(0, 10) : "";
}

function readingTime(markdown, label = "min read") {
  const words = markdown.trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 220))} ${label}`;
}

function plainExcerpt(markdown, length = 160) {
  const text = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`~-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > length ? `${text.slice(0, length).replace(/\s+\S*$/, "")}…` : text;
}

function fileLabel(file) {
  const ext = path.extname(file).slice(1).toUpperCase();
  return ext || "FILE";
}

// ---------- content ----------

async function loadCollection(name) {
  const dir = path.join(root, "content", name);
  if (!existsSync(dir)) return [];
  const files = (await readdir(dir)).filter((f) => f.endsWith(".md"));
  const items = [];
  for (const file of files) {
    const raw = await readFile(path.join(dir, file), "utf8");
    const { data, content } = matter(raw);
    if (data.draft && isProduction) continue;
    const slug = file.replace(/\.md$/, "");
    items.push({
      ...data,
      slug,
      collection: name,
      url: `/${name}/${slug}/`,
      body: content,
      html: marked.parse(content),
      summary: data.summary || data.description || plainExcerpt(content),
      tags: Array.isArray(data.tags) ? data.tags : data.tags ? String(data.tags).split(",").map((t) => t.trim()) : [],
      attachments: Array.isArray(data.attachments) ? data.attachments.filter((a) => a && a.file) : [],
    });
  }
  return items.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
}

// ---------- templates ----------

function layout({ title, description, body, current, canonical }) {
  const nav = (href, label, key) =>
    `<a href="${href}"${current === key ? ' aria-current="page"' : ""}>${label}</a>`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="description" content="${escapeAttr(description)}">
  <meta name="theme-color" content="#fbfbfd">
  <meta property="og:title" content="${escapeAttr(title)}">
  <meta property="og:description" content="${escapeAttr(description)}">
  ${canonical ? `<link rel="canonical" href="${SITE_URL}${canonical}">` : ""}
  <link rel="stylesheet" href="/styles.css">
  <script>document.documentElement.classList.add("js");</script>
  <title>${escapeHtml(title)}</title>
</head>
<body>
  <header class="site-header">
    <div class="header-inner">
      <a class="brand" href="/">Neeshal Imrit</a>
      <nav aria-label="Main navigation">
        ${nav("/#work", "Work")}
        ${SHOW.projects ? nav("/projects/", "Projects", "projects") : ""}
        ${SHOW.writing ? nav("/writing/", "Writing", "writing") : ""}
        ${nav("/#about", "About")}
        <a class="nav-cta" href="mailto:neeshalimrit@outlook.com">Let's talk</a>
      </nav>
    </div>
  </header>

  <main id="top">
${body}
  </main>

  <footer class="site-footer">
    <div class="container footer-inner">
      <span>© ${new Date().getFullYear()} Neeshal Imrit</span>
      <span>Montreal, QC</span>
      <a href="#top">Back to top ↑</a>
    </div>
  </footer>
  <script src="/script.js"></script>
</body>
</html>
`;
}

function draftBadge(item) {
  return item.draft ? '<span class="draft-badge">Draft</span>' : "";
}

// Labels on the cards of each home page. The entries themselves are shown as written.
const CARD_LABELS = {
  en: { locale: "en-US", minutes: "min read", attachment: "attachment", attachments: "attachments", post: "Read post", project: "View project" },
  fr: { locale: "fr-CA", minutes: "min de lecture", attachment: "pièce jointe", attachments: "pièces jointes", post: "Lire l’article", project: "Voir le projet" },
};

function card(item, lang = "en") {
  const t = CARD_LABELS[lang];
  const meta = item.collection === "writing"
    ? `${formatDate(item.date, undefined, t.locale)} · ${readingTime(item.body, t.minutes)}`
    : formatDate(item.date, { year: "numeric", month: "long" }, t.locale);
  const cover = item.cover
    ? `<div class="entry-cover"><img src="${escapeAttr(item.cover)}" alt="" loading="lazy"></div>`
    : "";
  const extras = item.collection === "projects" && item.attachments.length
    ? `<span class="entry-files">${item.attachments.length} ${item.attachments.length > 1 ? t.attachments : t.attachment}</span>`
    : "";
  return `<a class="card entry-card reveal" href="${item.url}">
  ${cover}
  <div class="entry-body">
    <p class="card-tag">${escapeHtml(meta)}${draftBadge(item)}</p>
    <h3>${escapeHtml(item.title)}</h3>
    <p>${escapeHtml(item.summary)}</p>
    <span class="entry-more">${item.collection === "writing" ? t.post : t.project} <span aria-hidden="true">›</span>${extras}</span>
  </div>
</a>`;
}

function listPage(name, items) {
  const s = SECTIONS[name];
  const grid = items.length
    ? `<div class="entry-grid">${items.map((item) => card(item)).join("\n")}</div>`
    : `<p class="empty-state reveal">The first ${s.singular} is on its way. Check back soon.</p>`;
  return layout({
    title: `${s.title} · Neeshal Imrit`,
    description: s.blurb,
    current: name,
    canonical: `/${name}/`,
    body: `    <section class="section page-top">
      <div class="container">
        <div class="section-heading reveal">
          <p class="eyebrow">${name === "writing" ? "Blog" : "Side projects"}</p>
          <h2>${escapeHtml(s.title)}.</h2>
          <p class="section-blurb">${escapeHtml(s.blurb)}</p>
        </div>
        ${grid}
      </div>
    </section>`,
  });
}

function entryPage(item) {
  const s = SECTIONS[item.collection];
  const meta = item.collection === "writing"
    ? `${formatDate(item.date)} · ${readingTime(item.body)}`
    : formatDate(item.date, { year: "numeric", month: "long" });
  const lead = item.description || (item.collection === "projects" ? item.summary : "");
  const tags = item.tags.length
    ? `<div class="tags">${item.tags.map((t) => `<span>${escapeHtml(t)}</span>`).join("")}</div>`
    : "";
  const link = item.link
    ? `<p class="entry-actions"><a class="button button-primary" href="${escapeAttr(item.link)}" target="_blank" rel="noopener noreferrer">Visit project <span aria-hidden="true">↗</span></a></p>`
    : "";
  const attachments = item.attachments.length
    ? `<aside class="card attachments" aria-label="Attachments">
          <h2>Attachments</h2>
          <ul>
            ${item.attachments.map((a) => `<li><a href="${escapeAttr(a.file)}" download>
              <span class="file-type">${escapeHtml(fileLabel(a.file))}</span>
              <span class="file-name">${escapeHtml(a.label || path.basename(a.file))}</span>
              <span class="file-action" aria-hidden="true">↓</span>
            </a></li>`).join("\n            ")}
          </ul>
        </aside>`
    : "";
  const cover = item.cover
    ? `<figure class="article-cover"><img src="${escapeAttr(item.cover)}" alt=""></figure>`
    : "";

  return layout({
    title: `${item.title} · Neeshal Imrit`,
    description: item.summary,
    current: item.collection,
    canonical: item.url,
    body: `    <article class="article page-top">
      <div class="container article-container">
        <a class="back-link" href="/${item.collection}/"><span aria-hidden="true">‹</span> ${escapeHtml(s.title)}</a>
        <header class="article-header">
          <p class="eyebrow"><time datetime="${isoDate(item.date)}">${escapeHtml(meta)}</time>${draftBadge(item)}</p>
          <h1>${escapeHtml(item.title)}</h1>
          ${lead ? `<p class="article-lead">${escapeHtml(lead)}</p>` : ""}
          ${link}
        </header>
        ${cover}
        <div class="prose">
${item.html}
        </div>
        ${attachments}
        ${tags}
      </div>
    </article>`,
  });
}

// Fill <!-- build:NAME --> in a home page with the latest cards, and drop
// <!-- if:NAME --> … <!-- endif:NAME --> blocks when there is nothing to show.
function renderHome(html, collections, lang) {
  for (const [name, items] of Object.entries(collections)) {
    const ifBlock = new RegExp(`<!-- if:${name} -->([\\s\\S]*?)<!-- endif:${name} -->`, "g");
    html = html.replace(ifBlock, (_, inner) => (items.length ? inner : ""));
    html = html.replace(`<!-- build:${name} -->`, items.slice(0, HOME_LIMIT).map((item) => card(item, lang)).join("\n"));
  }
  return html;
}

// ---------- build ----------

// Browsers keep styles.css and script.js for hours. An address that changes with their contents
// makes sure a new page never runs with old styles or scripts.
const versions = {};
for (const file of ["styles.css", "script.js"]) {
  const contents = await readFile(path.join(root, file));
  versions[file] = createHash("sha256").update(contents).digest("hex").slice(0, 10);
}
const withVersions = (html) =>
  html.replace(/(href|src)="(\/?)(styles\.css|script\.js)"/g, (_, attr, slash, file) => `${attr}="${slash}${file}?v=${versions[file]}"`);

async function writePage(relPath, html) {
  const file = path.join(out, relPath, "index.html");
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, withVersions(html));
}

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

for (const entry of ["styles.css", "script.js", "assets", "admin"]) {
  await cp(path.join(root, entry), path.join(out, entry), { recursive: true });
}

// The app uses relative links. A <base> keeps them working at /interviewer without a trailing slash.
const app = path.join(out, "interviewer");
await cp(path.join(root, "interviewer", "public"), app, { recursive: true });
// Browsers keep scripts and styles for hours. A folder named after their contents makes every
// change load at once, and stops old and new files from being mixed.
const code = (await readdir(app)).filter((file) => /\.(js|css)$/.test(file)).sort();
const hash = createHash("sha256");
for (const file of code) hash.update(file).update(await readFile(path.join(app, file)));
const version = `v-${hash.digest("hex").slice(0, 10)}`;
await mkdir(path.join(app, version));
for (const file of code) await rename(path.join(app, file), path.join(app, version, file));
for (const page of ["index.html", "privacy.html"]) {
  const html = await readFile(path.join(app, page), "utf8");
  await writeFile(path.join(app, page), html
    .replace("<head>", '<head>\n  <base href="/interviewer/">')
    .replace(/(src|href)="([\w-]+\.(?:js|css))"/g, `$1="${version}/$2"`));
}

const collections = {
  projects: SHOW.projects ? await loadCollection("projects") : [],
  writing: SHOW.writing ? await loadCollection("writing") : [],
};

const home = await readFile(path.join(root, "index.html"), "utf8");
await writeFile(path.join(out, "index.html"), withVersions(renderHome(home, collections, "en")));

const french = await readFile(path.join(root, "fr", "index.html"), "utf8");
await writePage("fr", renderHome(french, collections, "fr"));

for (const [name, items] of Object.entries(collections)) {
  if (!SHOW[name]) continue;
  await writePage(name, listPage(name, items));
  for (const item of items) await writePage(path.join(name, item.slug), entryPage(item));
}

const counts = Object.entries(collections).map(([n, i]) => `${i.length} ${n}`).join(", ");
console.log(`Built _site (${counts}${isProduction ? "" : ", drafts included"}).`);

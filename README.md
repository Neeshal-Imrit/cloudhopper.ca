# Neeshal Imrit — personal site

The personal portfolio site for Neeshal Imrit, live at https://cloudhopper.ca. It is a lightweight static site with:

- A clean, Apple-inspired design: system font, generous white space, large headlines and soft rounded cards
- A recruiter-focused introduction and contact CTAs
- Work, experience, education and skills sections
- **Personal projects** and **Writing** (blog) sections, each entry with its own page, written in Markdown
  - The Writing and Personal projects sections are hidden for now. Set `writing` or `projects` to `true` in `SHOW` at the top of `scripts/build.mjs` to bring one back.
- A content editor at `/admin/` ([Decap CMS](https://decapcms.org)) to write posts and projects in the browser

## English and French

The home page is in English at `/` (`index.html`) and in French at `/fr/` (`fr/index.html`), with a link in the header to switch. When you change one file, make the same change in the other: `npm test` fails if a role, bullet, link or skill tag is in only one of them. Wording is not compared. Posts and projects are shown in the language they are written in.

## Writing posts and projects

Open https://cloudhopper.ca/admin/, choose **Login with GitHub**, then pick **Writing** or **Personal projects** and press **New**.

- **Body** is Markdown. Toggle the editor to *Markdown* to write raw Markdown, or use *Rich Text*. Bare URLs become links.
- **Attachments** (projects) accepts any file: PDFs, slides, images, zips. They show as downloads on the project page.
- **Draft** hides an entry on cloudhopper.ca but keeps it visible in Netlify deploy previews and local builds.

Publishing commits a Markdown file to `content/writing/` or `content/projects/` (uploads go to `assets/uploads/`) on `main`, and Netlify rebuilds the site in about a minute. You can also add or edit those Markdown files directly in GitHub or your editor.

### One-time setup for the editor login

The editor signs in with GitHub through Netlify:

1. On GitHub, go to **Settings → Developer settings → OAuth Apps → New OAuth App**. Use `https://cloudhopper.ca` as the homepage URL and `https://api.netlify.com/auth/done` as the authorization callback URL. Create a client secret.
2. In Netlify, open the *cloudhopper* project → **Project configuration → Access & security → OAuth → Install provider**, choose **GitHub**, and paste the client ID and secret.

Only GitHub accounts with write access to this repository can publish.

## entvi at /interviewer

[entvi](https://github.com/Neeshal-Imrit/live-interviewer), the interview practice app, is copied into `interviewer/`. The build publishes `interviewer/public` at https://cloudhopper.ca/interviewer, and `netlify/functions/interviewer.mjs` answers its two API calls.

AI feedback stays off until `GEMINI_API_KEY` is set in Netlify (**Project configuration → Environment variables**, marked as secret) and the site is redeployed. Never commit the key. Before turning it on, enable billing for the key and read the age rule in the [Gemini API terms](https://ai.google.dev/gemini-api/terms).

What protects entvi:

- **Overuse:** 30 requests a minute per IP address (`rateLimit` in `netlify/functions/interviewer.mjs`), and 25 reviews a day for the whole site, which is 5 interviews of 5 questions (`DAILY_REVIEWS` in `netlify/lib/daily-limit.mjs`).
- **Other uses of the AI:** only entvi's own questions are accepted.
- **Bots:** each review needs a Cloudflare Turnstile check when `TURNSTILE_SECRET_KEY` is set in Netlify, marked as secret. Without it, the check is off. Redeploy after changing it. The public site key is `SITE_KEY` in `netlify/lib/bot-check.mjs`, and must belong to the same Turnstile widget.
- **Country:** `netlify/edge-functions/entvi-region.js` lets in only Canada and the United States. It needs **IP geolocation** to stay on in Cloudflare (**Network**).

Changes made in live-interviewer do not reach the site until they are copied into `interviewer/`. When copying, keep the edits made for hosting: relative `api/` paths in `app.js` and `review.js`, `timeoutMs`, `isKnownQuestion` and `shorten` in `gemini.js`, the question check in `server.js`, the tests for these in `gemini.test.js`, `CONTACT` in `privacy.js`, the visitor messages in `i18n.js`, and the bot check (`bot-check.js` and where it is used).

The build puts entvi's scripts and styles in a folder named after their contents, such as `/interviewer/v-17e89fae56/`. Cloudflare lets browsers keep these files for 4 hours, so a new folder name is what makes visitors get a change at once.

Test it with `npm test`.

## Run locally

```bash
npm install
npm run serve        # builds into _site/ and serves it
```

To use the editor locally without GitHub sign-in, run `npm run cms` in a second terminal and open `http://localhost:3000/admin/`. Changes are written straight to your local files.

## How it is built

`scripts/build.mjs` copies the static files into `_site/`, turns each Markdown file into a page under `/writing/<slug>/` or `/projects/<slug>/`, and fills the home page sections marked with `<!-- build:… -->`. Sections with no entries are left out. Netlify runs it via `netlify.toml`.

# Neeshal Imrit — personal site

The personal portfolio site for Neeshal Imrit, live at https://cloudhopper.ca. It is a lightweight static site with:

- A clean, Apple-inspired design: system font, generous white space, large headlines and soft rounded cards
- A recruiter-focused introduction and contact CTAs
- Work, experience, education and skills sections
- **Personal projects** and **Writing** (blog) sections, each entry with its own page, written in Markdown
- A content editor at `/admin/` ([Decap CMS](https://decapcms.org)) to write posts and projects in the browser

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

AI feedback stays off until these are set in Netlify (**Project configuration → Environment variables**) and the site is redeployed. Never commit the two keys marked secret.

| Variable | Value |
|---|---|
| `GEMINI_API_KEY` | Secret. Enable billing for it and read the age rule in the [Gemini API terms](https://ai.google.dev/gemini-api/terms) first. |
| `RECAPTCHA_SITE_KEY` | The ID of a score-based website key for `cloudhopper.ca`, from [Google Cloud Fraud Defense](https://console.cloud.google.com/security/recaptcha). |
| `RECAPTCHA_PROJECT_ID` | The Google Cloud project that holds the site key. |
| `RECAPTCHA_API_KEY` | Secret. A Google Cloud API key restricted to the reCAPTCHA Enterprise API. |

What protects entvi:

- **Bots:** every review needs a new reCAPTCHA token, checked in `netlify/lib/captcha.mjs`.
- **Overuse:** 30 requests a minute per IP address (`rateLimit` in `netlify/functions/interviewer.mjs`), and 200 reviews a day for the whole site (`DAILY_REVIEWS` in `netlify/lib/daily-limit.mjs`).
- **Other uses of the AI:** only entvi's own questions are accepted.
- **Country:** `netlify/edge-functions/entvi-region.js` lets in only Canada and the United States. It needs **IP geolocation** to stay on in Cloudflare (**Network**).

Changes made in live-interviewer do not reach the site until they are copied into `interviewer/`. When copying, keep the edits made for hosting: relative `api/` paths in `app.js` and `review.js`, `timeoutMs` in `gemini.js`, `CONTACT` in `privacy.js`, and the visitor messages in `i18n.js`.

Test it with `npm test`.

## Run locally

```bash
npm install
npm run serve        # builds into _site/ and serves it
```

To use the editor locally without GitHub sign-in, run `npm run cms` in a second terminal and open `http://localhost:3000/admin/`. Changes are written straight to your local files.

## How it is built

`scripts/build.mjs` copies the static files into `_site/`, turns each Markdown file into a page under `/writing/<slug>/` or `/projects/<slug>/`, and fills the home page sections marked with `<!-- build:… -->`. Sections with no entries are left out. Netlify runs it via `netlify.toml`.

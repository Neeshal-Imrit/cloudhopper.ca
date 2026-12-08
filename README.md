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

## Run locally

```bash
npm install
npm run serve        # builds into _site/ and serves it
```

To use the editor locally without GitHub sign-in, run `npm run cms` in a second terminal and open `http://localhost:3000/admin/`. Changes are written straight to your local files.

## How it is built

`scripts/build.mjs` copies the static files into `_site/`, turns each Markdown file into a page under `/writing/<slug>/` or `/projects/<slug>/`, and fills the home page sections marked with `<!-- build:… -->`. Sections with no entries are left out. Netlify runs it via `netlify.toml`.

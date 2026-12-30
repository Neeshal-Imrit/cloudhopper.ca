// Decides who can open entvi, by country.
const ALLOWED = ['CA', 'US'];

// Cloudflare sits in front of cloudhopper.ca, so Netlify's own estimate can be the country of a
// Cloudflare server. Cloudflare's header has the visitor's country.
export function countryOf(request, geo) {
  return request.headers.get('cf-ipcountry') ?? geo?.country?.code ?? null;
}

// Visitors whose country is unknown are not let in.
export const isAllowed = (country) => ALLOWED.includes(country);

export const blockedPage = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>entvi</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-content: center; padding: 24px; text-align: center; font: 17px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; color: #1d1d1f; }
    h1 { margin: 0 0 12px; font-size: 2.2rem; letter-spacing: -.025em; line-height: 1.1; }
    p { margin: 0 0 8px; color: #66666b; }
  </style>
</head>
<body>
  <h1>entvi is not available in your region</h1>
  <p>It is open to visitors in Canada and the United States.</p>
  <p lang="fr">entvi est réservé aux visiteurs situés au Canada et aux États-Unis.</p>
</body>
</html>
`;

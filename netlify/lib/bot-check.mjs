// Checks with Cloudflare Turnstile that a review was asked for by a person.
const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const SITE_KEY = '0x4AAAAAAHJ6okvYuzFoMsbo'; // Public: every visitor's browser gets it.
const TIMEOUT_MS = 5_000;

// The check is on only when the secret key is set, so feedback keeps working until then.
export function botCheckConfig() {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  return secret ? { siteKey: SITE_KEY, secret } : null;
}

export async function isPerson(token, secret) {
  if (!token || token.length > 2048) return false;
  try {
    const response = await fetch(VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, response: token }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const result = await response.json();
    if (!result.success) console.error('Bot check refused:', result['error-codes']);
    return result.success === true;
  } catch (err) {
    console.error('Bot check failed:', err.message);
    return false;
  }
}

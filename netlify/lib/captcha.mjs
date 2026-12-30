// Checks a reCAPTCHA token with Google. https://docs.cloud.google.com/recaptcha/docs/create-assessment-website
const MIN_SCORE = 0.5; // From 0 (a bot) to 1 (a person).
const TIMEOUT_MS = 5_000;

// Returns the settings, or null if any of them is missing.
export function captchaConfig(env = process.env) {
  const siteKey = env.RECAPTCHA_SITE_KEY?.trim();
  const projectId = env.RECAPTCHA_PROJECT_ID?.trim();
  const apiKey = env.RECAPTCHA_API_KEY?.trim();
  return siteKey && projectId && apiKey ? { siteKey, projectId, apiKey } : null;
}

// Any doubt counts as "not a person", including when Google cannot be reached.
export async function isHuman(token, { siteKey, projectId, apiKey }) {
  if (!token) return false;
  try {
    const response = await fetch(`https://recaptchaenterprise.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/assessments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey },
      body: JSON.stringify({ event: { token, siteKey, expectedAction: 'review' } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = await response.json();
    if (!response.ok) {
      console.error(`reCAPTCHA answered ${response.status}:`, body.error?.message ?? 'no details');
      return false;
    }
    const { valid, action, invalidReason } = body.tokenProperties ?? {};
    const score = body.riskAnalysis?.score ?? 0;
    const human = valid === true && action === 'review' && score >= MIN_SCORE;
    if (!human) console.warn('reCAPTCHA refused a request:', invalidReason, 'score', score);
    return human;
  } catch (err) {
    console.error('reCAPTCHA check failed:', err.message);
    return false;
  }
}

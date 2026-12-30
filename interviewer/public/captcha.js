// Proves to the server that a review was asked for by a person. Used only where the server sends a site key.
const LOAD_MS = 15_000;
let loading = null;

// Loads Google reCAPTCHA on first use, so it never loads for people who keep AI feedback off.
export function loadCaptcha(siteKey) {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://www.recaptcha.net/recaptcha/enterprise.js?render=${encodeURIComponent(siteKey)}`;
    script.onload = () => globalThis.grecaptcha.enterprise.ready(resolve);
    script.onerror = () => reject(new Error('captcha_blocked'));
    setTimeout(() => reject(new Error('captcha_blocked')), LOAD_MS);
    document.head.append(script);
  }).catch((err) => {
    loading = null; // Lets the next try load it again.
    throw err;
  });
  return loading;
}

// Each token works once and for two minutes, so every request needs a new one.
export async function captchaToken(siteKey) {
  await loadCaptcha(siteKey);
  return globalThis.grecaptcha.enterprise.execute(siteKey, { action: 'review' });
}

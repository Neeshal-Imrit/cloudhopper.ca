// Proves to the server that a person asked for a review. Used only where the server sends a site key.
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const LOAD_MS = 15_000;
const SOLVE_MS = 120_000; // Cloudflare sometimes asks the student to tick a box.
let loading = null;

// Loads Cloudflare Turnstile on first use, so it never loads for people who keep AI feedback off.
export function loadBotCheck() {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.onload = () => resolve(globalThis.turnstile);
    script.onerror = () => reject(new Error('bot_check_blocked'));
    setTimeout(() => reject(new Error('bot_check_blocked')), LOAD_MS);
    document.head.append(script);
  }).catch((err) => {
    loading = null; // Lets the next try load it again.
    throw err;
  });
  return loading;
}

// Each token works once, so every request gets its own check. It stays hidden unless a box must be ticked.
export async function botCheckToken(siteKey, language) {
  const turnstile = await loadBotCheck();
  const holder = document.createElement('div');
  document.getElementById('bot-check').append(holder);
  let widget;
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      const fail = () => {
        reject(new Error('not_human'));
        return true; // Tells Turnstile that the error is handled.
      };
      timer = setTimeout(fail, SOLVE_MS);
      widget = turnstile.render(holder, {
        sitekey: siteKey,
        language,
        appearance: 'interaction-only',
        retry: 'never',
        'response-field': false,
        callback: resolve,
        'error-callback': fail,
        'timeout-callback': fail,
        'unsupported-callback': fail,
      });
    });
  } finally {
    clearTimeout(timer);
    if (widget) turnstile.remove(widget);
    holder.remove();
  }
}

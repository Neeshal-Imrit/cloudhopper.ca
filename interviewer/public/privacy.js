// Email address for privacy questions. The Contact section stays hidden while this is empty.
const CONTACT = 'neeshalimrit@outlook.com';

const TITLES = { en: 'entvi: privacy', fr: 'entvi : confidentialité' };

function setLanguage(language) {
  document.documentElement.lang = language;
  document.title = TITLES[language];
  for (const node of document.querySelectorAll('article')) node.hidden = node.lang !== language;
  for (const node of document.querySelectorAll('[data-language]')) node.setAttribute('aria-pressed', node.dataset.language === language);
}
for (const node of document.querySelectorAll('[data-language]')) {
  node.addEventListener('click', () => setLanguage(node.dataset.language));
}

for (const section of document.querySelectorAll('[data-contact]')) {
  const link = section.querySelector('a');
  link.href = `mailto:${CONTACT}`;
  link.textContent = CONTACT;
  section.hidden = !CONTACT;
}

setLanguage(new URLSearchParams(location.search).get('lang') === 'fr' ? 'fr' : 'en');

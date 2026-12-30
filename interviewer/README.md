# entvi

Timed behavioral interview practice for students, running on your own computer.

## Run it

1. Install [Node.js](https://nodejs.org) 20.12 or later.
2. Open a terminal in this folder and run `npm start`. There is nothing else to install.
3. Open http://localhost:3000 in Chrome.

If port 3000 is taken, use another one: `PORT=3001 npm start` on Mac or Linux, or `$env:PORT=3001; npm start` in Windows PowerShell.

## Turn on AI feedback

The app uses Google Gemini to listen to each answer and score it.

1. Create a key at https://aistudio.google.com/apikey.
2. In this folder, copy `.env.example` to a new file named `.env`.
3. Open `.env`, paste the key after `GEMINI_API_KEY=` and save. There is no need to restart the app.
4. Refresh the page. "Get AI feedback on my answers" is now switched on.

Keep the key private. Git ignores `.env`, and the browser never receives the key.

On Gemini's free tier, Google can use the recordings to improve its products. Use the free tier for your own testing, and turn on billing before students use the app.

Google's terms require API users to be 18 or older, and do not allow the API in apps likely to be used by people under 18.

The app uses `gemini-3.5-flash-lite`, which is fast and low-cost. To use another model, add a line such as `GEMINI_MODEL=gemini-3.8-flash` to `.env`.

## How a session works

- The app opens in English and can be switched to French on the start screen. The language is fixed once the interview starts, and the AI feedback uses the same language.
- The student chooses 1 to 10 questions, 2 to 5 minutes to answer each one, and 1 to 3 minutes to prepare.
- There is no overall time limit. The interview ends after the last question.
- The screen shows the current question number and how many are left.
- The camera is optional and can be switched at any time. Video stays in the browser and is never recorded.
- With feedback on, each answer is recorded and gets a score from 1 to 5 for confidence, content and structure, one thing that worked and one suggestion.
- Notes are kept for each question and can be downloaded at the end. Closing the page clears them.

## Change it

- Questions, in both languages: `public/questions.js`
- Other text, in both languages: `public/i18n.js`
- Setting ranges and defaults: the form in `public/index.html`
- What the AI looks for: `INSTRUCTIONS` in `gemini.js`
- Privacy page, in both languages: `public/privacy.html`. Its contact address is `CONTACT` in `public/privacy.js`
- Tests: `npm test`

## Before you publish

- Set `CONTACT` in `public/privacy.js`. The Contact section is hidden until then.
- Turn on billing for the Gemini key, then remove the free plan paragraph from the privacy page.
- Check the privacy page against the company that hosts the site, and update it if you add analytics, accounts or storage.

---
title: entvi
date: 2026-12-30
summary: A bilingual web app for practicing behavioral interviews out loud, with AI feedback on every answer.
link: https://cloudhopper.ca/interviewer
tags:
  - Node.js
  - Netlify Functions
  - Google Gemini
  - JavaScript
draft: false
---

entvi is a timed practice room for behavioral interviews. You pick how many questions you want, how long you get to prepare and how long you get to answer. Then you answer each question out loud, just like in a real interview. Try it at https://cloudhopper.ca/interviewer.

## How it works

- **English or French.** You choose the language on the start screen, and the questions and feedback follow it.
- **Your settings.** 1 to 10 questions, 2 to 5 minutes per answer and 1 to 3 minutes to prepare.
- **Optional camera.** You can turn the camera on to see yourself. Video stays in your browser and is never recorded.
- **AI feedback.** Each recorded answer goes to Google Gemini, which scores confidence, content and structure from 1 to 5, and names one thing that worked and one thing to improve.
- **Notes.** You can take notes on each question and download them at the end. Closing the page clears them.

## How it's built

The front end is plain HTML, CSS and JavaScript. A small Node.js serverless function on Netlify sends each answer to Gemini, so the API key never reaches the browser.

To keep the AI feedback affordable and safe to leave public, I added a few guards:

- A Cloudflare Turnstile check, so only real people can ask for feedback
- An edge function that only lets visitors from Canada and the United States use the app
- A daily limit on the total number of reviews, stored in Netlify Blobs, which resets at midnight Eastern time

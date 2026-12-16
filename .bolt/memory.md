# Project memory

## Product intent & audience

- NakshatraLive: Vedic astrology app — rashi/kundli calculations from real birth details (date, time, place), with payments.
- Existing app ko repair karna hai — rebuild allowed nahi hai.

## Brand personality & voice

- Dark + Gold premium aesthetic; design explicitly unchanged rakhna hai.

## Visual design & UX direction

- Dark theme with gold accents — koi visual changes allowed nahi (explicit user constraint); fixes functional-only.
- PDF report bhi dark + gold style follow karta hai.

## Decisions, constraints & rationale

- Login: Google sign-in via Firebase (`signInWithPopup`); email/password option bhi hai.
- Rashi calculation real hai: astronomy-engine + Lahiri ayanamsa, birth details se; demo/hardcoded data allowed nahi.
- PayU payment integration code untouched rehna chahiye — modify na karein.
- Build/Preview workflow: pehle install/build/typecheck chala kar errors fix karna, phir user ko Hindi mein summary dena.
- Resolved: missing `server/pdfGenerator.ts` ko actual types/signatures ke hisaab se recreate kiya gaya (upload mein missing thi); server ab HTTP 200 deta hai.
- Install ka version conflict (vite vs esbuild) fix ho chuka hai.

## Open questions & assumptions

- Bundle size ka warning hai — functionality par asar nahi, par optimization ka scope ho sakta hai.
- Firebase project config aur PayU credentials ka setup status unknown — secure storage/env mein hone chahiye; memory mein koi values store na karein.
- Assumption: existing PayU code functional hai aur reference ke roop mein stable hai.
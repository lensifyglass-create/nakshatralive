# Project memory

## Product intent & audience

- NakshatraLive: Vedic astrology app — rashi/kundli calculations from real birth details (date, time, place), with payments.
- Existing app ko repair/evolve karna hai — full rebuild allowed nahi.

## Brand personality & voice

- Dark + Gold premium aesthetic; overall design/layout explicitly unchanged rakhna hai.
- Guru/astro content Hindi/Hinglish me, warm aur personal tone.

## Visual design & UX direction

- Dark navy + gold theme — visual changes allowed nahi (explicit user constraint); fixes functional-only.
- PDF report bhi dark + gold style follow karta hai.
- "नक्षत्र साथी" section ab live chat hai (voice removed): guru image `/public/guru.jpg` gold glowing circle me, fallback ॐ placeholder, koi external URL nahi; green dot "AI गुरु जी ऑनलाइन हैं" badge (no fake names/viewer counts); user gold bubble right, guru dark bubble left; 3 question chips; big input + gold Send; Enter se send; "गुरु जी टाइप कर रहे हैं..." typing dots; mobile par input keyboard ke upar.
- Nakshatra/Tara/Rashi hamesha real calculation se — hardcode nahi.

## Decisions, constraints & rationale

- Login: Google sign-in via Firebase (`signInWithPopup`); email/password option bhi.
- Rashi calculation: astronomy-engine + Lahiri ayanamsa; demo/hardcoded data allowed nahi.
- PayU payment integration code untouched; Firebase untouched; Share/Email buttons, "Mera Aaj Ka Decode" section untouched.
- index.html title change user ne kiya tha — barkarar rakhna hai.
- Nakshatra Saathi: voice (mic/SpeechRecognition/speechSynthesis) puri tarah hata diya; ab chat-only via Netlify function `netlify/functions/saathi-chat.js` — Gemini Flash REST call, `GEMINI_API_KEY` sirf server env me (frontend me kabhi API key nahi), last 6 messages history, system prompt: Hinglish/Hindi, 3-4 chhoti lines, nakshatra naam use karo, koi dar/maut/bimari prediction nahi, chhota upay at end.
- Free limit: 5 sawaal/din via localStorage (date-keyed), chips bhi count hote hain; limit par guru message + input disabled.
- Error handling: network/API fail par Hindi chat message, kabhi blank screen ya English error nahi.
- Dev preview ke liye `server.ts` me same chat endpoint add kiya (PDF routes ke baad, PayU section chhua nahi); `netlify/functions` TS typecheck se excluded.
- Build/Preview workflow: pehle install/build/typecheck, phir user ko Hindi summary.
- Resolved: missing `server/pdfGenerator.ts` recreate kiya gaya (types ke hisaab se); vite/esbuild version conflict fix.

## Open questions & assumptions

- Bundle size warning — functionality par asar nahi, optimization scope hai.
- Firebase config aur PayU credentials setup status unknown — env/secure storage me hone chahiye; memory me koi values store na karein.
- `GEMINI_API_KEY` production (Netlify env) me set hui hai ya nahi — verify karna baaki.
- Assumption: PayU code functional hai, reference ke roop me stable.
- Purana TTS server route ab bhi server me hai (unused) — cleanup ka scope.
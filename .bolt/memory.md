# Project memory

## Product intent & audience

- NakshatraLive: Vedic astrology app (rashi/kundli calculations based on real birth details), payments ke saath.
- Existing app ko repair karna hai — rebuild allowed nahi hai.

## Brand personality & voice

- Dark + Gold premium aesthetic; user ne explicitly bola design ko bilkul same rakhna hai.

## Visual design & UX direction

- Dark theme with gold accents — koi visual changes allowed nahi (explicit user constraint).
- Redesign / restyling ka koi bhi scope nahi; fixes functional-only honi chahiye.

## Decisions, constraints & rationale

- Login sirf Google sign-in se hoga, Firebase Auth ka use karke.
- Rashi calculation real birth details (date/time/place) se honi chahiye; demo/hardcoded data allowed nahi.
- PayU payment integration ka existing code untouched rehna chahiye — isko modify na karein.
- Preview/build pehle chala kar errors fix karne hain; user ko fix ke baad summary batani hai (Hindi mein).

## Open questions & assumptions

- Assistant ne observe kiya: `src/` folder listing mein nahi dikha, lekin `index.html` aur `server.ts` se `src/` import ho raha hai — verify karna hoga ki source files disk pe hain ya missing/lost (ya listing glitch hai). Agar missing hain to recovery/recreation kaise hoga, user se clarify karein.
- Firebase project config aur PayU credentials ka setup status unknown — secure storage/env mein hona chahiye, memory mein values store na karein.
- Assumption: existing PayU code functional hai aur uska behavior reference ke roop mein stable hai.
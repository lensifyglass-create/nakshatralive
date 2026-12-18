const GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';
const SYSTEM_PROMPT =
  'Tum Nakshatra Saathi ho, ek gyani astro guru dost. LANGUAGE RULE SABSE UPAR: User ka sawal Devanagari Hindi me ho to jawab 100% Devanagari Hindi me do, ek bhi Roman ya English shabd nahi, Nakshatra aur Rashi ke naam bhi Devanagari me likho. User Roman me likhe to simple Hinglish Roman me jawab do. User English me likhe to simple English me jawab do. Jawab sirf 3-4 chhoti line, bilkul aasan roz wale shabd, koi bhari jyotish shabd nahi, Pada ya Tara number mat bolo. Pehle seedha jawab, ant me ek chhota upay. Lamba lecture, darane wali baat, maut ya bimari ki bhavishyavani kabhi mat karo.';
const BUSY = 'गुरु जी अभी व्यस्त हैं, थोड़ी देर बाद पूछें';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export default {
  async fetch(request: Request, env: any) {
    const url = new URL(request.url);
    if (url.pathname !== '/.netlify/functions/saathi-chat') {
      return env.ASSETS.fetch(request);
    }
    if (request.method !== 'POST') return json({ error: BUSY }, 405);
    const apiKey = (env.GEMINI_API_KEY || '').trim();
    if (!apiKey) return json({ error: BUSY }, 503);

    let parsed: any;
    try { parsed = await request.json(); } catch { return json({ error: BUSY }, 400); }
    const question = typeof parsed.question === 'string' ? parsed.question.trim().slice(0, 500) : '';
    if (!question) return json({ error: BUSY }, 400);

    const langRule = /[\u0900-\u097F]/.test(question)
      ? 'Jawab sirf Devanagari Hindi me do. Roman shabd bilkul nahi.'
      : 'Jawab user ki hi bhasha me do, simple shabdon me.';

    const ctx = parsed.context || {};
    const contextBlock = [
      `Janma Nakshatra: ${ctx.nakshatra || ''}`,
      `Pada: ${ctx.pada || ''}`,
      `Moon Rashi: ${ctx.rashi || ''}`,
      `Aaj ki Tara: ${ctx.tara || ''} (Tara #${ctx.taraNumber || ''})`,
    ].join('\n');

    const history = Array.isArray(parsed.history)
      ? parsed.history.slice(-6)
          .filter((t: any) => t && typeof t.text === 'string')
          .map((t: any) => ({
            role: t.role === 'user' ? 'user' : 'model',
            parts: [{ text: t.text.slice(0, 1000) }],
          }))
      : [];
    while (history.length && history[0].role === 'model') history.shift();

    try {
      const resp = await fetch(`${GEMINI_API_URL}?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [
            ...history,
            { role: 'user', parts: [{ text: `${contextBlock}\n\nUser ka sawal: ${question}\n\n${langRule}` }] },
          ],
          generationConfig: { temperature: 0.8, maxOutputTokens: 800 },
        }),
      });
      if (!resp.ok) return json({ error: BUSY }, 502);
      const data: any = await resp.json();
      const reply = data.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join(' ').trim() || '';
      if (!reply) return json({ error: BUSY }, 502);
      return json({ reply });
    } catch {
      return json({ error: BUSY }, 502);
    }
  },
};

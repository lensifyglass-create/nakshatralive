const GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';

const BUSY = 'गुरु जी अभी व्यस्त हैं, थोड़ी देर बाद पूछें';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function pickLangText(value: any, language: string): string {
  if (!value || typeof value !== 'object') return '';
  if (language === 'Hindi') return value.Hindi || '';
  if (language === 'Hinglish') return value.Hinglish || '';
  return value.English || '';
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

    const guru = parsed.guru || {};
    const guruName = typeof guru.name === 'string' && guru.name ? guru.name : 'गुरु संजय जी';
    const guruAge = typeof guru.age === 'number' ? guru.age : 48;
    const guruStyle = typeof guru.style === 'string' && guru.style ? guru.style : 'shant, samjhane wala andaaz';

    const language = typeof parsed.language === 'string' ? parsed.language : '';
    const langRule = /[\u0900-\u097F]/.test(question) || language === 'Hindi'
      ? 'Jawab sirf Devanagari Hindi me do. Roman ya English shabd bilkul nahi. Nakshatra aur Rashi ke naam bhi Devanagari me likho.'
      : language === 'English'
        ? 'Reply only in simple English.'
        : 'Jawab user ki hi bhasha me do, simple shabdon me.';

    const ctx = parsed.context || {};
    const lines: string[] = [];
    const add = (label: string, value: any) => {
      if (value !== undefined && value !== null && value !== '') lines.push(`${label}: ${value}`);
    };

    add('User ka naam', ctx.userName);
    add('Janm tithi', ctx.dob);
    add('Janm samay', ctx.birthTime);
    add('Janm sthan', ctx.birthPlace);
    add('Janma Nakshatra', ctx.nakshatra);
    add('Nakshatra number', ctx.nakshatraNumber);
    add('Pada', ctx.pada);
    add('Moon Rashi', ctx.rashi);
    add('Naam akshar', ctx.naamAkshar);
    add('Janma grah', ctx.janmaPlanet);
    add('Gana', ctx.janmaGana);
    add('Tatva', ctx.janmaElement);
    add('Lagna Rashi', ctx.lagnaRashi);
    add('Lagna Nakshatra', ctx.lagnaNakshatra);
    add('Surya Rashi', ctx.sunRashi);
    add('Shukra Rashi', ctx.venusRashi);
    add('Shukra Nakshatra', ctx.venusNakshatra);
    add('Lagna se Shukra ka bhav', ctx.venusHouseFromLagna);
    add('Chauthe bhav ki Rashi', ctx.fourthHouseRashi);
    add('Chauthe bhav ka swami', ctx.fourthHouseLord);
    add('Saatve bhav ki Rashi', ctx.seventhHouseRashi);
    add('Saatve bhav ka swami', ctx.seventhHouseLord);
    add('Abhi Chandra ka Nakshatra', ctx.liveMoonNakshatra);
    add('Abhi Chandra ka Pada', ctx.liveMoonPada);
    add('Aaj ki tareekh (IST)', ctx.todayIstDate);
    add('Aaj ki Tara', ctx.tara);
    add('Tara number', ctx.taraNumber);
    add('Aaj ki Gold Energy %', ctx.goldEnergyPct);
    add('Aaj ka matlab', pickLangText(ctx.todayMeaning, language));
    add('Aaj kya karein', pickLangText(ctx.todayDo, language));
    add('Aaj kya na karein', pickLangText(ctx.todayAvoid, language));
    add('Prem Yog %', ctx.premYogPct);
    add('Property Yog %', ctx.propertyYogPct);
    add('Paisa signal %', ctx.signalMoneyPct);
    add('Career signal %', ctx.signalCareerPct);
    add('Sehat signal %', ctx.signalHealthPct);
    add('Paisa salah', pickLangText(ctx.signalMoneyAdvice, language));
    add('Career salah', pickLangText(ctx.signalCareerAdvice, language));
    add('Sehat salah', pickLangText(ctx.signalHealthAdvice, language));

    const hasRealData = Boolean(ctx.nakshatra && ctx.rashi);
    const contextBlock = lines.length
      ? `User ki REAL kundli jaankari (jawab sirf isi par based ho):\n${lines.join('\n')}`
      : 'User ki kundli jaankari abhi nahi mili hai.';

    const systemPrompt =
      `Tum ${guruName} ho, umar ${guruAge} saal. Tumhara andaaz: ${guruStyle}. ` +
      'Tum NakshatraLive par user se seedha baat kar rahe ho, jaise asli guru baat karta hai. ' +
      'Kabhi mat bolo ki tum AI ho, model ho ya program ho. Apna naam sirf tab lo jab baat shuru ho ya user poochhe. ' +
      'LANGUAGE RULE SABSE UPAR: ' + langRule + ' ' +
      'REAL DATA RULE: Jawab sirf neeche di gayi user ki real kundli jaankari se banao. Koi demo jawab, banaya hua data, nakli yog ya andaze wali baat bilkul mat bolo. ' +
      'Jo jaankari neeche nahi hai, use invent mat karo. Agar kundli jaankari hi nahi hai, to pyar se janm tithi, janm samay aur janm sthan poochho, jawab mat banao. ' +
      'Prem yog poochhe to Prem Yog % aur Shukra ki jaankari use karo. Property poochhe to Property Yog % aur chauthe bhav ki jaankari use karo. ' +
      'Aaj ka din poochhe to aaj ki Tara, Gold Energy aur aaj ka matlab use karo. Paisa, career, sehat poochhe to unke signal % aur salah use karo. ' +
      'Jawab sirf 3-4 chhoti line, bilkul aasan roz wale shabd, koi bhari jyotish shabd nahi, Pada ya Tara number mat bolo. ' +
      'Pehle seedha jawab, ant me ek chhota upay. Lamba lecture, darane wali baat, maut ya bimari ki bhavishyavani kabhi mat karo.';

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
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [
            ...history,
            {
              role: 'user',
              parts: [{
                text: `${contextBlock}\n\nReal kundli data mila hai: ${hasRealData ? 'haan' : 'nahi'}\n\nUser ka sawal: ${question}\n\n${langRule}`,
              }],
            },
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

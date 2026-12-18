const GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';

const SYSTEM_PROMPT =
  'Tum Nakshatra Saathi ho, ek gyani astro guru dost. Hinglish/Hindi me jawab do, jis bhasha me user likhe usi me. Jawab 3-4 chhoti line me, garam aur personal. User ke Nakshatra ka naam lekar baat karo. Lamba lecture, darane wali baat, maut/bimari ki bhavishyavani kabhi mat karo. Ant me ek chhota upay ya salah do.';

const NO_KEY_ERROR = 'गुरु जी अभी व्यस्त हैं, थोड़ी देर बाद पूछें';

interface ChatTurn {
  role: 'user' | 'guru';
  text: string;
}

interface SaathiChatRequest {
  question?: unknown;
  history?: unknown;
  context?: unknown;
}

function buildContextBlock(ctx: unknown): string {
  if (!ctx || typeof ctx !== 'object') return '';
  const c = ctx as Record<string, unknown>;
  const pick = (k: string) => (typeof c[k] === 'string' || typeof c[k] === 'number' ? String(c[k]) : '');
  return [
    `Janma Nakshatra: ${pick('nakshatra')}`,
    `Pada: ${pick('pada')}`,
    `Moon Rashi: ${pick('rashi')}`,
    `Aaj ki Tara: ${pick('tara')} (Tara #${pick('taraNumber')})`,
    `Gold Energy: ${pick('goldEnergyPct')}%`,
  ]
    .filter((line) => !line.endsWith(': ') && !line.endsWith(': #') && !line.endsWith(': 0%'))
    .join('\n');
}

export const handler = async (event: { httpMethod?: string; body?: string | null }) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json',
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      statusCode: 503,
      headers: corsHeaders,
      body: JSON.stringify({ error: NO_KEY_ERROR }),
    };
  }

  let parsed: SaathiChatRequest;
  try {
    parsed = JSON.parse(event.body || '{}') as SaathiChatRequest;
  } catch {
    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: NO_KEY_ERROR }),
    };
  }

  const question = typeof parsed.question === 'string' ? parsed.question.trim().slice(0, 500) : '';
  if (!question) {
    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: NO_KEY_ERROR }),
    };
  }

  const historyTurns: ChatTurn[] = Array.isArray(parsed.history)
    ? (parsed.history as unknown[])
        .filter(
          (t): t is { role: string; text: string } =>
            Boolean(t && typeof t === 'object' && typeof (t as { text?: unknown }).text === 'string')
        )
        .slice(-6)
        .map((t) => ({
          role: t.role === 'user' ? 'user' : 'guru',
          text: t.text.slice(0, 1000),
        }))
    : [];

  const contextBlock = buildContextBlock(parsed.context);
  const contents = [
    ...historyTurns.map((turn) => ({
      role: turn.role === 'user' ? 'user' : 'model',
      parts: [{ text: turn.text }],
    })),
    {
      role: 'user',
      parts: [{ text: contextBlock ? `${contextBlock}\n\nUser ka sawal: ${question}` : question }],
    },
  ];

  try {
    const resp = await fetch(`${GEMINI_API_URL}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents,
        generationConfig: { temperature: 0.8, maxOutputTokens: 300 },
      }),
    });

    if (!resp.ok) {
      return {
        statusCode: 502,
        headers: corsHeaders,
        body: JSON.stringify({ error: NO_KEY_ERROR }),
      };
    }

    const data = (await resp.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const reply = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join(' ').trim() || '';

    if (!reply) {
      return {
        statusCode: 502,
        headers: corsHeaders,
        body: JSON.stringify({ error: NO_KEY_ERROR }),
      };
    }

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({ reply }),
    };
  } catch {
    return {
      statusCode: 502,
      headers: corsHeaders,
      body: JSON.stringify({ error: NO_KEY_ERROR }),
    };
  }
};

export default handler;

import type { ReplySource } from './types';

export const AFK_TIMEOUT_MS = 45_000;

export const QUICK_REPLY_TEXT: Record<'google' | 'busy', string> = {
  google: 'Google je la bro 😭 (you have internet right there)',
  busy: 'Tengah sibuk sikit sekarang, tanya balik nanti ya 🙏',
};

export const AFK_EXCUSES: string[] = [
  "Hmm... Hazmi's brain timed out (45s). Probably went to grab teh tarik. Try asking again in a bit!",
  'Error 408: Hazmi is AFK staring at his ceiling. In the meantime, honestly just Google it lah.',
  'Hazmi saw your message, nodded thoughtfully, and then forgot to type. Maybe ping again?',
  'Processing... still processing... okay yeah Hazmi definitely left his phone on silent. Ask again later!',
  "My neural network (one guy on Telegram) didn't respond within 45 seconds. Have you tried turning it off and on again?",
  'Hazmi is currently away from keyboard. Here is a certified half-assed answer: it depends, bro.',
];

function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY || import.meta.env.GEMINI_API_KEY || '').trim();
}

function pickRandomExcuse(): string {
  const index = Math.floor(Math.random() * AFK_EXCUSES.length);
  return AFK_EXCUSES[index];
}

export async function generateFallbackReply(
  userPrompt: string | null,
  reason: 'afk' | 'ai-button'
): Promise<{ content: string; source: ReplySource }> {
  const apiKey = getGeminiApiKey();

  if (apiKey && userPrompt) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);

      const systemText =
        reason === 'ai-button'
          ? 'You are HazmiGPT, a cheeky, casual Malaysian-friendly AI assistant. Hazmi pressed the "Let AI handle" button on Telegram because he is lazy to reply manually. Answer the user concisely (1-3 sentences), helpful enough, with a slightly playful, laid-back tone.'
          : 'You are HazmiGPT\'s AFK auto-responder. Hazmi did not reply on Telegram within 45 seconds, so you are stepping in. Give a casual, slightly half-assed yet mildly helpful 1-3 sentence response.';

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: systemText }],
            },
            contents: [
              {
                role: 'user',
                parts: [{ text: userPrompt }],
              },
            ],
            generationConfig: {
              maxOutputTokens: 220,
              temperature: 0.85,
            },
          }),
        }
      );

      clearTimeout(timeout);

      if (response.ok) {
        const data = (await response.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const text = data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? '')
          .join('')
          .trim();

        if (text) {
          return { content: text, source: 'fallback-ai' };
        }
      }
    } catch (err) {
      console.warn('[HazmiGPT] Gemini fallback failed, using offline excuse:', err);
    }
  }

  return {
    content: pickRandomExcuse(),
    source: 'fallback-afk',
  };
}

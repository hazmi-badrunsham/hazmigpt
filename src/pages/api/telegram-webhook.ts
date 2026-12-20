import type { APIRoute } from 'astro';
import {
  processTelegramUpdate,
  type TelegramUpdate,
} from '../../lib/telegram-handler';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  try {
    const update = (await request.json()) as TelegramUpdate;
    await processTelegramUpdate(update);

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('[HazmiGPT] POST /api/telegram-webhook error:', err);
    // Always return 200 so Telegram does not stall webhook delivery with infinite retries
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};

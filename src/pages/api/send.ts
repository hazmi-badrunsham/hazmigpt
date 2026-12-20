import type { APIRoute } from 'astro';
import {
  appendMessage,
  isValidSessionId,
  saveTelegramMapping,
} from '../../lib/storage';
import { forwardMessageToTelegram } from '../../lib/telegram';
import type { ChatMessage } from '../../lib/types';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = (await request.json()) as {
      sessionId?: unknown;
      message?: unknown;
    };

    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
    const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';

    if (!isValidSessionId(sessionId)) {
      return new Response(
        JSON.stringify({ error: 'Invalid or missing sessionId.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (!rawMessage) {
      return new Response(
        JSON.stringify({ error: 'Message cannot be empty.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const content = rawMessage.slice(0, 2000);
    const now = Date.now();
    const userMessage: ChatMessage = {
      id: `usr-${now}-${Math.random().toString(36).slice(2, 8)}`,
      role: 'user',
      content,
      createdAt: now,
    };

    const session = await appendMessage(sessionId, userMessage, {
      markPending: true,
    });

    const tgResult = await forwardMessageToTelegram(sessionId, content);

    if (tgResult.ok && tgResult.messageId) {
      await saveTelegramMapping(tgResult.messageId, {
        sessionId,
        userMessageId: userMessage.id,
        createdAt: now,
      });
    } else if (tgResult.error) {
      console.warn('[HazmiGPT] Telegram forward warning:', tgResult.error);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        message: userMessage,
        messages: session.messages,
        pending: session.pendingSince !== null,
        pendingSince: session.pendingSince,
        telegramForwarded: tgResult.ok,
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (err) {
    console.error('[HazmiGPT] POST /api/send error:', err);
    return new Response(
      JSON.stringify({ error: 'Failed to process message.' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

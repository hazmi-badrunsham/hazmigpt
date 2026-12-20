import type { APIRoute } from 'astro';
import { AFK_TIMEOUT_MS, generateFallbackReply } from '../../lib/fallback';
import { appendMessage, getSession, isValidSessionId } from '../../lib/storage';
import { syncTelegramUpdatesInDev } from '../../lib/telegram-handler';
import type { ChatMessage } from '../../lib/types';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  try {
    const sessionId = (url.searchParams.get('sessionId') ?? '').trim();

    if (!isValidSessionId(sessionId)) {
      return new Response(
        JSON.stringify({ error: 'Invalid or missing sessionId.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (import.meta.env.DEV) {
      await syncTelegramUpdatesInDev();
    }

    let session = await getSession(sessionId);

    if (!session) {
      return new Response(
        JSON.stringify({
          sessionId,
          messages: [],
          pending: false,
          pendingSince: null,
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
          },
        }
      );
    }

    // Trigger AFK fallback if Hazmi hasn't replied within 45 seconds
    if (
      session.pendingSince !== null &&
      Date.now() - session.pendingSince >= AFK_TIMEOUT_MS
    ) {
      const pendingMarker = session.pendingSince;
      const fallback = await generateFallbackReply(session.lastUserPrompt, 'afk');
      const fallbackMessage: ChatMessage = {
        id: `afk-${pendingMarker}`,
        role: 'assistant',
        content: fallback.content,
        createdAt: Date.now(),
        source: fallback.source,
      };

      session = await appendMessage(sessionId, fallbackMessage, {
        clearPending: true,
      });
    }

    return new Response(
      JSON.stringify({
        sessionId: session.sessionId,
        messages: session.messages,
        pending: session.pendingSince !== null,
        pendingSince: session.pendingSince,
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
    console.error('[HazmiGPT] GET /api/poll error:', err);
    return new Response(
      JSON.stringify({ error: 'Failed to poll session.' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

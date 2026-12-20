import { generateFallbackReply, QUICK_REPLY_TEXT } from './fallback';
import {
  appendMessage,
  getSession,
  getTelegramMapping,
  isValidSessionId,
} from './storage';
import {
  answerCallbackQuery,
  getTelegramConfig,
  sendTelegramNotice,
} from './telegram';
import type { ChatMessage } from './types';

export interface TelegramUser {
  id: number;
}

export interface TelegramChat {
  id: number;
}

export interface TelegramMessage {
  message_id: number;
  text?: string;
  caption?: string;
  chat: TelegramChat;
  from?: TelegramUser;
  reply_to_message?: {
    message_id: number;
  };
}

export interface TelegramCallbackQuery {
  id: string;
  from: TelegramUser;
  data?: string;
  message?: TelegramMessage;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
}

function isAuthorizedChat(
  chatId: string,
  candidateIds: Array<number | undefined>
): boolean {
  if (!chatId) return false;
  return candidateIds.some(
    (id) => id !== undefined && String(id) === String(chatId)
  );
}

export async function processTelegramUpdate(
  update: TelegramUpdate
): Promise<void> {
  const { chatId } = getTelegramConfig();

  // 1. Handle 1-tap inline keyboard button presses
  if (update.callback_query) {
    const cq = update.callback_query;
    const allowed = isAuthorizedChat(chatId, [
      cq.message?.chat?.id,
      cq.from?.id,
    ]);

    if (!allowed) {
      await answerCallbackQuery(cq.id, 'Unauthorized.');
      return;
    }

    const data = cq.data ?? '';
    const parts = data.split(':');
    // Expected format: qr:<action>:<sessionId>
    if (parts.length === 3 && parts[0] === 'qr') {
      const action = parts[1];
      const sessionId = parts[2];

      if (!isValidSessionId(sessionId)) {
        await answerCallbackQuery(cq.id, 'Invalid session.');
        return;
      }

      if (action === 'google' || action === 'busy') {
        const replyMsg: ChatMessage = {
          id: `qr-${cq.id}`,
          role: 'assistant',
          content: QUICK_REPLY_TEXT[action],
          createdAt: Date.now(),
          source: 'quick-reply',
        };

        await appendMessage(sessionId, replyMsg, { clearPending: true });
        await answerCallbackQuery(
          cq.id,
          action === 'google' ? 'Sent "Google je la"!' : 'Sent "Tengah sibuk"!'
        );
      } else if (action === 'ai') {
        const session = await getSession(sessionId);
        const fallback = await generateFallbackReply(
          session?.lastUserPrompt ?? null,
          'ai-button'
        );

        const replyMsg: ChatMessage = {
          id: `ai-${cq.id}`,
          role: 'assistant',
          content: fallback.content,
          createdAt: Date.now(),
          source: fallback.source,
        };

        await appendMessage(sessionId, replyMsg, { clearPending: true });
        await answerCallbackQuery(cq.id, '🤖 AI reply sent!');
      } else {
        await answerCallbackQuery(cq.id, 'Unknown action.');
      }
    } else {
      await answerCallbackQuery(cq.id);
    }

    return;
  }

  // 2. Handle manual swipe-to-reply messages from Hazmi
  if (update.message) {
    const msg = update.message;
    const allowed = isAuthorizedChat(chatId, [msg.chat?.id, msg.from?.id]);

    if (!allowed) return;

    const replyToId = msg.reply_to_message?.message_id;
    const replyText = (msg.text ?? msg.caption ?? '').trim();

    if (replyToId && replyText) {
      const mapping = await getTelegramMapping(replyToId);

      if (mapping && isValidSessionId(mapping.sessionId)) {
        const replyMsg: ChatMessage = {
          id: `tg-${msg.message_id}`,
          role: 'assistant',
          content: replyText,
          createdAt: Date.now(),
          source: 'human',
        };

        await appendMessage(mapping.sessionId, replyMsg, {
          clearPending: true,
        });
      } else {
        await sendTelegramNotice(
          'Could not find the matching HazmiGPT session for that message.',
          msg.message_id
        );
      }
    }
  }
}

// Local-dev-only helper: pulls updates via getUpdates when testing on localhost without a webhook
const globalForDevPoll = globalThis as unknown as {
  __hazmigptTgOffset?: number;
  __hazmigptTgSyncing?: boolean;
};

export async function syncTelegramUpdatesInDev(): Promise<void> {
  if (!import.meta.env.DEV) return;
  if (globalForDevPoll.__hazmigptTgSyncing) return;

  const { botToken } = getTelegramConfig();
  if (!botToken) return;

  globalForDevPoll.__hazmigptTgSyncing = true;
  try {
    const offset = globalForDevPoll.__hazmigptTgOffset ?? 0;
    const url = `https://api.telegram.org/bot${botToken}/getUpdates?timeout=0${
      offset ? `&offset=${offset}` : ''
    }`;

    const res = await fetch(url);
    // 409 Conflict means a webhook is already configured — skip local polling silently
    if (res.status === 409 || !res.ok) return;

    const data = (await res.json()) as {
      ok: boolean;
      result?: TelegramUpdate[];
    };

    if (!data.ok || !Array.isArray(data.result)) return;

    for (const update of data.result) {
      globalForDevPoll.__hazmigptTgOffset = Math.max(
        globalForDevPoll.__hazmigptTgOffset ?? 0,
        update.update_id + 1
      );
      await processTelegramUpdate(update);
    }
  } catch {
    // Ignore transient network errors in local dev
  } finally {
    globalForDevPoll.__hazmigptTgSyncing = false;
  }
}

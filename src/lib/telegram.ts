import { getShortSessionId } from './storage';

export function getTelegramConfig() {
  return {
    botToken: (process.env.TELEGRAM_BOT_TOKEN || import.meta.env.TELEGRAM_BOT_TOKEN || '').trim(),
    chatId: (process.env.TELEGRAM_CHAT_ID || import.meta.env.TELEGRAM_CHAT_ID || '').trim(),
  };
}

export interface SendTelegramResult {
  ok: boolean;
  messageId?: number;
  error?: string;
}

export async function forwardMessageToTelegram(
  sessionId: string,
  userMessage: string
): Promise<SendTelegramResult> {
  const { botToken, chatId } = getTelegramConfig();

  if (!botToken || !chatId) {
    return {
      ok: false,
      error: 'Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID environment variables.',
    };
  }

  const shortId = getShortSessionId(sessionId);
  const text = `[Session #${shortId}] User:\n${userMessage}`;

  const inlineKeyboard = {
    inline_keyboard: [
      [
        { text: 'Google je la', callback_data: `qr:google:${sessionId}` },
        { text: 'Tengah sibuk', callback_data: `qr:busy:${sessionId}` },
      ],
      [{ text: '🤖 Let AI handle', callback_data: `qr:ai:${sessionId}` }],
    ],
  };

  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        reply_markup: inlineKeyboard,
      }),
    });

    const data = (await res.json()) as {
      ok: boolean;
      result?: { message_id: number };
      description?: string;
    };

    if (!res.ok || !data.ok || !data.result) {
      return {
        ok: false,
        error: data.description ?? `Telegram API HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      messageId: data.result.message_id,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to reach Telegram API',
    };
  }
}

export async function answerCallbackQuery(
  callbackQueryId: string,
  text?: string
): Promise<void> {
  const { botToken } = getTelegramConfig();
  if (!botToken) return;

  try {
    await fetch(`https://api.telegram.org/bot${botToken}/answerCallbackQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        callback_query_id: callbackQueryId,
        text,
      }),
    });
  } catch (err) {
    console.warn('[HazmiGPT] Failed to answerCallbackQuery:', err);
  }
}

export async function sendTelegramNotice(
  text: string,
  replyToMessageId?: number
): Promise<void> {
  const { botToken, chatId } = getTelegramConfig();
  if (!botToken || !chatId) return;

  try {
    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        ...(replyToMessageId ? { reply_to_message_id: replyToMessageId } : {}),
      }),
    });
  } catch {
    // Non-critical notification
  }
}

import { getStore } from '@netlify/blobs';
import type { ChatMessage, ChatSession, TelegramMessageMapping } from './types';

const STORE_NAME = 'hazmigpt-chat';
const SESSION_PREFIX = 'session:';
const TG_MAP_PREFIX = 'tgmap:';

// Local-only in-memory fallback when running `astro dev` outside `netlify dev`
const globalForMemory = globalThis as unknown as {
  __hazmigptMemoryStore?: Map<string, string>;
  __hazmigptWarnedMemory?: boolean;
};

function getMemoryStore(): Map<string, string> {
  if (!globalForMemory.__hazmigptMemoryStore) {
    globalForMemory.__hazmigptMemoryStore = new Map<string, string>();
  }
  if (!globalForMemory.__hazmigptWarnedMemory) {
    globalForMemory.__hazmigptWarnedMemory = true;
    console.warn(
      '[HazmiGPT] Netlify Blobs environment not detected — using in-memory store for local dev. Use `netlify dev` or deploy to Netlify for persistent Netlify Blobs.'
    );
  }
  return globalForMemory.__hazmigptMemoryStore;
}

interface KVAdapter {
  getJson<T>(key: string): Promise<T | null>;
  setJson<T>(key: string, value: T): Promise<void>;
}

function getKV(): KVAdapter {
  try {
    const store = getStore({ name: STORE_NAME, consistency: 'strong' });
    return {
      async getJson<T>(key: string): Promise<T | null> {
        const data = await store.get(key, { type: 'json' });
        return (data as T | null) ?? null;
      },
      async setJson<T>(key: string, value: T): Promise<void> {
        await store.setJSON(key, value);
      },
    };
  } catch {
    const mem = getMemoryStore();
    return {
      async getJson<T>(key: string): Promise<T | null> {
        const raw = mem.get(key);
        if (!raw) return null;
        return JSON.parse(raw) as T;
      },
      async setJson<T>(key: string, value: T): Promise<void> {
        mem.set(key, JSON.stringify(value));
      },
    };
  }
}

export function isValidSessionId(sessionId: string): boolean {
  return /^[a-zA-Z0-9_-]{4,48}$/.test(sessionId);
}

export function getShortSessionId(sessionId: string): string {
  return sessionId.slice(0, 6);
}

export async function getSession(sessionId: string): Promise<ChatSession | null> {
  if (!isValidSessionId(sessionId)) return null;
  const kv = getKV();
  return kv.getJson<ChatSession>(`${SESSION_PREFIX}${sessionId}`);
}

export async function saveSession(session: ChatSession): Promise<void> {
  const kv = getKV();
  await kv.setJson(`${SESSION_PREFIX}${session.sessionId}`, session);
}

export async function appendMessage(
  sessionId: string,
  message: ChatMessage,
  options: { markPending?: boolean; clearPending?: boolean } = {}
): Promise<ChatSession> {
  const existing = await getSession(sessionId);
  const now = Date.now();

  const session: ChatSession = existing ?? {
    sessionId,
    messages: [],
    pendingSince: null,
    lastUserPrompt: null,
    updatedAt: now,
  };

  // Deduplicate by message id if retried
  if (!session.messages.some((m) => m.id === message.id)) {
    session.messages.push(message);
  }

  if (message.role === 'user') {
    session.lastUserPrompt = message.content;
  }

  if (options.markPending) {
    session.pendingSince = now;
  }
  if (options.clearPending) {
    session.pendingSince = null;
  }

  session.updatedAt = now;
  await saveSession(session);
  return session;
}

export async function saveTelegramMapping(
  telegramMessageId: number,
  mapping: TelegramMessageMapping
): Promise<void> {
  const kv = getKV();
  await kv.setJson(`${TG_MAP_PREFIX}${telegramMessageId}`, mapping);
}

export async function getTelegramMapping(
  telegramMessageId: number
): Promise<TelegramMessageMapping | null> {
  const kv = getKV();
  return kv.getJson<TelegramMessageMapping>(`${TG_MAP_PREFIX}${telegramMessageId}`);
}

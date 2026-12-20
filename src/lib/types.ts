export type MessageRole = 'user' | 'assistant';

export type ReplySource =
  | 'human'
  | 'quick-reply'
  | 'fallback-ai'
  | 'fallback-afk';

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: number;
  source?: ReplySource;
}

export interface ChatSession {
  sessionId: string;
  messages: ChatMessage[];
  pendingSince: number | null;
  lastUserPrompt: string | null;
  updatedAt: number;
}

export interface TelegramMessageMapping {
  sessionId: string;
  userMessageId: string;
  createdAt: number;
}

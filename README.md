# HazmiGPT

A human-in-the-loop web chat app styled in **Modern Windows XP** that looks like an AI chatbot, but routes every visitor message straight to your Telegram so you can reply manually (with 1-tap quick replies and an automatic 45-second AFK fallback).

## Stack

- **Astro** + **Tailwind CSS** deployed on **Netlify** (`@astrojs/netlify`)
- **Netlify Blobs** (`@netlify/blobs`) for zero-setup chat session & Telegram message mapping storage
- **Telegram Bot API** (inline keyboard quick replies + swipe-to-reply routing)
- **Optional Gemini API** fallback when `GEMINI_API_KEY` is set

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` for local testing and add these environment variables in **Netlify Site Configuration → Environment Variables**:
   - `TELEGRAM_BOT_TOKEN` — token from [@BotFather](https://t.me/BotFather)
   - `TELEGRAM_CHAT_ID` — your numeric Telegram chat ID (check with [@userinfobot](https://t.me/userinfobot))
   - `GEMINI_API_KEY` *(optional)* — enables Gemini fallback replies when AFK or tapping **🤖 Let AI handle**

3. Deploy to Netlify (push to Git and connect the repo, or run `netlify deploy --prod`).

## Register the Telegram Webhook

Once deployed to Netlify, register your Telegram webhook with this `curl` command (replace `<TELEGRAM_BOT_TOKEN>` and `<your-site>`):

```bash
curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url": "https://<your-site>.netlify.app/api/telegram-webhook"}'
```

To verify the webhook is active:

```bash
curl "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/getWebhookInfo"
```

## How to Reply on Telegram

- **1-Tap Quick Replies:** Tap **Google je la**, **Tengah sibuk**, or **🤖 Let AI handle** directly below any forwarded message.
- **Manual Reply:** Swipe-to-reply to any forwarded `[Session #xxxxxx]` message in Telegram and type your response. Multiple concurrent visitors are routed automatically via `reply_to_message.message_id`.
- **AFK Fallback:** If you don't respond within 45 seconds, HazmiGPT automatically sends a casual fallback reply (Gemini if `GEMINI_API_KEY` is configured, otherwise a funny offline excuse from `src/lib/fallback.ts`).

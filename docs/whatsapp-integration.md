# WhatsApp Integration Setup Guide

This guide explains how to integrate Brain Dump with WhatsApp using Twilio.

## Overview

The integration allows users to:

- Send text messages to create notes
- Send voice messages that get transcribed automatically
- Search notes and view tags via commands

## Architecture

```
User sends WhatsApp message
        ↓
    Twilio receives it
        ↓
    Webhook: /api/webhooks/whatsapp
        ↓
    Find user by phone number
        ↓
    Process message (text/voice/command)
        ↓
    Create note in database
        ↓
    Send confirmation back via Twilio
```

## Setup Steps

### 1. Database Migration

First, run the Prisma migration to add the required fields:

```bash
# Generate migration
yarn prisma migrate dev --name add-whatsapp-fields

# Or if you prefer to just push changes
yarn prisma db push

# Regenerate Prisma client
yarn prisma generate
```

This adds:

- `phone` field to the `User` model (for linking WhatsApp numbers)
- `source` field to the `Note` model (to track where notes come from)

### 2. Twilio Account Setup

1. **Create a Twilio account**: https://www.twilio.com/try-twilio

2. **Get your credentials** from the Twilio Console:

   - Account SID
   - Auth Token

3. **Set up WhatsApp Sandbox** (for testing):

   - Go to: Messaging → Try it out → Send a WhatsApp message
   - Follow the instructions to connect your phone to the sandbox
   - Note the sandbox number (e.g., `whatsapp:+14155238886`)

4. **Configure the webhook**:
   - In the WhatsApp sandbox settings, set:
   - **When a message comes in**: `https://your-domain.com/api/webhooks/whatsapp`
   - **Method**: POST

### 3. Environment Variables

Add these to your `.env` file:

```env
# Twilio Configuration
TWILIO_ACCOUNT_SID=your_account_sid
TWILIO_AUTH_TOKEN=your_auth_token
TWILIO_WHATSAPP_NUMBER=whatsapp:+14155238886
```

### 4. Update Settings Page

Add a phone number field to the settings page so users can link their WhatsApp.

### 5. Testing Locally

Use ngrok to expose your local server:

```bash
# Install ngrok
brew install ngrok

# Start your Next.js server
yarn dev

# In another terminal, expose it
ngrok http 3000
```

Then use the ngrok URL in your Twilio webhook settings.

## WhatsApp Commands

Users can use these commands:

| Command           | Description              |
| ----------------- | ------------------------ |
| `/help`           | Show available commands  |
| `/recent`         | Show 5 most recent notes |
| `/search [query]` | Search notes             |
| `/tags`           | Show all tags            |

Any other message creates a new note.

## Features

### Text Messages

- Simply send any text to create a note
- AI automatically generates tags
- Title is extracted from the first line

### Voice Messages

- Send a voice note
- It gets transcribed using your configured speech provider
- The transcription becomes the note content

### Media (Future)

- Images can be saved with notes
- PDFs and documents can be processed

## Production Deployment

For production, you'll need to:

1. **Apply for WhatsApp Business API access**:

   - Go to https://developers.facebook.com
   - Create a Meta Business account
   - Apply for WhatsApp Business API

2. **Migrate from Sandbox**:

   - Get a dedicated WhatsApp number
   - Complete business verification
   - Update webhook URL to production domain

3. **Add webhook verification**:
   - Verify requests are from Twilio using the signature

## Security Considerations

1. **Validate Twilio signatures** in production:

```typescript
import twilio from "twilio";

const twilioSignature = request.headers.get("X-Twilio-Signature");
const isValid = twilio.validateRequest(
  process.env.TWILIO_AUTH_TOKEN!,
  twilioSignature!,
  webhookUrl,
  Object.fromEntries(formData)
);
```

2. **Rate limit** the webhook to prevent abuse

3. **Verify phone numbers** before linking to accounts

## Alternatives to Twilio

If you prefer other services:

### WhatsApp Cloud API (Direct)

- Free tier: 1,000 conversations/month
- Requires business verification
- Docs: https://developers.facebook.com/docs/whatsapp/cloud-api

### 360dialog

- WhatsApp Business API partner
- Competitive pricing
- https://www.360dialog.com

### MessageBird

- Multi-channel support
- European-based
- https://messagebird.com

## Troubleshooting

### "Phone number not linked"

- User needs to add their phone number in Settings
- Phone must match exactly (with country code)

### "Transcription failed"

- Check OPENAI_API_KEY is set
- Verify audio format is supported

### Messages not received

- Check Twilio console for errors
- Verify webhook URL is accessible
- Check ngrok tunnel is running (for local dev)

## Cost Estimates

### Twilio Pricing (as of 2024)

- WhatsApp messages: ~$0.005-0.08 per message (varies by country)
- Phone number: ~$1/month

### OpenAI Whisper (for voice transcription)

- ~$0.006 per minute of audio

## Future Enhancements

- [ ] Two-way sync (send notes from app to WhatsApp)
- [ ] Scheduled reminders via WhatsApp
- [ ] Share notes to WhatsApp contacts
- [ ] WhatsApp-based authentication

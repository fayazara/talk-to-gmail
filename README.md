# Talk to Gmail

AI Agent for managing your Gmail account using natural language.

https://github.com/user-attachments/assets/087e76a7-28a4-47fc-999a-de448dd1f9f7

Built with

- [Cloudflare Workers](https://workers.cloudflare.com)
- [Cloudflare AI SDK](https://agents.cloudflare.com)
- [Gmail API](https://developers.google.com/gmail/api)
- [OpenAI](https://openai.com) (or any OpenAI-compatible provider)
- [Vercel AI SDK](https://sdk.vercel.ai)
- [Streandown](https://streamdown.ai)
- [React](https://react.dev)
- [Tailwind CSS](https://tailwindcss.com)
- [Vite](https://vite.dev)

> [!WARNING]  
> Experimental Project: This is an experimental project to learn Cloudflare's AI SDK. It is quite functional but use at your own risk.

## ✨ Features

- Chat with your Gmail using plain English
- Read and search emails by sender, subject, content, or date
- Compose and send new emails with CC/BCC support
- Reply to emails (including reply-all)
- Forward emails to new recipients
- Delete emails (trash or permanent)
- Archive, star, mark important, report spam
- Mark emails as read/unread
- Full label management - create, rename, recolour, delete, and apply labels
- Bulk actions across a search ("label everything from X as Work", "archive all newsletters")
- Drafts - save, list, send, delete
- Mailbox overview and per-label counts
- Get unread email counts
- Summarize recent emails
- Context-aware email management ("delete that", "reply to the latest")
- Schedule tasks

## 🛠️ Prerequisites

### Required API Keys & Setup

1. **An AI provider**: an [OpenAI API key](https://platform.openai.com/api-keys), or any
   OpenAI-compatible endpoint (OpenRouter, Groq, Together, DeepSeek, Ollama, LM Studio, a
   self-hosted gateway, ...) configured through `OPENAI_BASE_URL`. See
   [Using a different AI provider](#-using-a-different-ai-provider).

2. **Google Cloud Console Setup**:
   - Create a project in [Google Cloud Console](https://console.cloud.google.com/)
   - Enable the Gmail API
   - Create OAuth 2.0 credentials:
     - Go to "Credentials" → "Create Credentials" → "OAuth 2.0 Client IDs"
     - Application type: "Web application"
     - Add authorized redirect URI, for local development: `http://localhost:5173/oauth/gmail/callback`
   - Note down your **Client ID** and **Client Secret**

3. **Required Gmail API Scopes**: The app requests these scopes:
   - `gmail.readonly` - Read emails
   - `gmail.modify` - Modify emails (mark as read, archive, star, labels)
   - `gmail.compose` - Compose emails and drafts
   - `gmail.send` - Send emails
   - `gmail.labels` - Create, rename and delete labels
   - `userinfo.email` - Get user email for authentication

   Enable each of these on the OAuth consent screen. If you are upgrading an
   existing install, disconnect and reconnect Gmail once so the new scopes are
   granted.

### Cloudflare Account

- Sign up at [Cloudflare](https://cloudflare.com)
- Install [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/install-and-update/)

## 🚀 Local Development

1. **Clone the repository**:

```bash
git clone https://github.com/fayazara/talk-to-gmail.git
cd talk-to-gmail
```

2. **Install dependencies**:

```bash
npm install
```

3. **Set up environment variables**:

Create a `.dev.vars` file in the root directory:

```env
OPENAI_API_KEY=your_openai_api_key_here
# Optional - any OpenAI-compatible endpoint, defaults to https://api.openai.com/v1
OPENAI_BASE_URL=
# Optional - model id, defaults to gpt-5-mini
OPENAI_MODEL=
GOOGLE_CLIENT_ID=your_google_client_id_here
GOOGLE_CLIENT_SECRET=your_google_client_secret_here
GOOGLE_REDIRECT_URI=http://localhost:5173/oauth/gmail/callback
```

Or copy the template: `cp .dev.vars.example .dev.vars`

4. **Create KV namespace for token storage**:

```bash
npx wrangler kv namespace create "GMAIL_TOKENS"
npx wrangler kv namespace create "GMAIL_TOKENS" --preview
```

Update the `wrangler.jsonc` file with your KV namespace IDs:

- Replace `your_kv_namespace_id_here` with the ID from the first command
- Replace `your_preview_kv_namespace_id_here` with the preview ID from the second command

5. **Run locally**:

```bash
npm run dev
```

6. **Open in browser**: Navigate to `http://localhost:5173`

## 🌐 Deployment

1. **Set production secrets**:

```bash
npx wrangler secret put OPENAI_API_KEY
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put GOOGLE_REDIRECT_URI

# Only if you use a provider other than OpenAI
npx wrangler secret put OPENAI_BASE_URL
npx wrangler secret put OPENAI_MODEL
```

## 🔌 Using a different AI provider

The agent talks to any API that speaks the OpenAI `/chat/completions` protocol. Point it
somewhere else with two variables — no code changes:

| Provider              | `OPENAI_BASE_URL`                                                 | Example `OPENAI_MODEL`      |
| --------------------- | ----------------------------------------------------------------- | --------------------------- |
| OpenAI (default)      | _leave empty_                                                     | `gpt-5-mini`                |
| OpenRouter            | `https://openrouter.ai/api/v1`                                    | `openai/gpt-4o-mini`        |
| Groq                  | `https://api.groq.com/openai/v1`                                  | `llama-3.3-70b-versatile`   |
| Together AI           | `https://api.together.xyz/v1`                                     | `Qwen/Qwen2.5-72B-Instruct` |
| DeepSeek              | `https://api.deepseek.com/v1`                                     | `deepseek-chat`             |
| Ollama (local)        | `http://localhost:11434/v1`                                       | `qwen3:8b`                  |
| LM Studio (local)     | `http://localhost:1234/v1`                                        | whatever you loaded         |
| Cloudflare AI Gateway | `https://gateway.ai.cloudflare.com/v1/<account>/<gateway>/openai` | `gpt-5-mini`                |

```env
OPENAI_API_KEY=sk-or-v1-...
OPENAI_BASE_URL=https://openrouter.ai/api/v1
OPENAI_MODEL=openai/gpt-4o-mini
```

Notes:

- Include the version path (usually `/v1`) in the URL — the app appends `/chat/completions` to it.
- Requests to a custom base URL are sent in the AI SDK's `compatible` mode, which leaves out
  OpenAI-only request fields that some gateways reject.
- Local servers that don't check keys (Ollama, LM Studio, llama.cpp) can leave
  `OPENAI_API_KEY` empty — setting `OPENAI_BASE_URL` is enough.
- **Tool calling is required.** This agent is all tools, so pick a model that supports
  function calling; models without it will chat but never touch your inbox.

## 💻 Running it fully on your laptop

`npm run dev` already runs everything locally — Vite starts
[workerd](https://github.com/cloudflare/workerd) (the same open source runtime Cloudflare
uses) on your machine, and the Durable Object + KV namespace are simulated on disk under
`.wrangler/state`. No Cloudflare account, no deploy, and the KV ids in `wrangler.jsonc` can
stay as placeholders for local use.

So the only things leaving your laptop are the Gmail/Calendar API calls and the model
requests. For an offline-except-Gmail setup, run a local model:

```bash
ollama serve
ollama pull qwen3:8b
```

```env
# .dev.vars
OPENAI_BASE_URL=http://localhost:11434/v1
OPENAI_MODEL=qwen3:8b
```

Then `npm run dev` and open `http://localhost:5173`. Note that the app is still built on the
Workers runtime and the Agents SDK (Durable Objects), so it runs _locally_ rather than on
plain Node.js — running it under Node/Express would mean replacing the agent, storage, and
routing layers.

## 💬 Usage Examples

Once connected to Gmail, you can use natural language commands:

- **Reading Emails**:
  - "What was my last email?"
  - "Summarize my last 5 emails"
  - "Search emails from work"
  - "How many unread emails do I have?"

- **Managing Emails**:
  - "Reply to my latest email"
  - "Forward that email to john@example.com"
  - "Delete the last email"
  - "Mark all emails from spam@example.com as read"

- **Composing Emails**:
  - "Send an email to test@example.com about the meeting"
  - "Compose an email to the team with subject 'Weekly Update'"

### Environment Variables

| Variable               | Description                                                         | Required                         |
| ---------------------- | ------------------------------------------------------------------- | -------------------------------- |
| `OPENAI_API_KEY`       | API key for your AI provider                                        | ✅ (except keyless local models) |
| `OPENAI_BASE_URL`      | OpenAI-compatible endpoint. Defaults to `https://api.openai.com/v1` | ❌                               |
| `OPENAI_MODEL`         | Model id. Defaults to `gpt-5-mini`                                  | ❌                               |
| `GOOGLE_CLIENT_ID`     | Google OAuth Client ID                                              | ✅                               |
| `GOOGLE_CLIENT_SECRET` | Google OAuth Client Secret                                          | ✅                               |
| `GOOGLE_REDIRECT_URI`  | OAuth redirect URI                                                  | ✅                               |

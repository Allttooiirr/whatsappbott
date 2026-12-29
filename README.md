# MK Family AI WhatsApp Restaurant Guide

**Hackathon prototype** — an AI-powered restaurant and menu guide for a demo WhatsApp conversation, using a local JSON menu database.

- **Repository:** https://github.com/Allttooiirr/whatsappbott
- **Branch used for the current implementation:** `feature/mk-family-complete-guide`
- **Demo hosting:** Render (configure your own public service URL).

## 1. Short solution description

MK Family AI is a conversational restaurant guide prototype for eight restaurants in Aktobe. A user can write a request in natural Russian, Kazakh, mixed Russian/Kazakh, or supported Kazakh Latin transliteration. The bot extracts the user's intent and constraints, searches the supplied menu database, and returns menu-grounded suggestions.

The prototype is intended for a hackathon demonstration. It does not represent an official MK Family service, does not connect to real restaurant operations, and must not be used to accept real customer orders or payments.

## 2. Data sources

### Main data source: `menu.json`

The repository's `menu.json` file is the single source of truth for the restaurant and menu information used by the application, including the restaurant list, menu items, prices, descriptions, opening hours, and delivery rules represented in that file.

The application loads this JSON locally through `menu-engine.js`. Search, filtering, recommendations, price display, restaurant lookup, and availability checks are grounded in this data.

**No external menu, restaurant, pricing, map, or inventory API is currently used.** The AI model must not invent menu items, prices, discounts, or restaurant facts. If a requested item cannot be matched to the database, the bot should say that it could not find a match rather than fabricate one. Menu accuracy depends on the completeness and freshness of `menu.json`.

## 3. APIs and AI models

| Component | Technology / API | Purpose |
|---|---|---|
| Conversational intent extraction and natural-language fallback | Google Gemini API — Generative Language API, `generateContent` | Interprets free-form user messages and extracts intent/constraints. |
| Default Gemini model | `gemini-2.5-flash` | Default model; can be overridden with `GEMINI_MODEL`. |
| WhatsApp messaging transport | Vonage Messages API WhatsApp Sandbox | Receives inbound sandbox messages through a webhook and sends bot replies. |
| Application server | Node.js 20+ and Express | Hosts the demo UI, health endpoint, and messaging webhooks. |
| Menu data | Local `menu.json` | Authoritative source for menu and restaurant facts; not an external API. |

The model name is configurable. The application uses deterministic/local fallback logic when a Gemini key is not configured or a model request fails; this fallback is more limited than AI interpretation.

### WhatsApp sandbox note

This prototype uses the **Vonage WhatsApp Messages API Sandbox**, not Meta WhatsApp Cloud API. Sandbox setup and participation are controlled by Vonage. A sandbox number/account may need to be joined or allow-listed according to the Vonage dashboard instructions. It is a demo transport, not a production WhatsApp Business integration.

## 4. Main functionality

- Restaurant and menu discovery across the restaurants represented in the JSON database.
- Menu search and recommendations grounded in the local data.
- Budget, group-size, cuisine, and spicy-food constraints where supported by the menu data and intent parser.
- Russian and Kazakh message handling, including selected Latin transliteration aliases.
- Clarification flow for missing order details.
- Cart and multi-step demo order flow with explicit user confirmation.
- Delivery or pickup selection and collection of order details in the conversation flow.
- Operator handoff path for the demo, subject to environment configuration.
- WhatsApp inbound and outbound messaging through Vonage Sandbox webhooks.
- Browser-based demonstration interface.
- Health-check endpoint.

## 5. Architecture

1. Vonage Sandbox sends an inbound WhatsApp message to the application's inbound webhook.
2. `server.js` parses the webhook and passes the message to `handleMessage` in `ai.js`.
3. The intent layer uses Gemini when configured, with local parsing/fallback behavior.
4. `ai.js` calls `menu-engine.js` to search and filter the contents of `menu.json`.
5. The response is sent back through the Vonage Messages API.
6. The browser demo uses the same application logic.

Important files:
- `server.js` — Express server and Vonage/WhatsApp webhook integration.
- `ai.js` — conversation handling, intent parsing, Gemini integration, and order flow.
- `menu-engine.js` — local JSON loading, menu search, restaurant lookup, and filtering.
- `menu.json` — menu and restaurant data.
- `public/` — web demonstration interface.
- `tests/` — automated tests.

## 6. Setup

### Requirements

- Node.js 20 or newer
- A Google AI Studio / Gemini API key for AI intent extraction
- A Vonage account with access to the WhatsApp Messages API Sandbox
- A public HTTPS deployment URL for webhook callbacks

### Environment variables

Set these in your local `.env` file or the hosting provider's environment-variable settings. Never commit secrets.

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | For Gemini features | Google Gemini API key. |
| `GEMINI_MODEL` | Optional | Gemini model name; defaults to `gemini-2.5-flash`. |
| `VONAGE_API_KEY` | For Vonage | Vonage API key. |
| `VONAGE_API_SECRET` | For Vonage | Vonage API secret. |
| `VONAGE_WHATSAPP_NUMBER` | For Vonage | WhatsApp sender/ sandbox number in the format expected by Vonage. |
| `VONAGE_MESSAGES_URL` | Optional | Messages API endpoint; defaults to `https://messages-sandbox.nexmo.com/v1/messages`. |
| `OPERATOR_WHATSAPP_NUMBER` | Optional | Operator destination number, if handoff is configured. |
| `PORT` | Optional | Server port; hosting platforms such as Render provide this automatically. |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` | Meta integration only | Legacy/optional Meta Cloud API settings. They are not used for the current Vonage Sandbox messaging path. |

### Run locally

```bash
npm install
```

Create a `.env` file and add the required environment variables.

```bash
npm start
```

Open `http://localhost:3000` (or the port assigned through `PORT`). Health check: `/health`.

Run automated tests:

```bash
npm test
```

## 7. Render deployment

1. Connect the GitHub repository to Render as a **Web Service**.
2. Select the branch containing the implementation: `feature/mk-family-complete-guide` (or merge it into your chosen deployment branch and select that branch).
3. Runtime: Node.
4. Build command: `npm install`.
5. Start command: `npm start`.
6. Add the environment variables listed above in Render's Environment settings.
7. Deploy and wait for the service status to become **Live**.
8. Configure the Vonage Sandbox inbound webhook to the public HTTPS URL of the deployed service, using the inbound route implemented in `server.js` (currently `/webhooks/inbound-message`).
9. Configure the message-status callback to `/webhooks/message-status`, if required by the Vonage dashboard.
10. Send a sandbox test message and inspect Render **Logs** for runtime errors.

Render's **Events** page shows deployment events; message-processing errors are found in **Logs**.

## 8. Prototype limitations and responsible use

- This is a hackathon demo, not a production ordering platform or official restaurant integration.
- The WhatsApp connection is a Vonage sandbox. It is not a live production business number.
- Menu information is only as current as `menu.json`; restaurant staff must verify availability and final prices in any real-world setting.
- The project does not process payments.
- A submitted demo order is not a confirmed restaurant order.
- Sessions and carts are stored in process memory and can be lost on restart; this is not suitable for production or multiple server instances.
- Delivery feasibility, actual delivery times, and branch availability must be confirmed by a human.
- Allergy and food-safety questions must be referred to restaurant staff; the JSON data may not contain a complete verified allergen record.
- Gemini is used to interpret language, not as an authoritative source of menu facts. Menu facts must come from `menu.json`.
- API quotas, model availability, sandbox policies, and message-delivery restrictions depend on the external providers.

## 9. Security

- Keep API keys and secrets in environment variables only.
- Never commit `.env`, API keys, API secrets, access tokens, or webhook credentials.
- Rotate any credential that has been accidentally exposed.
- Treat user messages as untrusted input. Model output must not override application rules or the JSON menu source.
- Do not send real customer personal data through this hackathon sandbox.

## 10. Project link

GitHub repository: https://github.com/Allttooiirr/whatsappbott

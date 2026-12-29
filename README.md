# MK Family AI Guide

AI restaurant guide for 8 MK Family restaurants in Aktobe. The existing `menu.json` is the single source of menu items, prices, restaurant details, opening hours and delivery rules.

## Requirements
- Node.js 20+
- OpenAI API key (optional; deterministic fallback is available)
- Meta WhatsApp Cloud API credentials for WhatsApp messaging

## Run locally
1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env`
3. Add environment values.
4. Start: `npm start`
5. Open `http://localhost:3000`
6. Health check: `http://localhost:3000/health`

## Features
- Menu-grounded recommendations: all dishes and prices are read from `menu.json`.
- Filters for cuisine, budget, group size and spicy preference.
- Russian/Kazakh/mixed text intent extraction, with a deterministic fallback.
- Latin transliteration aliases for common Kazakh requests.
- Cart, delivery/pickup choice, address/time capture and explicit confirmation.
- WhatsApp Cloud API webhook verification, inbound text handling and outbound text replies.
- Optional operator forwarding after the user confirms the order.
- Basic webhook signature validation when `WHATSAPP_APP_SECRET` is configured.
- Duplicate webhook message suppression.
- Responsive web demo interface.

## WhatsApp setup
1. Create a Meta app and add WhatsApp.
2. Obtain a WhatsApp access token and Phone Number ID.
3. Set `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, and `WHATSAPP_APP_SECRET` in the hosting environment.
4. Set `OPERATOR_WHATSAPP_NUMBER` to the operator's WhatsApp number in international digits-only format (no plus sign), if operator forwarding is required.
5. Deploy this Node.js app to a public HTTPS host.
6. In Meta Webhooks, subscribe to the WhatsApp `messages` field and set callback URL to `https://YOUR_DOMAIN/webhook`.
7. Use the same value for the Verify Token in Meta and `WHATSAPP_VERIFY_TOKEN`.
8. Send a test message from a WhatsApp account allowed by the Meta test setup.

WhatsApp free-form replies are subject to Meta's customer-service window and messaging policies. Outside the allowed window, an approved template may be required.

## Deployment
This is a persistent Node.js/Express server. Deploy to a Node.js host that supports a long-running web process and HTTPS (for example Render, Railway, or a VPS). Do not assume static-only hosting is sufficient for the WhatsApp webhook. Configure all environment variables in the host dashboard, never in source code.

## Important prototype limitations
- Sessions and carts are held in process memory. They reset on restart and are not shared across multiple server instances. Add Redis/PostgreSQL before production.
- Operator handoff is forwarded only if `OPERATOR_WHATSAPP_NUMBER` is configured and the operator number is eligible to receive the business-initiated WhatsApp message under Meta messaging rules. Otherwise the request is logged to server output.
- No payment is taken and no order is considered accepted until the restaurant/operator confirms it.
- Menu prices and availability can change; the operator must confirm final price and availability.
- The source menu does not provide a complete verified allergen list. The bot must hand allergy questions to an operator.
- Opening-hour and delivery details come from the supplied JSON. The operator confirms actual delivery feasibility.
- The AI model extracts intent only. It cannot create menu items, change prices, grant discounts or override application rules.

## Security
- Never commit `.env` or API credentials.
- Configure `WHATSAPP_APP_SECRET` in production to validate Meta webhook signatures.
- Use a long random `WHATSAPP_VERIFY_TOKEN`.
- Restrict access to hosting logs and operator contact data.

import "dotenv/config";
import crypto from "node:crypto";
import express from "express";
import { handleMessage } from "./ai.js";

const app = express();
app.use(express.json({
  limit: "2mb",
  verify: (req, res, buffer) => { req.rawBody = Buffer.from(buffer); }
}));
app.use(express.static("public"));

const sessions = new Map();
const processedMessages = new Map();
const MAX_SESSIONS = 5000;

function getSession(id) {
  if (!sessions.has(id)) {
    if (sessions.size >= MAX_SESSIONS) sessions.delete(sessions.keys().next().value);
    sessions.set(id, { cart: [], lastResults: [], step: null });
  }
  return sessions.get(id);
}

app.get("/health", (req, res) => res.json({ ok: true, service: "MK Family AI Guide" }));

app.post("/api/chat", async (req, res) => {
  const message = String(req.body?.message || "").slice(0, 1500);
  const sessionId = String(req.body?.sessionId || "web-demo").slice(0, 100);
  if (!message.trim()) return res.status(400).json({ error: "Введите сообщение" });
  try {
    const result = await handleMessage(message, getSession("web:" + sessionId));
    if (result.handoff) console.log("OPERATOR HANDOFF", JSON.stringify({ sessionId, order: result.order || null }));
    res.json({ reply: result.reply, results: result.results || [] });
  } catch (error) {
    console.error("Chat error:", error);
    res.status(500).json({ reply: "Возникла ошибка. Попробуйте ещё раз." });
  }
});

function verifyMetaSignature(req) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  const signature = req.get("x-hub-signature-256") || "";
  if (!signature.startsWith("sha256=") || !req.rawBody) return false;
  const expected = "sha256=" + crypto.createHmac("sha256", secret).update(req.rawBody).digest("hex");
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function sendWhatsAppText(to, body) {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) {
    console.warn("WhatsApp credentials are not configured; outbound message skipped.");
    return false;
  }
  const version = process.env.WHATSAPP_API_VERSION || "v23.0";
  const response = await fetch("https://graph.facebook.com/" + version + "/" + phoneNumberId + "/messages", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: String(to),
      type: "text",
      text: { preview_url: false, body: String(body).slice(0, 4000) }
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("WhatsApp send failed:", response.status, JSON.stringify(data));
    return false;
  }
  return true;
}

async function sendVonageText(to, body) {
  const apiKey = process.env.VONAGE_API_KEY;
  const apiSecret = process.env.VONAGE_API_SECRET;
  const sender = process.env.VONAGE_WHATSAPP_NUMBER;
  if (!apiKey || !apiSecret || !sender) {
    console.error("Vonage credentials missing: set VONAGE_API_KEY, VONAGE_API_SECRET and VONAGE_WHATSAPP_NUMBER.");
    return false;
  }
  const endpoint = process.env.VONAGE_MESSAGES_URL || "https://messages-sandbox.nexmo.com/v1/messages";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(apiKey + ":" + apiSecret).toString("base64"),
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify({
      channel: "whatsapp",
      message_type: "text",
      to: String(to).replace(/^\\+/, ""),
      from: String(sender).replace(/^\\+/, ""),
      text: String(body).slice(0, 3000)
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Vonage send failed:", response.status, JSON.stringify(data));
    return false;
  }
  return true;
}

async function notifyOperator(from, order) {
  const operator = process.env.OPERATOR_WHATSAPP_NUMBER;
  const lines = order?.items?.map((item) => "- " + item.quantity + " x " + item.name + " (" + item.unitPrice + " ₸)") || [];
  const text = order
    ? "Новая заявка MK Family\nКлиент: " + from + "\n" + lines.join("\n") +
      "\nИтого по меню: " + (order.total || 0) + " ₸\nПолучение: " + (order.fulfillment || "не указано") +
      "\nАдрес: " + (order.address || "самовывоз / не указан") + "\nВремя: " + (order.time || "не указано") +
      "\nПожалуйста, подтвердите наличие и финальную стоимость."
    : "Клиент " + from + " запросил оператора MK Family. Продолжите диалог и уточните вопрос.";
  if (!operator) {
    console.warn("OPERATOR_WHATSAPP_NUMBER is not set. Handoff was logged but not forwarded.");
    console.log("ORDER HANDOFF", text);
    return false;
  }
  return sendWhatsAppText(operator, text);
}

function verifyToken(req, res) {
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  const valid = expected &&
    req.query["hub.mode"] === "subscribe" &&
    req.query["hub.verify_token"] === expected;
  return valid ? res.status(200).send(req.query["hub.challenge"]) : res.sendStatus(403);
}

app.get("/webhook", verifyToken);

async function processWebhook(body) {
  for (const entry of body?.entry || []) {
    for (const change of entry?.changes || []) {
      const value = change?.value || {};
      for (const message of value.messages || []) {
        if (!message.id || processedMessages.has(message.id)) continue;
        processedMessages.set(message.id, Date.now());
        if (processedMessages.size > 10000) {
          const oldest = processedMessages.keys().next().value;
          processedMessages.delete(oldest);
        }

        const from = message.from;
        let text = "";
        if (message.type === "text") text = message.text?.body || "";
        else if (message.type === "interactive") {
          text = message.interactive?.button_reply?.title || message.interactive?.list_reply?.title || "";
        } else {
          await sendWhatsAppText(from, "Пока я понимаю текстовые сообщения. Напишите ваш вопрос обычным сообщением.");
          continue;
        }

        const result = await handleMessage(text, getSession("wa:" + from));
        await sendWhatsAppText(from, result.reply);
        if (result.handoff) await notifyOperator(from, result.order || null);
      }
    }
  }
}

app.post("/webhooks/inbound-message", (req, res) => {
  const body = req.body || {};
  // Acknowledge quickly; Vonage retries callbacks that do not receive 200/204.
  res.sendStatus(200);
  (async () => {
    const messageId = body.message_uuid || body.message?.id;
    if (messageId && processedMessages.has(messageId)) return;
    if (messageId) {
      processedMessages.set(messageId, Date.now());
      if (processedMessages.size > 10000) processedMessages.delete(processedMessages.keys().next().value);
    }
    const from = typeof body.from === "string" ? body.from : body.from?.number;
    const text = body.text || body.message?.content?.text || body.message?.text || "";
    if (!from || !text || (body.channel && body.channel !== "whatsapp")) {
      console.warn("Ignored unsupported Vonage inbound payload:", JSON.stringify({ channel: body.channel, message_type: body.message_type }));
      return;
    }
    const result = await handleMessage(String(text).slice(0, 1500), getSession("wa:" + from));
    await sendVonageText(from, result.reply);
    if (result.handoff) {
      console.log("VONAGE OPERATOR HANDOFF", JSON.stringify({ from, order: result.order || null }));
      const operator = process.env.OPERATOR_WHATSAPP_NUMBER;
      if (operator) {
        const lines = result.order?.items?.map((item) => "- " + item.quantity + " x " + item.name + " (" + item.unitPrice + " ₸)") || [];
        const note = "Новая заявка MK Family\\nКлиент: " + from + "\\n" + lines.join("\\n") +
          "\\nИтого: " + (result.order?.total || 0) + " ₸\\nПолучение: " + (result.order?.fulfillment || "не указано") +
          "\\nАдрес: " + (result.order?.address || "не указан") + "\\nВремя: " + (result.order?.time || "не указано");
        await sendVonageText(operator, note);
      }
    }
  })().catch((error) => console.error("Vonage inbound processing error:", error));
});

app.post("/webhooks/message-status", (req, res) => {
  const body = req.body || {};
  console.log("Vonage message status:", JSON.stringify({
    message_uuid: body.message_uuid || body.message?.id || null,
    status: body.status || body.message_status || "unknown",
    timestamp: body.timestamp || null
  }));
  res.sendStatus(200);
});

app.post("/webhook", (req, res) => {
  if (!verifyMetaSignature(req)) return res.sendStatus(401);
  res.sendStatus(200);
  processWebhook(req.body).catch((error) => console.error("Webhook processing error:", error));
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log("MK Family AI Guide listening on port " + port));

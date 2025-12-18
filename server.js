import express from "express";
import axios from "axios";

const app = express();
app.use(express.json());

const {
  VERIFY_TOKEN,        // lo inventas tú (ej: "twotravel_verify_123")
  PAGE_ACCESS_TOKEN,   // token de la Page enlazada a IG
  PAGE_ID,             // id de la Page
  GRAPH_VERSION = "v21.0",
  PORT = 3000,
} = process.env;

/**
 * Verificación del webhook (Meta hace un GET con hub.challenge)
 */
app.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

/**
 * Recibe eventos (mensajes entrantes)
 * Nota: La estructura exacta del payload depende de la suscripción (Instagram Messaging webhooks).
 */
app.post("/webhook", async (req, res) => {
  try {
    const body = req.body;

    // Responde rápido a Meta (ack)
    res.sendStatus(200);

    // Recorre entradas
    const entries = body.entry || [];
    for (const entry of entries) {
      const messagingEvents = entry.messaging || [];
      for (const event of messagingEvents) {
        const senderId = event.sender?.id;        // IGSID normalmente
        const text = event.message?.text;

        // Ignora eco/mensajes sin texto
        if (!senderId || !text || event.message?.is_echo) continue;

        // Tu lógica de respuesta (simple)
        const reply = buildAutoReply(text);

        // Envía respuesta
        await sendInstagramMessage(senderId, reply);
      }
    }
  } catch (err) {
    // Ya respondimos 200 arriba; solo log
    console.error("Webhook error:", err?.response?.data || err.message);
  }
});

function buildAutoReply(incomingText) {
  const t = incomingText.toLowerCase();

  if (t.includes("precio") || t.includes("tarifa")) {
    return "¡Hola! 🙌 Para cotizar: ¿fecha del servicio, ciudad y # de personas?";
  }

  return "¡Hola! Soy el auto-reply de Two Travel 🙌 ¿Para qué fecha, ciudad y cuántas personas? (te respondo apenas lo tenga).";
}

/**
 * Envío por Send API (Instagram Messaging via Page)
 * Endpoint recomendado: /PAGE-ID/messages  :contentReference[oaicite:3]{index=3}
 */
async function sendInstagramMessage(igScopedId, messageText) {
  if (!PAGE_ACCESS_TOKEN || !PAGE_ID) throw new Error("Faltan PAGE_ACCESS_TOKEN o PAGE_ID");

  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${PAGE_ID}/messages`;
  const payload = {
    messaging_type: "RESPONSE",
    recipient: { id: igScopedId },
    message: { text: messageText },
  };

  await axios.post(url, payload, {
    params: { access_token: PAGE_ACCESS_TOKEN },
    timeout: 15000,
  });
}

app.listen(PORT, () => console.log(`Webhook listening on :${PORT}`));

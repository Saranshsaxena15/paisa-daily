// Paisa Daily sign-in server: sends and checks real SMS codes with Twilio Verify.
// No npm packages needed. Node 18+.
//
//   TWILIO_ACCOUNT_SID=ACxxx TWILIO_AUTH_TOKEN=xxx TWILIO_VERIFY_SID=VAxxx node index.mjs
//
// Then start the app with EXPO_PUBLIC_OTP_API_URL=http://<your-computer-ip>:8787

import http from 'node:http';

const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SID } = process.env;
const PORT = Number(process.env.PORT || 8787);

if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_VERIFY_SID) {
  console.error('Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_VERIFY_SID first.');
  process.exit(1);
}

const auth = 'Basic ' + Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64');
const base = `https://verify.twilio.com/v2/Services/${TWILIO_VERIFY_SID}`;

// Simple abuse guard: at most 5 sends per number per hour.
const sends = new Map();
function allowSend(phone) {
  const now = Date.now();
  const recent = (sends.get(phone) || []).filter((t) => now - t < 3600_000);
  if (recent.length >= 5) return false;
  recent.push(now);
  sends.set(phone, recent);
  return true;
}

const validPhone = (p) => typeof p === 'string' && /^\+91[6-9]\d{9}$/.test(p);

async function twilio(path, params) {
  const res = await fetch(`${base}/${path}`, {
    method: 'POST',
    headers: { Authorization: auth, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' });
  res.end(JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 10_000) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(raw || '{}'));
      } catch {
        resolve({});
      }
    });
  });
}

http
  .createServer(async (req, res) => {
    if (req.method === 'OPTIONS') return send(res, 204, {});
    if (req.method !== 'POST') return send(res, 404, { error: 'Not found' });
    const body = await readJson(req);

    if (req.url === '/otp/send') {
      if (!validPhone(body.phone)) return send(res, 400, { error: 'Enter a valid Indian mobile number.' });
      if (!allowSend(body.phone)) return send(res, 429, { error: 'Too many codes requested. Try again in an hour.' });
      const r = await twilio('Verifications', { To: body.phone, Channel: 'sms' });
      return r.ok ? send(res, 200, { ok: true }) : send(res, 502, { error: 'Could not send the SMS. Try again.' });
    }

    if (req.url === '/otp/verify') {
      if (!validPhone(body.phone) || !/^\d{4,8}$/.test(String(body.code))) return send(res, 400, { error: 'Invalid code.' });
      const r = await twilio('VerificationCheck', { To: body.phone, Code: String(body.code) });
      if (r.ok && r.data.status === 'approved') return send(res, 200, { ok: true });
      return send(res, 401, { ok: false, error: "That code isn't right, or it expired." });
    }

    send(res, 404, { error: 'Not found' });
  })
  .listen(PORT, () => console.log(`Sign-in server on http://localhost:${PORT}`));

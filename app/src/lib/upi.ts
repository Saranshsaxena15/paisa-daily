/** Reading UPI QR codes, building payment links, and reading payment receipts. */

export interface UpiPayee {
  /** UPI ID, like shop@okicici. */
  vpa: string;
  /** Name in the QR, if any. */
  name: string;
  /** Fixed amount in the QR (dynamic QR at a till), if any. */
  amount?: number;
  note: string;
  /** Merchant category code. Present for registered shops. */
  mc?: string;
  /** Every field from the QR, passed back unchanged so signed merchant QRs still work. */
  params: Record<string, string>;
}

const VPA = /^[\w.\-]{2,256}@[a-z][a-z0-9.\-]{1,64}$/i;

export function isVpa(s: string): boolean {
  return VPA.test(s.trim());
}

/** Parses a UPI QR (upi://pay?pa=...). Returns null for anything else. */
export function parseUpiQr(text: string): UpiPayee | null {
  const raw = text.trim();
  if (!/^upi:\/\/pay\?/i.test(raw)) return null;
  const params: Record<string, string> = {};
  for (const part of raw.slice(raw.indexOf('?') + 1).split('&')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    const k = part.slice(0, i).toLowerCase();
    let v = part.slice(i + 1);
    try {
      v = decodeURIComponent(v.replace(/\+/g, ' '));
    } catch {}
    params[k] = v.trim();
  }
  const vpa = params.pa;
  if (!vpa || !isVpa(vpa)) return null;
  const am = params.am ? parseFloat(params.am) : NaN;
  return {
    vpa,
    name: params.pn ?? '',
    amount: isFinite(am) && am > 0 ? am : undefined,
    note: params.tn ?? '',
    mc: params.mc,
    params,
  };
}

/** A friendly name for who you're paying. */
export function payeeLabel(p: Pick<UpiPayee, 'name' | 'vpa'>): string {
  if (p.name) return p.name;
  const handle = p.vpa.split('@')[0].replace(/[._\-]+/g, ' ').replace(/\d{6,}/g, '').trim();
  return handle ? handle.replace(/\b\w/g, (c) => c.toUpperCase()) : p.vpa;
}

/** Builds the upi://pay link. Keeps every field from the QR and sets the amount, note and our reference. */
export function buildUpiUri(p: UpiPayee, amount: number, note: string, ref: string): string {
  const fields: Record<string, string> = { ...p.params, pa: p.vpa, am: amount.toFixed(2), cu: 'INR' };
  if (!fields.pn) fields.pn = payeeLabel(p);
  if (note) fields.tn = note.slice(0, 50);
  if (!fields.tr) fields.tr = ref;
  return 'upi://pay?' + Object.entries(fields).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
}

export type PayOutcome = 'success' | 'failed' | 'unknown';

/**
 * Reads what the UPI app reported. Apps differ: some send "Status=SUCCESS",
 * some "responseCode=00", some nothing at all, so "unknown" means ask the person.
 */
export function readUpiResponse(response: string, resultCode: number): { outcome: PayOutcome; txnId?: string } {
  const r = response || '';
  const map: Record<string, string> = {};
  for (const part of r.split('&')) {
    const i = part.indexOf('=');
    if (i > 0) map[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
  }
  const txnId = map.txnid || map.approvalrefno || map.txnref || undefined;
  const status = (map.status || '').toLowerCase();
  if (status === 'success' || map.responsecode === '00' || map.responsecode === '0') return { outcome: 'success', txnId };
  if (status === 'failure' || status === 'failed') return { outcome: 'failed', txnId };
  // Cancelled with nothing reported: the person backed out.
  if (resultCode === 0 && !r) return { outcome: 'failed' };
  return { outcome: 'unknown', txnId };
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/**
 * Text read from a payment app's screen. Only a success screen for a payment made
 * today counts: an old receipt opened from history must not be added as a new spend.
 */
export function parsePaymentScreen(text: string, now: Date = new Date()): Receipt | null {
  if (!/(payment|transaction|transfer)\s+(was\s+)?(successful|success|complete|completed)|paid\s+successfully|sent\s+successfully|money\s+sent|\bpaid\s+to\b|\bsent\s+to\b/i.test(text)) return null;
  const amounts = new Set((text.match(/(?:₹|\brs\.?|\binr)\s*[\d,]+(?:\.\d{1,2})?/gi) ?? []).map((a) => a.replace(/[^\d.]/g, '')));
  if (amounts.size === 0 || amounts.size > 2) return null;
  for (const m of text.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*,?\s*(\d{4})?|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})\b,?\s*(\d{4})?/gi)) {
    const day = Number(m[1] ?? m[5]);
    const mon = MONTHS.indexOf((m[2] ?? m[4]).toLowerCase());
    if (mon < 0 || !(day >= 1 && day <= 31)) continue;
    const year = m[3] ?? m[6];
    if (day !== now.getDate() || mon !== now.getMonth() || (year && Number(year) !== now.getFullYear())) return null;
  }
  return parseReceipt(text);
}

export interface Receipt {
  amount: number;
  merchant: string;
  /** Another reading of the amount, when a screenshot made it ambiguous (₹349 read as 7349). */
  alt?: number;
}

const RS = /(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i;

/**
 * Reads a payment receipt, shared as text or read from a screenshot.
 * Works for the success screens of Google Pay, PhonePe, Paytm and BHIM.
 * Returns null for anything that is not a completed payment you made.
 */
export function parseReceipt(text: string): Receipt | null {
  const lines = text
    .split(/\n+/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const all = lines.join(' \n ');
  if (!all) return null;
  if (/\b(failed|declined|pending|cancelled)\b/i.test(all)) return null;
  // Money coming in, unless the receipt also says you paid.
  if (/\b(received|credited|refund(ed)?|requested?|collect)\b/i.test(all) && !/\b(paid|sent|debited)\b/i.test(all)) return null;
  if (!/\b(paid|sent|successful|success|completed|debited|payment to)\b/i.test(all) && !RS.test(all)) return null;

  // Amount: a ₹ figure, preferring one near "paid"/"sent"; a big bare number on its own line otherwise.
  let amount = NaN;
  const near = all.match(/(?:paid|sent|debited|amount|payment of)[^₹\d]{0,20}(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i);
  const any = all.match(RS);
  for (const m of [near, any]) {
    if (m) {
      const v = parseFloat(m[1].replace(/,/g, ''));
      if (isFinite(v) && v > 0) {
        amount = v;
        break;
      }
    }
  }
  let alt: number | undefined;
  if (!isFinite(amount)) {
    // The big amount on its own line. Text readers often see the ₹ sign as a 7 (or z),
    // so "7349" with no ₹ anywhere is most likely ₹349; keep 7349 as the other reading.
    const bare = lines.map((l) => l.match(/^(₹|[7zZ])?\s*([\d,]+(?:\.\d{1,2})?)$/)).find(Boolean);
    if (bare) {
      const whole = parseFloat(`${/\d/.test(bare[1] ?? '') ? bare[1] : ''}${bare[2]}`.replace(/,/g, ''));
      const rest = parseFloat(bare[2].replace(/,/g, ''));
      if (bare[1] && bare[1] !== '₹' && bare[2].replace(/[,.]/g, '').length >= 1) {
        amount = rest;
        if (bare[1] === '7') alt = whole;
      } else {
        amount = whole;
      }
    }
  }
  if (!isFinite(amount) || amount <= 0) return null;

  // Who you paid: after "Paid to" / "To", on the same line or the next one.
  let merchant = '';
  for (let i = 0; i < lines.length && !merchant; i++) {
    const m = lines[i].match(/^(?:paid to|sent to|payment to|to)\b[:\s]*(.*)$/i) ?? lines[i].match(/\b(?:paid|sent) (?:(?:₹|rs\.?|inr)\s*[\d,.]+ )?to\s+(.+)$/i);
    if (m) {
      const rest = (m[1] || lines[i + 1] || '').replace(RS, '').trim();
      if (rest && !/^(?:your|a\/c|account|bank)\b/i.test(rest)) merchant = rest;
    }
  }
  // Stop at the end of the name: a full stop, comma, dash, or words like "UPI", "on", "using".
  merchant = merchant
    .replace(/[.,]\s.*$/, '')
    .replace(/\s+(?:upi|ref|on|via|using|from|txn|transaction)\b.*$/i, '')
    .replace(/\s*[-|·].*$/, '').replace(/[^\w &.'@]/g, '').trim().slice(0, 32);
  if (merchant.includes('@')) merchant = payeeLabel({ name: '', vpa: merchant });
  return alt ? { amount, merchant, alt } : { amount, merchant };
}

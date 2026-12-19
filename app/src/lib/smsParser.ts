import type { CategoryId, PayMethod } from './types.ts';
import { guessCategory } from './categories.ts';

export interface ParsedTxn {
  amount: number;
  merchant: string;
  method: PayMethod;
  spentAt: Date;
  account?: string;
  category: CategoryId;
  raw: string;
}

const DEBIT = /\b(debited|debit|spent|sent|paid|withdrawn|withdrawal|purchase|purchased|txn of|transaction of|payment of|dr\.?)\b/i;
const CREDIT_ONLY = /\b(credited|received|refund|refunded|cashback|deposited|reversed)\b/i;
const NOT_A_TXN = /\b(otp|one time password|verification code|will be debited|is due|due on|requested|request of|declined|failed|unsuccessful|pending|reminder|scheduled)\b/i;

/**
 * Debits that are not day-to-day spending, so they must not eat into the daily budget:
 * card bill payments (the card spends were already counted), wallet top-ups (the wallet
 * spends get counted), transfers to yourself, and EMI / SIP / autopay debits, which belong
 * in fixed monthly bills.
 */
const NOT_SPEND = /(credit card bill|card bill|bill payment.{0,30}card|payment.{0,20}towards.{0,20}card|card.{0,20}payment received|received.{0,20}payment.{0,30}card|added to (?:your )?(?:\w+ )?wallet|wallet (?:top ?up|load|recharge)|add(?:ed)? money|to self\b|own account|self transfer|\bemi\b|\bsip\b|mutual fund|\bnach\b|\becs\b|auto ?pay|autodebit|auto-debit|e-?mandate|\bmandate\b|standing instruction|\bsi\b.{0,10}(?:executed|debit))/i;

/** Marketing text that mentions money but is not a transaction. */
const PROMO = /(offer|cashback up to|get up to|win |pre-?approved|apply now|eligible for|loan of|limit of|upgrade|voucher|coupon|% off|t&c|tnc)/i;
/** Words that only appear when money really left your account. */
const STRONG_DEBIT = /\b(debited|spent|sent|paid|withdrawn|purchase made|txn of|transaction of)\b/i;

/** Balance and limit figures, removed before picking the amount so "Avl Bal Rs 45,000" is never taken as the spend. */
const BALANCE = /\b(?:avl\.?|avbl\.?|available|total|closing|current|a\/c|ac)?\s*(?:bal(?:ance)?\.?|lmt|limit|credit limit)\s*(?:is|:|-)?\s*(?:rs\.?|inr|₹)\s*[\d,]+(?:\.\d{1,2})?/gi;

const AMOUNT = /(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i;
const AMOUNT_FALLBACK = /(?:debited|spent|paid|sent)\s+(?:by|for|with|of)?\s*([\d,]+(?:\.\d{1,2})?)/i;

const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

function cleanMerchant(raw: string): string {
  let s = raw.trim();
  if (s.includes('@')) s = s.split('@')[0];
  s = s.replace(/[._\-*\/]+/g, ' ').replace(/\b\d{4,}\b/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/^(m s|ms|mr|mrs|vpa|upi|pos|merchant)\s+/i, '');
  if (!s || /^(your|a c|ac|account|card|bank|you)\b/i.test(s)) return '';
  if (s.length > 32) s = s.slice(0, 32).trim();
  return titleCase(s);
}

function findMerchant(t: string): string {
  const patterns: RegExp[] = [
    /\bVPA\s+([\w.\-]+@[\w]+)/i,
    /\btrf to\s+([A-Za-z0-9 &.'_\-]{2,40}?)(?=\s+ref|\s+on\b|\.|,|$)/i,
    /\bat\s+([A-Za-z0-9 &.'*_\-]{2,40}?)(?=\s+on\b|\s+via\b|\s+ref|\s+avl|\s+avbl|\s+upi|\s+txn|\.\s|\.$|,|$)/i,
    /\bto\s+([A-Za-z0-9 &.@'*_\-]{2,40}?)(?=\s+on\b|\s+ref|\s+via\b|\s+upi|\s+avl|\.\s|\.$|,|$)/i,
    /\binfo[:\s]+([A-Za-z0-9 *&.\/_\-]{2,40}?)(?=\s+avl|\s+avbl|\.\s|\.$|,|$)/i,
    /([\w.\-]+@[a-z]+)\b/i,
  ];
  for (const p of patterns) {
    const m = t.match(p);
    if (m) {
      const c = cleanMerchant(m[1]);
      if (c) return c;
    }
  }
  return '';
}

function findMethod(t: string): PayMethod {
  if (/\b(upi|vpa|gpay|phonepe|paytm upi|bhim)\b/i.test(t)) return 'UPI';
  if (/\b(atm|withdrawn|withdrawal|cash)\b/i.test(t)) return 'Cash';
  if (/\b(card|pos|visa|mastercard|rupay)\b/i.test(t)) return 'Card';
  if (/\b(neft|imps|rtgs|net ?banking|netbanking)\b/i.test(t)) return 'NetBanking';
  if (/\bwallet\b/i.test(t)) return 'Wallet';
  return 'UPI';
}

function findDate(t: string, now: Date): Date {
  let d: Date | null = null;
  const iso = t.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  const dmy = t.match(/\b(\d{1,2})[-\/ ]?([A-Za-z]{3}|\d{1,2})[-\/ ]?(\d{4}|\d{2})\b/);
  if (iso) d = new Date(+iso[1], +iso[2] - 1, +iso[3]);
  else if (dmy) {
    const day = +dmy[1];
    const mon = /\d/.test(dmy[2]) ? +dmy[2] - 1 : MONTHS[dmy[2].toLowerCase()];
    let yr = +dmy[3];
    if (yr < 100) yr += 2000;
    if (mon !== undefined && mon >= 0 && mon < 12 && day >= 1 && day <= 31) d = new Date(yr, mon, day);
  }
  if (!d || isNaN(d.getTime()) || d.getTime() > now.getTime() + 86400000 || now.getTime() - d.getTime() > 400 * 86400000) {
    return new Date(now);
  }
  const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  if (sameDay) return new Date(now);
  d.setHours(12, 0, 0, 0);
  return d;
}

/** Parse one bank / UPI / card debit SMS. Returns null for credits, OTPs and non-transactions. */
export function parseBankSms(text: string, now: Date = new Date()): ParsedTxn | null {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t || NOT_A_TXN.test(t)) return null;
  const isDebit = DEBIT.test(t);
  if (!isDebit) return null;
  if (CREDIT_ONLY.test(t) && !/\b(debited|spent|paid|sent|withdrawn)\b/i.test(t)) return null;
  if (NOT_SPEND.test(t)) return null;
  // Promos use words like "purchase" or "payment of" too; a real debit says money left.
  if (PROMO.test(t) && !STRONG_DEBIT.test(t)) return null;
  if (!STRONG_DEBIT.test(t) && !/(a\/c|acct|account|card|upi|ref|xx\d|\*\d)/i.test(t)) return null;

  const noBal = t.replace(BALANCE, ' ');
  const am = noBal.match(AMOUNT) ?? noBal.match(AMOUNT_FALLBACK);
  if (!am) return null;
  const amount = parseFloat(am[1].replace(/,/g, ''));
  if (!isFinite(amount) || amount <= 0) return null;

  const merchant = findMerchant(t);
  const acc = t.match(/(?:a\/c|acct|account|card)\s*(?:no\.?)?\s*(?:ending\s*)?[x*X.]*(\d{3,4})\b/i);
  return {
    amount,
    merchant,
    method: findMethod(t),
    spentAt: findDate(t, now),
    account: acc?.[1],
    category: guessCategory(merchant, t) ?? 'other',
    raw: t,
  };
}

/** Parse a paste that may hold several messages, one per paragraph or line. */
export function parseManySms(text: string, now: Date = new Date()): ParsedTxn[] {
  const byPara = text.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
  const chunks = byPara.length > 1 ? byPara : text.split(/\n/).map((s) => s.trim()).filter(Boolean);
  const out = chunks.map((c) => parseBankSms(c, now)).filter((x): x is ParsedTxn => !!x);
  if (out.length === 0) {
    const whole = parseBankSms(text, now);
    if (whole) out.push(whole);
  }
  return out;
}

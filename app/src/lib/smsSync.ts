import type { Expense } from './types.ts';
import { parseBankSms } from './smsParser.ts';
import { guessCategory } from './categories.ts';
import { parsePaymentScreen } from './upi.ts';

/** One message as read from the phone's SMS inbox. */
export interface RawSms {
  address: string;
  body: string;
  /** Milliseconds since epoch when the phone received it. */
  date: number;
  /**
   * 'app' = a payment app's notification, 'screen' = text read from a payment success screen.
   * For both, the address is the app's name.
   */
  kind?: 'sms' | 'app' | 'screen';
}

/** The same payment often arrives twice: a bank SMS and an app notification. Within this window, same amount = same payment. */
const CROSS_SOURCE_MS = 20 * 60_000;
/** Two different senders reporting the same amount this close together are one payment. */
const SAME_SOURCE_MS = 10 * 60_000;
/** A success screen can be read more than once as it redraws. */
const SCREEN_REPEAT_MS = 3 * 60_000;

/** "VM-HDFCBK" and "AD-HDFCBK" are the same sender; the 2-letter prefix is just the telecom route. */
function senderId(address: string): string {
  return address.trim().toUpperCase().replace(/^[A-Z]{2}-/, '');
}

export type NewSmsExpense = Omit<Expense, 'id' | 'createdAt'>;

/** A stable fingerprint for a message, the same whether it came from the inbox or the live listener. */
export function smsKey(m: Pick<RawSms, 'address' | 'body'>): string {
  const text = `${m.address.trim().toUpperCase()}|${m.body.replace(/\s+/g, ' ').trim()}`;
  let h1 = 5381;
  let h2 = 52711;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = (h1 * 33) ^ c;
    h2 = (h2 * 31) ^ c;
  }
  return `${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}${text.length.toString(36)}`;
}

/**
 * Banks send from short codes or sender IDs like "VM-HDFCBK". A plain 10-digit
 * mobile number is a person, so their messages are never treated as spends.
 */
export function isFromBankLikeSender(address: string): boolean {
  const a = address.replace(/[\s\-()]/g, '');
  if (!a) return false;
  return !/^\+?\d{10,}$/.test(a);
}

/**
 * Turns inbox messages into new expenses. Skips personal senders, credits,
 * OTPs and anything whose fingerprint is already in `seen`.
 * Each expense is timed by when the SMS arrived, which is more exact than the date in the text.
 */
export function smsToExpenses(
  messages: RawSms[],
  seen: Set<string>,
  existing: Pick<Expense, 'amount' | 'spentAt' | 'source'>[] = [],
): { added: NewSmsExpense[]; keys: string[] } {
  const added: NewSmsExpense[] = [];
  const pool: { amount: number; t: number; source: Expense['source']; from: string }[] = existing
    .filter((e) => e.source !== 'manual')
    .map((e) => ({ amount: e.amount, t: new Date(e.spentAt).getTime(), source: e.source, from: '' }));
  const keys: string[] = [];
  const sorted = [...messages].sort((a, b) => a.date - b.date);
  for (const m of sorted) {
    const key = smsKey(m);
    if (seen.has(key)) continue;
    seen.add(key);
    keys.push(key);
    const isScreen = m.kind === 'screen';
    const isApp = m.kind === 'app' || isScreen;
    if (!isApp && !isFromBankLikeSender(m.address)) continue;
    const at = new Date(m.date);
    const p = isScreen ? screenToTxn(m.body, at) : parseBankSms(m.body, at);
    if (!p) continue;
    // Prefer the arrival time, unless the text names a clearly earlier day (a delayed SMS).
    const spentAt = p.spentAt.getTime() < at.getTime() - 36 * 3600_000 ? p.spentAt : at;
    // Screen reads count as 'pay', so they pair up with the bank SMS and app notification for the same payment.
    const source: Expense['source'] = isScreen ? 'pay' : isApp ? 'app' : 'sms';
    const t = spentAt.getTime();
    // Already have this payment from the other source (bank SMS vs app notification)?
    const from = senderId(m.address);
    const twin = pool.some(
      (x) =>
        Math.abs(x.amount - p.amount) < 0.5 &&
        ((x.source !== source && Math.abs(x.t - t) <= CROSS_SOURCE_MS) ||
          // Same payment texted by two senders, e.g. your bank and the UPI app.
          (x.source === source && x.from !== '' && x.from !== from && Math.abs(x.t - t) <= SAME_SOURCE_MS) ||
          (isScreen && x.source === source && Math.abs(x.t - t) <= SCREEN_REPEAT_MS)),
    );
    if (twin) continue;
    pool.push({ amount: p.amount, t, source, from });
    added.push({
      amount: p.amount,
      category: p.category,
      merchant: p.merchant,
      note: isApp ? `via ${m.address}` : p.account ? `A/c ••${p.account}` : '',
      method: isApp && /wallet/i.test(m.body) ? 'Wallet' : p.method,
      spentAt: spentAt.toISOString(),
      source,
      smsKey: key,
    });
  }
  return { added, keys };
}

/** A payment success screen, shaped like a parsed SMS. */
function screenToTxn(text: string, at: Date) {
  const r = parsePaymentScreen(text, at);
  if (!r) return null;
  return {
    amount: r.amount,
    merchant: r.merchant,
    method: (/wallet/i.test(text) ? 'Wallet' : 'UPI') as Expense['method'],
    spentAt: at,
    account: undefined as string | undefined,
    category: guessCategory(r.merchant, text) ?? 'other',
  };
}

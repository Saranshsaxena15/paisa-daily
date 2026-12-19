import { PermissionsAndroid, Platform } from 'react-native';
import { requireOptionalNativeModule, type EventSubscription } from 'expo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Expense } from './types';
import { newId } from './storage';
import { smsToExpenses, type RawSms } from './smsSync';

interface BankSmsNative {
  hasPermission(): boolean;
  readInbox(sinceMs: number, limit: number): Promise<RawSms[]>;
  restartListener(): void;
  hasNotificationAccess(): boolean;
  openNotificationAccess(): void;
  readAppPayments(sinceMs: number): Promise<RawSms[]>;
  hasScreenAccess(): boolean;
  openScreenAccess(): void;
  payUpi(uri: string): Promise<{ resultCode: number; response: string }>;
  getSharedPayload(): SharedPayload | null;
  clearSharedPayload(): void;
  readImageText(uri: string): Promise<string>;
  addListener(event: 'onSms' | 'onPayment', listener: (m: RawSms) => void): EventSubscription;
  addListener(event: 'onShare', listener: (s: SharedPayload) => void): EventSubscription;
}

/** What another app shared with Paisa Daily. */
export interface SharedPayload {
  text: string;
  /** content:// address of a shared image, or "". */
  image: string;
  type: string;
}

/** Present only in the installed Android app, not in Expo Go, iOS or the browser. */
const Native = Platform.OS === 'android' ? requireOptionalNativeModule<BankSmsNative>('BankSms') : null;

export type BankSyncSupport = 'ok' | 'needs-app' | 'android-only';
export const bankSyncSupport: BankSyncSupport = Platform.OS !== 'android' ? 'android-only' : Native ? 'ok' : 'needs-app';

export interface SyncState {
  /** Arrival time of the newest SMS already looked at. */
  lastSmsAt: number;
  /** When the last sync finished. */
  lastRunAt: number;
  /** Spends added automatically, ever. */
  totalAdded: number;
  /** Fingerprints of messages already handled, newest last. */
  seen: string[];
}

const KEY = (phone: string) => `pd:sync:${phone}`;
const MAX_SEEN = 2000;
/** Read a little before the last message we saw, in case the phone stored one late. */
const OVERLAP_MS = 6 * 3600_000;

export async function getSyncState(phone: string): Promise<SyncState> {
  try {
    const raw = await AsyncStorage.getItem(KEY(phone));
    if (raw) return JSON.parse(raw) as SyncState;
  } catch {}
  return { lastSmsAt: 0, lastRunAt: 0, totalAdded: 0, seen: [] };
}

async function setSyncState(phone: string, s: SyncState) {
  await AsyncStorage.setItem(KEY(phone), JSON.stringify(s));
}

export async function clearSyncState(phone: string) {
  await AsyncStorage.removeItem(KEY(phone));
}

export function hasSmsPermission(): boolean {
  try {
    return !!Native?.hasPermission();
  } catch {
    return false;
  }
}

/** Shows Android's permission dialog. Returns 'granted', 'denied', or 'blocked' (must use phone settings). */
export async function requestSmsPermission(): Promise<'granted' | 'denied' | 'blocked'> {
  if (!Native) return 'denied';
  const P = PermissionsAndroid.PERMISSIONS;
  const res = await PermissionsAndroid.requestMultiple([P.READ_SMS, P.RECEIVE_SMS]);
  const read = res[P.READ_SMS];
  if (read === PermissionsAndroid.RESULTS.GRANTED) {
    try {
      Native.restartListener();
    } catch {}
    return 'granted';
  }
  return read === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ? 'blocked' : 'denied';
}

/** Whether payment-app notifications can be read (turned on in phone settings). */
export function hasAppAccess(): boolean {
  try {
    return !!Native?.hasNotificationAccess();
  } catch {
    return false;
  }
}

/** Whether payment success screens can be read (Accessibility setting). */
export function hasScreenAccess(): boolean {
  try {
    return !!Native?.hasScreenAccess();
  } catch {
    return false;
  }
}

/** Opens Android's Accessibility settings. */
export function openScreenAccessSettings() {
  try {
    Native?.openScreenAccess();
  } catch {}
}

/** Opens Android's "Notification read, reply & control" screen. */
export function openAppAccessSettings() {
  try {
    Native?.openNotificationAccess();
  } catch {}
}

/** True in the installed Android app, where Scan & Pay and sharing work. */
export const canPayHere = !!Native;

/** Opens the UPI app chooser to pay. Resolves when you come back. */
export async function payWithUpi(uri: string): Promise<{ resultCode: number; response: string }> {
  if (!Native) throw new Error('Scan & Pay needs the installed Android app');
  return Native.payUpi(uri);
}

/** A share that opened the app, if any. Clears it so it's handled once. */
export function takeSharedPayload(): SharedPayload | null {
  if (!Native) return null;
  try {
    const p = Native.getSharedPayload();
    if (p) Native.clearSharedPayload();
    return p;
  } catch {
    return null;
  }
}

export function listenForShares(cb: (s: SharedPayload) => void): () => void {
  if (!Native) return () => {};
  const sub = Native.addListener('onShare', (s) => {
    try {
      Native.clearSharedPayload();
    } catch {}
    cb(s);
  });
  return () => sub.remove();
}

/** Reads the text in an image on the phone (no internet needed). */
export async function readImageText(uri: string): Promise<string> {
  if (!Native) return '';
  return Native.readImageText(uri);
}

export function listenForSms(cb: (m: RawSms) => void): () => void {
  if (!Native) return () => {};
  const a = Native.addListener('onSms', cb);
  const b = Native.addListener('onPayment', (m) => cb({ ...m, kind: m.kind === 'screen' ? 'screen' : 'app' }));
  return () => {
    a.remove();
    b.remove();
  };
}

let lock: Promise<unknown> = Promise.resolve();

/**
 * Finds new bank debits and turns them into expenses. Pass `live` to handle
 * messages from the listener; otherwise the inbox is read since the last sync
 * (since the start of this month on the very first run).
 * Returns only the new expenses; the caller saves them.
 */
export function syncBankSms(phone: string, existing: Expense[], live?: RawSms[]): Promise<Expense[]> {
  const run = async (): Promise<Expense[]> => {
    const sms = hasSmsPermission();
    const apps = hasAppAccess();
    const screens = hasScreenAccess();
    if (!Native || (!sms && !apps && !screens)) return [];
    const state = await getSyncState(phone);
    let messages: RawSms[];
    if (live) messages = live;
    else {
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
      const since = state.lastSmsAt ? state.lastSmsAt - OVERLAP_MS : monthStart;
      const inbox = sms ? await Native.readInbox(since, 1000) : [];
      const fromApps =
        apps || screens
          ? (await Native.readAppPayments(since)).map((m) => ({ ...m, kind: m.kind === 'screen' ? ('screen' as const) : ('app' as const) }))
          : [];
      messages = [...inbox, ...fromApps];
    }

    const seen = new Set(state.seen);
    for (const e of existing) if (e.smsKey) seen.add(e.smsKey);
    const { added, keys } = smsToExpenses(messages, seen, existing);

    const stamp = new Date().toISOString();
    const full: Expense[] = added.map((e) => ({ ...e, id: newId(), createdAt: stamp }));
    const newest = messages.reduce((m, x) => Math.max(m, x.date), 0);
    await setSyncState(phone, {
      lastSmsAt: Math.max(state.lastSmsAt, live ? 0 : newest),
      lastRunAt: Date.now(),
      totalAdded: state.totalAdded + full.length,
      seen: [...state.seen, ...keys].slice(-MAX_SEEN),
    });
    return full;
  };
  const next = lock.then(run, run);
  lock = next.catch(() => {});
  return next;
}

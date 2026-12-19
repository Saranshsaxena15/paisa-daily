import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { toast } from '../components/ui';
import type { BalanceChoice, Expense, Profile } from './types';
import { newId, storage } from './storage';
import { rescheduleDaily, sendTracked } from './notify';
import { dayKey } from './dates';
import { money } from './format';
import { bankSyncSupport, clearSyncState, getSyncState, hasAppAccess, hasScreenAccess, hasSmsPermission, listenForSms, requestSmsPermission, syncBankSms } from './bankSync';
import { setBackgroundSync } from './backgroundSync';

export interface BankStatus {
  /** 'ok' in the installed Android app; otherwise why it can't work here. */
  support: typeof bankSyncSupport;
  on: boolean;
  permission: boolean;
  running: boolean;
  lastRunAt: number;
  totalAdded: number;
  /** Payment-app notifications can be read. */
  appAccess: boolean;
  /** Payment success screens can be read. */
  screenAccess: boolean;
}

export type ConnectResult = 'connected' | 'denied' | 'blocked' | 'unsupported';

export type NewExpense = Omit<Expense, 'id' | 'createdAt'>;

interface StoreValue {
  ready: boolean;
  phone: string | null;
  profile: Profile | null;
  expenses: Expense[];
  /** Changes when the calendar day changes or the app comes back to the front. */
  now: Date;
  signIn: (phone: string) => Promise<{ returning: boolean }>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  saveProfile: (p: Profile) => Promise<void>;
  addExpense: (e: NewExpense) => Promise<Expense>;
  addExpenses: (list: NewExpense[]) => Promise<number>;
  updateExpense: (e: Expense) => Promise<void>;
  removeExpense: (id: string) => Promise<Expense | undefined>;
  restoreExpense: (e: Expense) => Promise<void>;
  bank: BankStatus;
  /** Asks for SMS permission, turns on bank sync and pulls this month's bank debits. */
  connectBank: () => Promise<ConnectResult>;
  disconnectBank: () => Promise<void>;
  /** Removes every auto-added spend and reads this month's bank SMS and app payments again. */
  rescanBank: () => Promise<number>;
  /** Reads new bank SMS now. Returns how many spends were added. */
  syncNow: () => Promise<number>;
  /** Your choice for a day after an overspend: take it off that day's budget, or keep the full budget. */
  setBalance: (day: string, choice: BalanceChoice | null) => Promise<void>;
}

const Ctx = createContext<StoreValue | null>(null);

const sortDesc = (list: Expense[]) => [...list].sort((a, b) => b.spentAt.localeCompare(a.spentAt));

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [phone, setPhone] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [now, setNow] = useState(() => new Date());
  const expensesRef = useRef(expenses);
  expensesRef.current = expenses;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const [bank, setBank] = useState<BankStatus>({
    support: bankSyncSupport,
    on: false,
    permission: false,
    running: false,
    lastRunAt: 0,
    totalAdded: 0,
    appAccess: false,
    screenAccess: false,
  });

  const refreshBank = useCallback(async (p: Profile | null) => {
    const st = p ? await getSyncState(p.phone) : null;
    setBank((b) => ({
      ...b,
      on: !!p?.bankSyncOn,
      permission: hasSmsPermission(),
      appAccess: hasAppAccess(),
      screenAccess: hasScreenAccess(),
      lastRunAt: st?.lastRunAt ?? 0,
      totalAdded: st?.totalAdded ?? 0,
    }));
  }, []);

  useEffect(() => {
    (async () => {
      const p = await storage.getSession();
      if (p) {
        setPhone(p);
        const [prof, list] = await Promise.all([storage.getProfile(p), storage.getExpenses(p)]);
        setProfile(prof);
        setExpenses(sortDesc(list));
        if (prof) rescheduleDaily(prof, list);
      }
      setReady(true);
    })();
  }, []);

  // Keep "today" fresh: check every minute and whenever the app returns.
  useEffect(() => {
    const tick = () =>
      setNow((prev) => {
        const n = new Date();
        return dayKey(n) !== dayKey(prev) || n.getTime() - prev.getTime() > 5 * 60_000 ? n : prev;
      });
    const id = setInterval(tick, 60_000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        tick();
        if (profileRef.current) rescheduleDaily(profileRef.current, expensesRef.current);
      }
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, []);

  const commitExpenses = useCallback(async (next: Expense[]) => {
    const sorted = sortDesc(next);
    setExpenses(sorted);
    const ph = profileRef.current?.phone;
    if (ph) {
      await storage.setExpenses(ph, sorted);
      rescheduleDaily(profileRef.current!, sorted);
    }
  }, []);

  /** Adds new bank spends. Tells you with a toast when the app is open, or a notification when it isn't. */
  const ingest = useCallback(
    async (added: Expense[]) => {
      if (!added.length) return 0;
      const next = [...added, ...expensesRef.current];
      await commitExpenses(next);
      const total = added.reduce((t, e) => t + e.amount, 0);
      if (AppState.currentState === 'active') {
        toast(
          added.length === 1
            ? `${money(total, { decimals: true })}${added[0].merchant ? ` at ${added[0].merchant}` : ''} added from your bank`
            : `${added.length} bank spends added · ${money(total)}`,
        );
      } else if (profileRef.current) {
        await sendTracked(profileRef.current, sortDesc(next), added);
      }
      return added.length;
    },
    [commitExpenses],
  );

  const syncNow = useCallback(async () => {
    const p = profileRef.current;
    if (!p?.bankSyncOn || bankSyncSupport !== 'ok') return 0;
    setBank((b) => ({ ...b, running: true }));
    try {
      const added = await syncBankSms(p.phone, expensesRef.current);
      return await ingest(added);
    } catch (e) {
      console.warn('Bank sync failed', e);
      return 0;
    } finally {
      setBank((b) => ({ ...b, running: false }));
      await refreshBank(profileRef.current);
    }
  }, [ingest, refreshBank]);

  // First sync once data is loaded, and whenever bank sync is switched on.
  const bankOn = !!profile?.bankSyncOn;
  useEffect(() => {
    refreshBank(profileRef.current);
    if (!ready || !bankOn) return;
    syncNow();
    // New SMS while the app is running are added within a moment.
    const stop = listenForSms((m) => {
      const p = profileRef.current;
      if (!p?.bankSyncOn) return;
      syncBankSms(p.phone, expensesRef.current, [m])
        .then((added) => ingest(added))
        .then(() => refreshBank(profileRef.current))
        .catch((e) => console.warn('Live SMS failed', e));
    });
    return stop;
  }, [ready, bankOn, phone, syncNow, ingest, refreshBank]);

  // Coming back to the app: pick up anything the background task saved, then sync.
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (st) => {
      if (st !== 'active') return;
      const p = profileRef.current;
      if (!p) return;
      const saved = await storage.getExpenses(p.phone);
      if (saved.length !== expensesRef.current.length) {
        expensesRef.current = sortDesc(saved);
        setExpenses(expensesRef.current);
      }
      if (p.bankSyncOn) syncNow();
      else refreshBank(p);
    });
    return () => sub.remove();
  }, [syncNow, refreshBank]);

  const saveProfileInner = useCallback(async (p: Profile) => {
    setProfile(p);
    profileRef.current = p;
    await storage.setProfile(p);
    rescheduleDaily(p, expensesRef.current);
  }, []);

  const value = useMemo<StoreValue>(
    () => ({
      ready,
      phone,
      profile,
      expenses,
      now,
      async signIn(ph) {
        await storage.setSession(ph);
        const [prof, list] = await Promise.all([storage.getProfile(ph), storage.getExpenses(ph)]);
        setPhone(ph);
        setProfile(prof);
        setExpenses(sortDesc(list));
        if (prof) rescheduleDaily(prof, list);
        if (prof?.bankSyncOn) setBackgroundSync(true);
        return { returning: !!prof };
      },
      async signOut() {
        await setBackgroundSync(false);
        await storage.clearSession();
        setPhone(null);
        setProfile(null);
        setExpenses([]);
      },
      async deleteAccount() {
        await setBackgroundSync(false);
        if (phone) {
          await storage.wipeAccount(phone);
          await clearSyncState(phone);
        }
        if (profileRef.current) await rescheduleDaily({ ...profileRef.current, notificationsOn: false }, []);
        setPhone(null);
        setProfile(null);
        setExpenses([]);
      },
      saveProfile: saveProfileInner,
      async addExpense(e) {
        const full: Expense = { ...e, id: newId(), createdAt: new Date().toISOString() };
        await commitExpenses([full, ...expensesRef.current]);
        return full;
      },
      async addExpenses(list) {
        const stamp = new Date().toISOString();
        const full = list.map((e) => ({ ...e, id: newId(), createdAt: stamp }));
        await commitExpenses([...full, ...expensesRef.current]);
        return full.length;
      },
      async updateExpense(e) {
        await commitExpenses(expensesRef.current.map((x) => (x.id === e.id ? e : x)));
      },
      async removeExpense(id) {
        const gone = expensesRef.current.find((x) => x.id === id);
        await commitExpenses(expensesRef.current.filter((x) => x.id !== id));
        return gone;
      },
      async restoreExpense(e) {
        await commitExpenses([e, ...expensesRef.current.filter((x) => x.id !== e.id)]);
      },
      bank,
      async connectBank() {
        const p = profileRef.current;
        if (bankSyncSupport !== 'ok' || !p) return 'unsupported';
        const res = await requestSmsPermission();
        if (res !== 'granted') {
          await refreshBank(p);
          return res;
        }
        await saveProfileInner({ ...p, bankSyncOn: true });
        await setBackgroundSync(true);
        // The effect above runs the first sync once bankSyncOn is saved.
        return 'connected';
      },
      async disconnectBank() {
        const p = profileRef.current;
        if (!p) return;
        await saveProfileInner({ ...p, bankSyncOn: false });
        await setBackgroundSync(false);
        await refreshBank({ ...p, bankSyncOn: false });
      },
      syncNow,
      async rescanBank() {
        const p = profileRef.current;
        if (!p?.bankSyncOn) return 0;
        await clearSyncState(p.phone);
        const kept = expensesRef.current.filter((e) => e.source === 'manual');
        expensesRef.current = sortDesc(kept);
        await commitExpenses(kept);
        return syncNow();
      },
      async setBalance(day, choice) {
        const p = profileRef.current;
        if (!p) return;
        const balance = { ...(p.balance ?? {}) };
        if (choice) balance[day] = choice;
        else delete balance[day];
        await saveProfileInner({ ...p, balance });
      },
    }),
    [ready, phone, profile, expenses, now, commitExpenses, bank, refreshBank, saveProfileInner, syncNow],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): StoreValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be used inside StoreProvider');
  return v;
}

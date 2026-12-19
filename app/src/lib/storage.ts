import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Expense, Profile } from './types';

/**
 * Everything is stored on the phone, keyed by the verified mobile number.
 * Signing out keeps the data, so signing back in with the same number reconnects it.
 */
const K = {
  session: 'pd:session',
  profile: (phone: string) => `pd:profile:${phone}`,
  expenses: (phone: string) => `pd:expenses:${phone}`,
};

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const storage = {
  getSession: () => AsyncStorage.getItem(K.session),
  setSession: (phone: string) => AsyncStorage.setItem(K.session, phone),
  clearSession: () => AsyncStorage.removeItem(K.session),

  getProfile: (phone: string) => readJson<Profile | null>(K.profile(phone), null),
  setProfile: (p: Profile) => AsyncStorage.setItem(K.profile(p.phone), JSON.stringify(p)),

  getExpenses: (phone: string) => readJson<Expense[]>(K.expenses(phone), []),
  setExpenses: (phone: string, list: Expense[]) => AsyncStorage.setItem(K.expenses(phone), JSON.stringify(list)),

  async wipeAccount(phone: string) {
    await AsyncStorage.multiRemove([K.profile(phone), K.expenses(phone), K.session]);
  },
};

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

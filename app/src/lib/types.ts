export type CategoryId =
  | 'food'
  | 'groceries'
  | 'coffee'
  | 'transport'
  | 'shopping'
  | 'bills'
  | 'rent'
  | 'entertainment'
  | 'health'
  | 'education'
  | 'travel'
  | 'gifts'
  | 'personal'
  | 'other';

export type PayMethod = 'UPI' | 'Card' | 'Cash' | 'NetBanking' | 'Wallet';

export interface Place {
  label: string;
  latitude?: number;
  longitude?: number;
}

export interface Expense {
  id: string;
  amount: number;
  category: CategoryId;
  note: string;
  /** Who you paid: shop, app, person. */
  merchant: string;
  /** Where you were when you spent it. */
  place?: Place;
  method: PayMethod;
  /** ISO timestamp of when the money was spent. */
  spentAt: string;
  /**
   * 'sms' = bank SMS, 'app' = notification from a payment or bank app,
   * 'pay' = paid through Scan & Pay, or a receipt shared from a UPI app.
   */
  source: 'manual' | 'sms' | 'app' | 'pay';
  /** Fingerprint of the bank SMS this came from, so the same message is never added twice. */
  smsKey?: string;
  createdAt: string;
}

export interface FixedCost {
  id: string;
  label: string;
  amount: number;
}

export interface TimeOfDay {
  hour: number;
  minute: number;
}

export interface Profile {
  phone: string;
  name: string;
  monthlyIncome: number;
  fixedCosts: FixedCost[];
  /** Percent of income to put away each month, 0 to 90. */
  savingsPct: number;
  morning: TimeOfDay;
  night: TimeOfDay;
  notificationsOn: boolean;
  createdAt: string;
  /** Read bank debit SMS automatically (Android app build only). */
  bankSyncOn?: boolean;
  /** Always take yesterday's overspend off today's budget, without asking. */
  autoBalance?: boolean;
  /**
   * What you chose for a day that followed an overspend, keyed by that day.
   * 'cut' takes yesterday's overspend off the day's budget, 'skip' keeps the full budget.
   */
  balance?: Record<string, BalanceChoice>;
}

export type BalanceChoice = 'cut' | 'skip';

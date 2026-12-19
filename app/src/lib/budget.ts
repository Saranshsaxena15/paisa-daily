import type { CategoryId, Expense, Profile } from './types.ts';
import { addDays, dayKey, daysInMonth, monthKey } from './dates.ts';

export interface BudgetPlan {
  income: number;
  fixedTotal: number;
  savingsTarget: number;
  /** What is left for day-to-day spending each month. */
  spendable: number;
}

export function makePlan(p: Pick<Profile, 'monthlyIncome' | 'fixedCosts' | 'savingsPct'>): BudgetPlan {
  const income = Math.max(0, p.monthlyIncome || 0);
  const fixedTotal = p.fixedCosts.reduce((s, f) => s + Math.max(0, f.amount || 0), 0);
  const savingsTarget = Math.round((income * Math.min(90, Math.max(0, p.savingsPct || 0))) / 100);
  const spendable = Math.max(0, income - fixedTotal - savingsTarget);
  return { income, fixedTotal, savingsTarget, spendable };
}

export type DayStatus = 'saved' | 'over' | 'even' | 'today' | 'future' | 'before';

export interface DayStat {
  key: string;
  date: Date;
  /** The day's allowance: the fixed daily budget, minus any cut you chose to balance the day before. */
  budget: number;
  /** Amount taken off this day's budget to balance the previous day's overspend. */
  cut: number;
  /** The previous day's overspend that could be taken off this day (0 when it stayed in budget). */
  offer: number;
  spent: number;
  /** budget - spent. Positive means you saved. */
  diff: number;
  status: DayStatus;
  count: number;
}

export interface Breakdown<K extends string = string> {
  key: K;
  amount: number;
  count: number;
}

export interface MonthSummary {
  plan: BudgetPlan;
  monthKey: string;
  daysInMonth: number;
  /** Day of month that budgeting starts (later than 1 in the month you joined). */
  startDay: number;
  /** Spendable for this month, prorated in the month you joined. */
  monthSpendable: number;
  isCurrentMonth: boolean;
  todayIndex: number;
  daysLeft: number;
  /** The fixed daily budget. It never grows when you save. */
  baseDaily: number;
  /** Yesterday's overspend that can be balanced from today's budget (0 if none). */
  todayOffer: number;
  /** What was actually taken off today's budget. */
  todayCut: number;
  /** Whether a choice is still open for today: an overspend yesterday, no decision yet, auto-balance off. */
  needsBalanceChoice: boolean;
  spentMonth: number;
  spentToday: number;
  todayBudget: number;
  todayLeft: number;
  remainingMonth: number;
  avgDaily: number;
  projectedMonth: number;
  /** Even-split plan for finished days minus what was spent on them. Positive means ahead of plan. */
  savedSoFar: number;
  days: DayStat[];
  byCategory: Breakdown<CategoryId>[];
  byMerchant: Breakdown[];
  byPlace: Breakdown[];
  byMethod: Breakdown[];
  biggest?: Expense;
}

function groupBy<K extends string>(list: Expense[], keyOf: (e: Expense) => K | '' | undefined): Breakdown<K>[] {
  const map = new Map<K, Breakdown<K>>();
  for (const e of list) {
    const k = keyOf(e);
    if (!k) continue;
    const cur = map.get(k) ?? { key: k, amount: 0, count: 0 };
    cur.amount += e.amount;
    cur.count += 1;
    map.set(k, cur);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ');

/**
 * Summarise one calendar month. `month` is any date inside it; `now` decides
 * which days are past, today, or still to come.
 */
export function summarizeMonth(
  profile: Profile,
  expenses: Expense[],
  month: Date,
  now: Date = new Date(),
  depth = 1,
): MonthSummary {
  const plan = makePlan(profile);
  const mk = monthKey(month);
  const dim = daysInMonth(month);
  const y = month.getFullYear();
  const m = month.getMonth();

  const joined = new Date(profile.createdAt);
  const joinedMk = monthKey(joined);
  // Months before you joined have no budget; the month you joined starts on that day.
  const startDay = mk < joinedMk ? dim + 1 : mk === joinedMk ? joined.getDate() : 1;
  const activeDays = Math.max(0, dim - startDay + 1);
  const monthSpendable = Math.round((plan.spendable * activeDays) / dim);

  const inMonth = expenses.filter((e) => monthKey(new Date(e.spentAt)) === mk);
  const perDay = new Map<string, { spent: number; count: number }>();
  for (const e of inMonth) {
    const k = dayKey(new Date(e.spentAt));
    const cur = perDay.get(k) ?? { spent: 0, count: 0 };
    cur.spent += e.amount;
    cur.count += 1;
    perDay.set(k, cur);
  }

  const todayKey = dayKey(now);
  const isCurrentMonth = monthKey(now) === mk;
  const isPastMonth = mk < monthKey(now);

  const baseDaily = activeDays > 0 ? monthSpendable / activeDays : 0;
  const choices = profile.balance ?? {};
  const cutFor = (key: string, prevOver: number) => {
    const offer = Math.min(Math.max(0, prevOver), baseDaily);
    if (offer < 1) return { offer: 0, cut: 0 };
    const choice = choices[key];
    const take = choice === 'cut' || (choice === undefined && !!profile.autoBalance);
    return { offer, cut: take ? offer : 0 };
  };

  // Overspend on the last day of last month can be balanced on the 1st.
  let prevOver = 0;
  if (startDay === 1 && mk > joinedMk && depth > 0) {
    const prev = summarizeMonth(profile, expenses, new Date(y, m - 1, 1), now, depth - 1);
    const last = prev.days[prev.days.length - 1];
    if (last && last.status !== 'before') prevOver = last.spent - last.budget;
  }

  const days: DayStat[] = [];
  let savedSoFar = 0;
  let todayBudget = 0;
  let spentToday = 0;
  let todayOffer = 0;
  let todayCut = 0;
  for (let d = 1; d <= dim; d++) {
    const date = new Date(y, m, d);
    const key = dayKey(date);
    const rec = perDay.get(key) ?? { spent: 0, count: 0 };
    if (d < startDay) {
      days.push({ key, date, budget: 0, cut: 0, offer: 0, spent: rec.spent, diff: 0, status: 'before', count: rec.count });
      continue;
    }
    const { offer, cut } = cutFor(key, prevOver);
    const budget = baseDaily - cut;
    let status: DayStatus;
    if (key === todayKey) status = 'today';
    else if (isPastMonth || (isCurrentMonth && key < todayKey)) {
      const diff = budget - rec.spent;
      status = Math.abs(diff) < 1 ? 'even' : diff > 0 ? 'saved' : 'over';
      savedSoFar += baseDaily - rec.spent;
    } else status = 'future';
    if (key === todayKey) {
      todayBudget = budget;
      spentToday = rec.spent;
      todayOffer = offer;
      todayCut = cut;
    }
    days.push({ key, date, budget, cut, offer, spent: rec.spent, diff: budget - rec.spent, status, count: rec.count });
    prevOver = rec.spent - budget;
  }

  const spentMonth = inMonth.reduce((s, e) => s + e.amount, 0);
  const todayIndex = isCurrentMonth ? now.getDate() : isPastMonth ? dim : 0;
  const elapsed = Math.max(1, todayIndex - startDay + 1);
  const avgDaily = todayIndex >= startDay ? spentMonth / elapsed : 0;
  const daysLeft = isCurrentMonth ? dim - now.getDate() + 1 : isPastMonth ? 0 : activeDays;

  let biggest: Expense | undefined;
  for (const e of inMonth) if (!biggest || e.amount > biggest.amount) biggest = e;

  return {
    plan,
    monthKey: mk,
    daysInMonth: dim,
    startDay,
    monthSpendable,
    isCurrentMonth,
    todayIndex,
    daysLeft,
    baseDaily,
    todayOffer,
    todayCut,
    needsBalanceChoice: todayOffer > 0 && !profile.autoBalance && (profile.balance ?? {})[dayKey(now)] === undefined,
    spentMonth,
    spentToday,
    todayBudget,
    todayLeft: todayBudget - spentToday,
    remainingMonth: monthSpendable - spentMonth,
    avgDaily,
    projectedMonth: isPastMonth ? spentMonth : avgDaily * activeDays,
    savedSoFar,
    days,
    byCategory: groupBy(inMonth, (e) => e.category),
    byMerchant: groupBy(inMonth, (e) => norm(e.merchant)),
    byPlace: groupBy(inMonth, (e) => (e.place?.label ? norm(e.place.label) : '')),
    byMethod: groupBy(inMonth, (e) => e.method),
    biggest,
  };
}

export interface Tomorrow {
  /** Tomorrow's budget as things stand: the fixed daily budget, minus a cut only if auto-balance is on. */
  budget: number;
  /** The fixed daily budget for tomorrow's month. */
  base: number;
  /** Today's overspend (capped at one day's budget) that tomorrow could absorb. */
  offer: number;
  /** Amount already coming off tomorrow because auto-balance is on. */
  cut: number;
}

/** What tomorrow looks like, given everything spent so far. */
export function tomorrowInfo(profile: Profile, expenses: Expense[], now: Date = new Date()): Tomorrow {
  const tomorrow = addDays(now, 1);
  const s = summarizeMonth(profile, expenses, tomorrow, tomorrow);
  return { budget: s.todayBudget, base: s.baseDaily, offer: s.todayOffer, cut: s.todayCut };
}

/** Budget you will wake up to tomorrow. */
export function tomorrowBudget(profile: Profile, expenses: Expense[], now: Date = new Date()): number {
  return tomorrowInfo(profile, expenses, now).budget;
}

/** Consecutive finished days (before today) that stayed within budget. */
export function underBudgetStreak(profile: Profile, expenses: Expense[], now: Date = new Date()): number {
  let streak = 0;
  let cursor = new Date(now.getFullYear(), now.getMonth(), 1);
  for (let guard = 0; guard < 6; guard++) {
    const s = summarizeMonth(profile, expenses, cursor, now);
    const past = s.days.filter((d) => d.status === 'saved' || d.status === 'even' || d.status === 'over').reverse();
    for (const d of past) {
      if (d.status === 'over') return streak;
      streak++;
    }
    if (s.startDay > 1) return streak;
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1);
  }
  return streak;
}

/** The last `n` days up to and including today, crossing into last month when needed. */
export function recentDays(profile: Profile, expenses: Expense[], now: Date, n: number): DayStat[] {
  const today = dayKey(now);
  const out: DayStat[] = [];
  let cursor = new Date(now.getFullYear(), now.getMonth(), 1);
  for (let guard = 0; guard < 3 && out.length < n; guard++) {
    const days = summarizeMonth(profile, expenses, cursor, now).days.filter((d) => d.key <= today);
    out.unshift(...days);
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1);
  }
  return out.slice(-n);
}

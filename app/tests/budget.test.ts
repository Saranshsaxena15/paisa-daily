import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePlan, summarizeMonth, tomorrowBudget, tomorrowInfo, underBudgetStreak } from '../src/lib/budget.ts';
import { morningMessage, nightMessage } from '../src/lib/messages.ts';
import type { Expense, Profile } from '../src/lib/types.ts';

const profile: Profile = {
  phone: '9876543210',
  name: 'Saransh Saxena',
  monthlyIncome: 50000,
  fixedCosts: [{ id: 'r', label: 'Rent', amount: 15000 }],
  savingsPct: 20,
  morning: { hour: 8, minute: 0 },
  night: { hour: 21, minute: 30 },
  notificationsOn: true,
  createdAt: new Date(2026, 8, 15).toISOString(), // joined 15 Sep 2026
};

let n = 0;
const exp = (day: Date, amount: number, category: Expense['category'] = 'food'): Expense => ({
  id: String(n++),
  amount,
  category,
  note: '',
  merchant: 'Shop',
  method: 'UPI',
  spentAt: day.toISOString(),
  source: 'manual',
  createdAt: day.toISOString(),
});

test('plan subtracts fixed costs and savings', () => {
  const p = makePlan(profile);
  assert.equal(p.fixedTotal, 15000);
  assert.equal(p.savingsTarget, 10000);
  assert.equal(p.spendable, 25000);
});

test('plan never goes negative', () => {
  const p = makePlan({ monthlyIncome: 1000, fixedCosts: [{ id: 'a', label: 'x', amount: 5000 }], savingsPct: 10 });
  assert.equal(p.spendable, 0);
});

test('first day of a fresh month gets an even split', () => {
  const now = new Date(2026, 9, 1, 9); // 1 Oct, 31 days
  const s = summarizeMonth(profile, [], now, now);
  assert.equal(s.daysInMonth, 31);
  assert.ok(Math.abs(s.todayBudget - 25000 / 31) < 0.01);
  assert.equal(s.todayLeft, s.todayBudget);
});

test('the daily budget stays fixed whether you save or overspend', () => {
  const day1 = new Date(2026, 9, 1, 13);
  const now = new Date(2026, 9, 2, 9);
  const base = 25000 / 31;
  const over = summarizeMonth(profile, [exp(day1, 3000)], now, now);
  const under = summarizeMonth(profile, [exp(day1, 100)], now, now);
  assert.ok(Math.abs(over.todayBudget - base) < 0.01);
  assert.ok(Math.abs(under.todayBudget - base) < 0.01);
  assert.equal(over.days[0].status, 'over');
  assert.equal(under.days[0].status, 'saved');
  assert.equal(over.days[1].status, 'today');
  assert.equal(over.needsBalanceChoice, true);
  assert.equal(under.needsBalanceChoice, false);
});

test('choosing to balance takes the overspend off today only', () => {
  const day1 = new Date(2026, 9, 1, 13);
  const now = new Date(2026, 9, 2, 9);
  const base = 25000 / 31;
  const p = { ...profile, balance: { '2026-10-02': 'cut' as const } };
  const s = summarizeMonth(p, [exp(day1, base + 200)], now, now);
  assert.ok(Math.abs(s.todayCut - 200) < 0.01, `cut ${s.todayCut}`);
  assert.ok(Math.abs(s.todayBudget - (base - 200)) < 0.01);
  assert.equal(s.needsBalanceChoice, false);
  assert.ok(Math.abs(s.days[2].budget - base) < 0.01); // 3 Oct is back to normal
  const skipped = summarizeMonth({ ...profile, balance: { '2026-10-02': 'skip' } }, [exp(day1, base + 200)], now, now);
  assert.ok(Math.abs(skipped.todayBudget - base) < 0.01);
  assert.equal(skipped.needsBalanceChoice, false);
});

test('a cut never takes more than one full day', () => {
  const now = new Date(2026, 9, 2, 9);
  const s = summarizeMonth({ ...profile, autoBalance: true }, [exp(new Date(2026, 9, 1, 13), 9000)], now, now);
  assert.equal(s.todayBudget, 0);
  assert.ok(Math.abs(s.todayCut - 25000 / 31) < 0.01);
});

test('auto-balance applies without asking, and tomorrow shows it', () => {
  const now = new Date(2026, 9, 10, 21);
  const base = 25000 / 31;
  const list = [exp(now, base + 300)];
  const auto = tomorrowInfo({ ...profile, autoBalance: true }, list, now);
  assert.ok(Math.abs(auto.cut - 300) < 0.01);
  assert.ok(Math.abs(auto.budget - (base - 300)) < 0.01);
  const manual = tomorrowInfo(profile, list, now);
  assert.equal(manual.cut, 0);
  assert.ok(Math.abs(manual.offer - 300) < 0.01);
  assert.ok(Math.abs(manual.budget - base) < 0.01);
});

test('overspend on the last day of a month can be balanced on the 1st', () => {
  const now = new Date(2026, 10, 1, 9); // 1 Nov
  const lastOct = new Date(2026, 9, 31, 20);
  const s = summarizeMonth({ ...profile, autoBalance: true }, [exp(lastOct, 25000 / 31 + 150)], now, now);
  assert.ok(Math.abs(s.todayCut - 150) < 0.01, `cut ${s.todayCut}`);
});

test('joining mid-month prorates the month', () => {
  const now = new Date(2026, 8, 15, 10); // 15 Sep, 30 days, 16 active
  const s = summarizeMonth(profile, [], now, now);
  assert.equal(s.startDay, 15);
  assert.equal(s.monthSpendable, Math.round((25000 * 16) / 30));
  assert.ok(Math.abs(s.todayBudget - s.monthSpendable / 16) < 0.01);
  assert.equal(s.days[0].status, 'before');
});

test('tomorrow budget rolls over the month end', () => {
  const now = new Date(2026, 9, 31, 21);
  const t = tomorrowBudget(profile, [exp(now, 500)], now);
  assert.ok(Math.abs(t - 25000 / 30) < 0.01, `got ${t}`);
});

test('saving today does not raise tomorrow', () => {
  const now = new Date(2026, 9, 10, 21);
  const t = tomorrowBudget(profile, [exp(now, 10)], now);
  assert.ok(Math.abs(t - 25000 / 31) < 0.01, `got ${t}`);
});

test('streak counts finished days within budget', () => {
  const now = new Date(2026, 9, 5, 10);
  const list = [exp(new Date(2026, 9, 1, 12), 100), exp(new Date(2026, 9, 2, 12), 5000), exp(new Date(2026, 9, 3, 12), 10)];
  assert.equal(underBudgetStreak(profile, list, now), 2); // 3 and 4 Oct
});

test('messages read naturally', () => {
  const now = new Date(2026, 9, 10, 21, 30);
  const night = nightMessage(profile, [exp(new Date(2026, 9, 10, 13), 200, 'coffee')], now);
  assert.match(night.title, /saved/);
  assert.match(night.body, /Coffee/);
  const overNight = nightMessage(profile, [exp(new Date(2026, 9, 10, 13), 5000, 'shopping')], now);
  assert.match(overNight.title, /over budget/);
  const morning = morningMessage(profile, [exp(new Date(2026, 9, 9, 13), 50)], new Date(2026, 9, 10, 8));
  assert.match(morning.title, /Saransh/);
  assert.match(morning.body, /saved/);
  assert.match(overNight.body, /stays/);
  const askMorning = morningMessage(profile, [exp(new Date(2026, 9, 9, 13), 5000)], new Date(2026, 9, 10, 8));
  assert.match(askMorning.body, /balance/);
});

test('a quiet month leaves the last day at the normal budget', () => {
  const now = new Date(2026, 9, 31, 9);
  const s = summarizeMonth(profile, [exp(new Date(2026, 9, 2, 12), 100)], now, now);
  assert.ok(Math.abs(s.todayBudget - 25000 / 31) < 0.01, `got ${s.todayBudget}`);
  assert.ok(s.remainingMonth > s.todayBudget); // the rest stays as savings
});

test('saved so far compares finished days to the even plan', () => {
  const now = new Date(2026, 9, 4, 9); // 3 finished days
  const s = summarizeMonth(profile, [exp(new Date(2026, 9, 1, 12), 300), exp(new Date(2026, 9, 2, 12), 900)], now, now);
  const base = 25000 / 31;
  assert.ok(Math.abs(s.savedSoFar - (3 * base - 1200)) < 0.01, `got ${s.savedSoFar}`);
});

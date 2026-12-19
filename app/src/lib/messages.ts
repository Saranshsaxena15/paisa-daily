import type { Expense, Profile } from './types.ts';
import { summarizeMonth, tomorrowInfo } from './budget.ts';
import { getCategory } from './categories.ts';
import { money } from './format.ts';

export interface NoteText {
  title: string;
  body: string;
}

const firstName = (p: Profile) => (p.name.trim().split(' ')[0] || 'there');

/** The morning update for `day`, computed from everything spent before it. */
export function morningMessage(profile: Profile, expenses: Expense[], day: Date): NoteText {
  const s = summarizeMonth(profile, expenses, day, day);
  const y = s.days[day.getDate() - 2];
  let body = `Today's budget is ${money(s.todayBudget)}.`;
  if (day.getDate() === 1) {
    body = `New month! Your daily budget is ${money(s.baseDaily)}. ${money(s.monthSpendable)} to spend over ${s.daysInMonth} days.`;
    if (s.todayCut > 0) body += ` ${money(s.todayCut)} comes off today to balance yesterday.`;
  } else if (s.todayCut > 0) {
    body += ` That's ${money(s.baseDaily)} minus ${money(s.todayCut)} to balance yesterday's overspend.`;
  } else if (s.needsBalanceChoice) {
    body += ` Yesterday went ${money(s.todayOffer)} over. Open the app if you want to balance it from today.`;
  } else if (y && y.status === 'saved') {
    body += ` You saved ${money(y.diff)} yesterday. That's yours to keep 🎉`;
  }
  return { title: `☀️ Good morning, ${firstName(profile)}`, body };
}

/** The night check-in for `now`'s day. */
export function nightMessage(profile: Profile, expenses: Expense[], now: Date): NoteText {
  const s = summarizeMonth(profile, expenses, now, now);
  const left = s.todayLeft;
  const tmr = tomorrowInfo(profile, expenses, now);
  const today = s.days[now.getDate() - 1];
  const todays = expenses.filter((e) => {
    const d = new Date(e.spentAt);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  });
  const byCat = new Map<string, number>();
  for (const e of todays) byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount);
  const top = [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2);
  const topText = top.map(([c, a]) => `${getCategory(c as Expense['category']).emoji} ${getCategory(c as Expense['category']).label} ${money(a)}`).join(', ');

  if (!today || today.count === 0) {
    return {
      title: `🌙 No spends logged today`,
      body: `If that's right, you saved the whole ${money(s.todayBudget)} 🎉 Tomorrow's budget: ${money(tmr.budget)}.`,
    };
  }
  if (left >= 0) {
    return {
      title: `🌙 You saved ${money(left)} today 🎉`,
      body: `Spent ${money(s.spentToday)} of ${money(s.todayBudget)}${topText ? ` on ${topText}` : ''}. Tomorrow's budget: ${money(tmr.budget)}.`,
    };
  }
  const after =
    tmr.cut > 0
      ? `${money(tmr.cut)} comes off tomorrow to balance it, so tomorrow's budget is ${money(tmr.budget)}.`
      : `Tomorrow's budget stays ${money(tmr.budget)}. You can choose to balance it from tomorrow in the app.`;
  return {
    title: `🌙 ${money(-left)} over budget today`,
    body: `Spent ${money(s.spentToday)} of ${money(s.todayBudget)}${topText ? `, mostly ${topText}` : ''}. ${after}`,
  };
}

/** A quick note when a bank SMS spend was added automatically. */
export function trackedMessage(profile: Profile, expenses: Expense[], added: Expense[], now: Date): NoteText {
  const s = summarizeMonth(profile, expenses, now, now);
  const total = added.reduce((t, e) => t + e.amount, 0);
  const title =
    added.length === 1
      ? `💸 ${money(total, { decimals: true })}${added[0].merchant ? ` at ${added[0].merchant}` : ''} tracked`
      : `💸 ${added.length} spends tracked · ${money(total)}`;
  const body = s.todayLeft >= 0 ? `${money(s.todayLeft)} left of today's ${money(s.todayBudget)}.` : `You're ${money(-s.todayLeft)} over today's ${money(s.todayBudget)}.`;
  return { title, body };
}

/** Generic copy for days further ahead, when spending is not known yet. */
export function genericMorning(profile: Profile): NoteText {
  return { title: `☀️ Good morning, ${firstName(profile)}`, body: `Tap to see today's budget and start the day on track.` };
}

export function genericNight(): NoteText {
  return { title: `🌙 Time for your daily check-in`, body: `Log today's spends and see whether you saved or went over.` };
}


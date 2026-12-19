import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Bar, Btn, Card, Empty, Screen, Section, Segmented, StatusPill, T } from '@/components/ui';
import { CategoryBars, DailyBars } from '@/components/charts';
import { Icon, IconName } from '@/components/Icon';
import { useStore } from '@/lib/store';
import { summarizeMonth } from '@/lib/budget';
import { getCategory } from '@/lib/categories';
import { monthKey } from '@/lib/dates';
import { money, monthLabel } from '@/lib/format';
import { C } from '@/lib/theme';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function Insights() {
  const { profile, expenses, now } = useStore();
  const [which, setWhich] = useState<'this' | 'last'>('this');
  const month = which === 'this' ? now : new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const hasLast = profile ? monthKey(new Date(profile.createdAt)) < monthKey(now) : false;

  const data = useMemo(() => {
    if (!profile) return null;
    const s = summarizeMonth(profile, expenses, month, now);
    const list = expenses.filter((e) => monthKey(new Date(e.spentAt)) === s.monthKey);
    // Weekday pattern: average spend per weekday that has passed.
    const wdTotal = Array(7).fill(0);
    const wdDays = Array(7).fill(0);
    for (const d of s.days) {
      if (d.status === 'future' || d.status === 'before') continue;
      wdTotal[d.date.getDay()] += d.spent;
      wdDays[d.date.getDay()] += 1;
    }
    const wdAvg = wdTotal.map((t, i) => (wdDays[i] ? t / wdDays[i] : 0));
    const topWd = wdAvg.indexOf(Math.max(...wdAvg));
    const tracked = s.days.filter((d) => d.status === 'saved' || d.status === 'even' || d.status === 'over');
    const underDays = tracked.filter((d) => d.status !== 'over').length;
    const shown = s.days.filter((d) => d.status !== 'future' && d.status !== 'before');
    return { s, list, wdAvg, topWd, tracked, underDays, shown };
  }, [profile, expenses, month, now]);

  if (!profile || !data) return null;
  const { s, list, wdAvg, topWd, tracked, underDays, shown } = data;

  const header = (
    <View style={{ marginBottom: 18 }}>
      <T size={12} color={C.muted}>Insights</T>
      <T w="x" size={24} style={{ letterSpacing: -0.5, marginBottom: 14 }}>{monthLabel(month)}</T>
      {hasLast ? (
        <Segmented
          value={which}
          onChange={setWhich}
          options={[
            { value: 'this', label: 'This month' },
            { value: 'last', label: 'Last month' },
          ]}
        />
      ) : null}
    </View>
  );

  if (!list.length) {
    return (
      <Screen tabs>
        {header}
        <Card>
          <Empty emoji="📊" title="Your insights will show up here" body="Log a few spends and you'll see where your money goes, your busiest days, and how the month is tracking.">
            <Btn title="Add your first spend" icon="plus" onPress={() => router.push('/add')} kind="soft" />
          </Empty>
        </Card>
      </Screen>
    );
  }

  const projectedDiff = s.monthSpendable - s.projectedMonth;
  const topCat = s.byCategory[0];
  const topCatShare = topCat && s.spentMonth ? topCat.amount / s.spentMonth : 0;
  const tips: { emoji: string; text: string }[] = [];
  if (s.isCurrentMonth && s.todayIndex >= s.startDay + 2) {
    tips.push(
      projectedDiff >= 0
        ? { emoji: '🎯', text: `At this pace you'll finish the month about ${money(projectedDiff)} under budget. That's extra savings on top of your ${profile.savingsPct}% goal.` }
        : { emoji: '⚠️', text: `At this pace you'll overshoot by about ${money(-projectedDiff)}. Spending ${money(Math.max(0, s.remainingMonth) / Math.max(1, s.daysLeft))} a day from now on keeps you on track.` },
    );
  }
  if (topCat && topCatShare >= 0.3) {
    const c = getCategory(topCat.key);
    tips.push({ emoji: c.emoji, text: `${c.label} is ${Math.round(topCatShare * 100)}% of your spending. Trimming it by a quarter saves about ${money(topCat.amount * 0.25)} a month.` });
  }
  if (wdAvg[topWd] > 0 && tracked.length >= 7) {
    tips.push({ emoji: '📅', text: `${WEEKDAYS[topWd]}s are your priciest day, about ${money(wdAvg[topWd])} on average. Plan ahead for them.` });
  }
  const small = list.filter((e) => e.amount <= 100);
  if (small.length >= 8) {
    tips.push({ emoji: '🪙', text: `${small.length} small spends under ₹100 add up to ${money(small.reduce((a, e) => a + e.amount, 0))} this month. Little things add up!` });
  }

  return (
    <Screen tabs>
      {header}

      {/* Key numbers */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Tile icon="wallet" label="Spent" value={money(s.spentMonth)} sub={`of ${money(s.monthSpendable)} budget`} />
        <Tile icon="clock" label="Average a day" value={money(s.avgDaily)} sub={`vs ${money(s.baseDaily)} plan`} tone={s.avgDaily > s.baseDaily ? 'bad' : 'good'} />
        <Tile
          icon="target"
          label={s.isCurrentMonth ? 'Month-end estimate' : 'Month total'}
          value={money(s.projectedMonth)}
          sub={projectedDiff >= 0 ? `${money(projectedDiff)} under` : `${money(-projectedDiff)} over`}
          tone={projectedDiff >= 0 ? 'good' : 'bad'}
        />
        <Tile icon="check" label="Days under budget" value={`${underDays} / ${tracked.length}`} sub={tracked.length ? `${Math.round((underDays / tracked.length) * 100)}% of days` : 'from tomorrow'} />
      </View>

      {tips.length ? (
        <Section title="What we noticed">
          <View style={{ gap: 10 }}>
            {tips.map((t) => (
              <View key={t.text} style={{ flexDirection: 'row', gap: 12, padding: 16, borderRadius: 20, backgroundColor: C.card, borderWidth: 1, borderColor: C.line }}>
                <Text style={{ fontSize: 20 }}>{t.emoji}</Text>
                <T size={13} color={C.sub} style={{ flex: 1 }}>{t.text}</T>
              </View>
            ))}
          </View>
        </Section>
      ) : null}

      <Section title="Daily spending">
        <Card>
          <DailyBars days={shown} height={140} />
          <T size={11} color={C.muted} style={{ marginTop: 8 }}>Tap a bar to see that day.</T>
        </Card>
      </Section>

      <Section title="What you spend on">
        <Card>
          <CategoryBars items={s.byCategory} total={s.spentMonth} />
        </Card>
      </Section>

      {s.byPlace.length ? (
        <Section title="Where you spend">
          <Card style={{ gap: 14 }}>
            {s.byPlace.slice(0, 5).map((p) => (
              <RankRow key={p.key} icon="pin" label={p.key} amount={p.amount} count={p.count} max={s.byPlace[0].amount} />
            ))}
          </Card>
        </Section>
      ) : null}

      {s.byMerchant.length ? (
        <Section title="Who you pay most">
          <Card style={{ gap: 14 }}>
            {s.byMerchant.slice(0, 5).map((p) => (
              <RankRow key={p.key} icon="wallet" label={p.key} amount={p.amount} count={p.count} max={s.byMerchant[0].amount} />
            ))}
          </Card>
        </Section>
      ) : null}

      <Section title="How you pay">
        <Card style={{ gap: 14 }}>
          {s.byMethod.map((m) => (
            <RankRow key={m.key} icon="zap" label={m.key === 'NetBanking' ? 'Net banking' : m.key} amount={m.amount} count={m.count} max={s.byMethod[0].amount} share={m.amount / s.spentMonth} />
          ))}
        </Card>
      </Section>

      {s.biggest ? (
        <Section title="Biggest spend">
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Text style={{ fontSize: 28 }}>{getCategory(s.biggest.category).emoji}</Text>
            <View style={{ flex: 1 }}>
              <T w="b" size={15}>{s.biggest.merchant || s.biggest.note || getCategory(s.biggest.category).label}</T>
              <T size={12} color={C.muted}>
                {new Date(s.biggest.spentAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                {s.biggest.place?.label ? ` · ${s.biggest.place.label}` : ''}
              </T>
            </View>
            <T w="x" size={18} tabular>{money(s.biggest.amount)}</T>
          </Card>
        </Section>
      ) : null}

      <Section title="Your plan">
        <Card style={{ gap: 10 }}>
          <PlanRow label="Monthly income" value={money(s.plan.income)} />
          <PlanRow label="Fixed bills" value={`-${money(s.plan.fixedTotal)}`} />
          <PlanRow label={`Savings goal (${profile.savingsPct}%)`} value={`-${money(s.plan.savingsTarget)}`} />
          <View style={{ height: 1, backgroundColor: C.line }} />
          <PlanRow label="Free to spend" value={money(s.plan.spendable)} bold />
          {s.startDay > 1 ? <T size={11} color={C.muted}>You joined on day {s.startDay}, so this month's budget is {money(s.monthSpendable)}.</T> : null}
          <View style={{ marginTop: 6 }}>
            <Btn title="Edit income & plan" kind="soft" icon="edit" onPress={() => router.push({ pathname: '/setup', params: { edit: '1', jump: 'savings' } })} />
          </View>
        </Card>
      </Section>
    </Screen>
  );
}

function Tile({ icon, label, value, sub, tone }: { icon: IconName; label: string; value: string; sub: string; tone?: 'good' | 'bad' }) {
  return (
    <Card style={{ width: '48.5%', padding: 16, gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon name={icon} size={14} color={C.muted} />
        <T size={12} color={C.muted}>{label}</T>
      </View>
      <T w="x" size={20} tabular style={{ letterSpacing: -0.4 }}>{value}</T>
      {tone ? <StatusPill tone={tone} text={sub} /> : <T size={11} color={C.sub}>{sub}</T>}
    </Card>
  );
}

function RankRow({ icon, label, amount, count, max, share }: { icon: IconName; label: string; amount: number; count: number; max: number; share?: number }) {
  return (
    <View style={{ gap: 7 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name={icon} size={14} color={C.muted} />
        <T w="s" size={14} lines={1} style={{ flex: 1 }}>{label}</T>
        <T w="b" size={14} tabular>{money(amount)}</T>
      </View>
      <Bar pct={amount / max} height={6} />
      <T size={11} color={C.muted}>
        {count} {count === 1 ? 'spend' : 'spends'}
        {share !== undefined ? ` · ${Math.round(share * 100)}%` : ''}
      </T>
    </View>
  );
}

function PlanRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <T size={14} w={bold ? 'b' : 'm'} color={bold ? C.text : C.sub}>{label}</T>
      <T size={14} w={bold ? 'x' : 's'} tabular>{value}</T>
    </View>
  );
}

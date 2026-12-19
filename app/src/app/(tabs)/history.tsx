import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Bar, Card, Chip, Empty, Field, IconButton, Screen, Section, StatusPill, T } from '@/components/ui';
import { MonthCalendar } from '@/components/charts';
import { ExpenseRow } from '@/components/ExpenseRow';
import { Icon } from '@/components/Icon';
import { useStore } from '@/lib/store';
import { summarizeMonth } from '@/lib/budget';
import { CATEGORIES, getCategory } from '@/lib/categories';
import { dayKey, monthKey } from '@/lib/dates';
import { dateLabel, money, monthLabel, relativeDayLabel } from '@/lib/format';
import { C } from '@/lib/theme';
import type { CategoryId, Expense } from '@/lib/types';

export default function History() {
  const { profile, expenses, now } = useStore();
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [selected, setSelected] = useState(dayKey(now));
  const [filter, setFilter] = useState<CategoryId | 'all'>('all');
  const [q, setQ] = useState('');

  const isCurrent = monthKey(month) === monthKey(now);
  useEffect(() => {
    // Pick a sensible day when switching months.
    if (isCurrent) setSelected(dayKey(now));
    else setSelected(dayKey(new Date(month.getFullYear(), month.getMonth() + 1, 0)));
  }, [month, isCurrent, now]);

  const s = useMemo(() => (profile ? summarizeMonth(profile, expenses, month, now) : null), [profile, expenses, month, now]);
  const monthList = useMemo(() => expenses.filter((e) => monthKey(new Date(e.spentAt)) === monthKey(month)), [expenses, month]);
  if (!profile || !s) return null;

  const day = s.days.find((d) => d.key === selected);
  const dayList = monthList.filter((e) => dayKey(new Date(e.spentAt)) === selected);

  const needle = q.trim().toLowerCase();
  const filtered = monthList.filter(
    (e) =>
      (filter === 'all' || e.category === filter) &&
      (!needle || [e.merchant, e.note, e.place?.label, getCategory(e.category).label].some((x) => x?.toLowerCase().includes(needle))),
  );
  const groups = groupByDay(filtered);
  const usedCats = CATEGORIES.filter((c) => monthList.some((e) => e.category === c.id));
  const filteredTotal = filtered.reduce((a, e) => a + e.amount, 0);
  const canGoBack = monthKey(month) > monthKey(new Date(profile.createdAt));

  return (
    <Screen tabs>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
        <IconButton name="chevronLeft" label="Previous month" onPress={() => canGoBack && setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} color={canGoBack ? C.text : C.card3} />
        <View style={{ alignItems: 'center' }}>
          <T size={12} color={C.muted}>History</T>
          <T w="x" size={20}>{monthLabel(month)}</T>
        </View>
        <IconButton name="chevron" label="Next month" onPress={() => !isCurrent && setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} color={isCurrent ? C.card3 : C.text} />
      </View>

      {/* Month summary */}
      <Card glow>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View>
            <T size={12} color={C.sub}>Spent this month</T>
            <T w="x" size={30} style={{ letterSpacing: -0.8 }} tabular>{money(s.spentMonth)}</T>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T size={12} color={C.sub}>Budget</T>
            <T w="b" size={16} tabular>{money(s.monthSpendable)}</T>
          </View>
        </View>
        <View style={{ marginVertical: 14 }}>
          <Bar pct={s.monthSpendable ? s.spentMonth / s.monthSpendable : 0} color={s.spentMonth > s.monthSpendable ? C.bad : C.accent} height={10} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T size={13} color={C.sub}>
            {s.remainingMonth >= 0 ? `${money(s.remainingMonth)} left` : `${money(-s.remainingMonth)} over`}
          </T>
          {s.days.some((d) => d.status === 'saved' || d.status === 'over') ? (
            <StatusPill tone={s.savedSoFar >= 0 ? 'good' : 'bad'} text={s.savedSoFar >= 0 ? `${money(s.savedSoFar)} saved on daily budgets` : `${money(-s.savedSoFar)} over on daily budgets`} />
          ) : null}
        </View>
      </Card>

      {/* Calendar */}
      <Section title="Day by day">
        <Card>
          <MonthCalendar days={s.days} selected={selected} onSelect={setSelected} />
        </Card>
      </Section>

      {/* Selected day */}
      {day ? (
        <Card style={{ marginTop: 14 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <T w="b" size={16}>{relativeDayLabel(day.date, now)}</T>
              <T size={12} color={C.muted}>{dateLabel(day.date)}</T>
            </View>
            {day.status === 'saved' || day.status === 'even' ? (
              <StatusPill tone="good" text={`Saved ${money(day.diff)}`} />
            ) : day.status === 'over' ? (
              <StatusPill tone="bad" text={`Over by ${money(-day.diff)}`} />
            ) : day.status === 'today' ? (
              <StatusPill tone={day.diff >= 0 ? 'neutral' : 'bad'} text={day.diff >= 0 ? `${money(day.diff)} left` : `Over by ${money(-day.diff)}`} />
            ) : null}
          </View>
          {day.status !== 'before' && day.status !== 'future' ? (
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <Stat label="Budget" value={money(day.budget)} />
              <Stat label="Spent" value={money(day.spent)} />
              <Stat label="Spends" value={String(day.count)} />
            </View>
          ) : null}
          {day.cut > 0 && day.status !== 'before' ? (
            <T size={12} color={C.muted} style={{ marginTop: 10 }}>
              {money(day.cut)} was taken off this day to balance the day before.
            </T>
          ) : null}
          {day.status === 'before' || day.status === 'future' ? (
            <T size={13} color={C.muted} style={{ marginTop: 10 }}>
              {day.status === 'future' ? "This day hasn't happened yet." : 'Before you started tracking.'}
            </T>
          ) : null}
          {dayList.length ? (
            <View style={{ marginTop: 6 }}>
              {dayList.map((e, i) => (
                <View key={e.id} style={i > 0 ? { borderTopWidth: 1, borderTopColor: C.line } : undefined}>
                  <ExpenseRow e={e} />
                </View>
              ))}
            </View>
          ) : day.status !== 'future' && day.status !== 'before' ? (
            <T size={13} color={C.muted} style={{ marginTop: 12 }}>No spends logged this day.</T>
          ) : null}
        </Card>
      ) : null}

      {/* All spends */}
      <Section title="All spends" action={filtered.length ? `${filtered.length} · ${money(filteredTotal)}` : undefined}>
        <Field value={q} onChangeText={setQ} placeholder="Search shop, note or place" left={<Icon name="search" size={17} color={C.muted} />} />
        {usedCats.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, marginBottom: 14 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
            <Chip label="All" active={filter === 'all'} onPress={() => setFilter('all')} />
            {usedCats.map((c) => (
              <Chip key={c.id} label={c.label} emoji={c.emoji} color={c.color} active={filter === c.id} onPress={() => setFilter(filter === c.id ? 'all' : c.id)} />
            ))}
          </ScrollView>
        ) : null}
        {groups.length ? (
          groups.map((g) => (
            <View key={g.key} style={{ marginBottom: 14 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6, paddingHorizontal: 4 }}>
                <T w="s" size={13} color={C.sub}>{relativeDayLabel(g.date, now)}</T>
                <T w="s" size={13} color={C.muted} tabular>{money(g.total)}</T>
              </View>
              <Card style={{ paddingVertical: 4 }}>
                {g.items.map((e, i) => (
                  <View key={e.id} style={i > 0 ? { borderTopWidth: 1, borderTopColor: C.line } : undefined}>
                    <ExpenseRow e={e} />
                  </View>
                ))}
              </Card>
            </View>
          ))
        ) : (
          <Card>
            <Empty emoji="🗓️" title={monthList.length ? 'Nothing matches' : 'No spends this month'} body={monthList.length ? 'Try another search or category.' : 'Spends you log will show up here.'} />
          </Card>
        )}
      </Section>
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: C.card2, borderRadius: 14, padding: 12 }}>
      <T size={11} color={C.muted}>{label}</T>
      <T w="b" size={15} tabular>{value}</T>
    </View>
  );
}

function groupByDay(list: Expense[]) {
  const map = new Map<string, { key: string; date: Date; total: number; items: Expense[] }>();
  for (const e of list) {
    const d = new Date(e.spentAt);
    const k = dayKey(d);
    const g = map.get(k) ?? { key: k, date: d, total: 0, items: [] };
    g.total += e.amount;
    g.items.push(e);
    map.set(k, g);
  }
  return [...map.values()].sort((a, b) => b.key.localeCompare(a.key));
}

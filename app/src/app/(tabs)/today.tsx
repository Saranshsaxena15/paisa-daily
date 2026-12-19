import React, { useMemo } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Card, Empty, Screen, Section, StatusPill, T, success, tap, toast } from '@/components/ui';
import { DailyBars, Ring } from '@/components/charts';
import { ExpenseRow } from '@/components/ExpenseRow';
import { Icon } from '@/components/Icon';
import { useStore } from '@/lib/store';
import { recentDays, summarizeMonth, tomorrowInfo, underBudgetStreak } from '@/lib/budget';
import { CATEGORIES } from '@/lib/categories';
import { agoLabel, dateLabel, greeting, money } from '@/lib/format';
import { dayKey } from '@/lib/dates';
import { C, GRAD } from '@/lib/theme';

export default function Today() {
  const { profile, expenses, now, bank, syncNow, setBalance, saveProfile } = useStore();
  const data = useMemo(() => {
    if (!profile) return null;
    const s = summarizeMonth(profile, expenses, now, now);
    const todayKey = dayKey(now);
    const todays = expenses.filter((e) => dayKey(new Date(e.spentAt)) === todayKey);
    return {
      s,
      todays,
      week: recentDays(profile, expenses, now, 7),
      streak: underBudgetStreak(profile, expenses, now),
      tomorrow: tomorrowInfo(profile, expenses, now),
    };
  }, [profile, expenses, now]);

  if (!profile || !data) return null;
  const { s, todays, week, streak, tomorrow } = data;
  const used = s.todayBudget > 0 ? s.spentToday / s.todayBudget : s.spentToday > 0 ? 1.01 : 0;
  const over = s.todayLeft < 0;
  const first = profile.name.split(' ')[0];

  const tone = over ? 'bad' : used >= 0.8 ? 'warn' : used > 0 ? 'good' : 'neutral';
  const pill = over ? 'Over budget' : used >= 0.8 ? `${Math.round(used * 100)}% used, go easy` : used > 0 ? 'On track' : 'Fresh day';

  const tip = over
    ? tomorrow.cut > 0
      ? `You're ${money(-s.todayLeft)} over today. Auto-balance is on, so ${money(tomorrow.cut)} comes off tomorrow and it starts at ${money(tomorrow.budget)}.`
      : `You're ${money(-s.todayLeft)} over today. Tomorrow still starts at ${money(tomorrow.budget)}, and you'll get the option to balance it.`
    : s.spentToday === 0
      ? `Nothing spent yet. Whatever you don't spend today is saved. Tomorrow starts fresh at ${money(tomorrow.base)}.`
      : `${money(s.todayLeft)} left today. Whatever you don't spend is saved, and tomorrow starts fresh at ${money(tomorrow.base)}.`;

  const todayKey = dayKey(now);
  const choice = profile.balance?.[todayKey];
  const balance = (choice: 'cut' | 'skip' | null) => {
    tap();
    setBalance(todayKey, choice);
    if (choice === 'cut') success();
  };
  const alwaysBalance = async () => {
    await saveProfile({ ...profile, autoBalance: true, balance: { ...(profile.balance ?? {}), [todayKey]: 'cut' } });
    success();
    toast('Overspends will now come off the next day automatically');
  };
  const sync = async () => {
    tap();
    const n = await syncNow();
    if (n === 0) toast('All caught up. No new bank spends.');
  };

  return (
    <Screen tabs>
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
        <View>
          <T size={13} color={C.muted}>{dateLabel(now)}</T>
          <T w="x" size={24} style={{ letterSpacing: -0.5 }}>{greeting(now)}, {first}</T>
        </View>
        <Pressable onPress={() => router.navigate('/profile')} accessibilityLabel="Your profile" style={{ width: 46, height: 46, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          <LinearGradient colors={GRAD.brandDeep} style={{ position: 'absolute', inset: 0 }} />
          <T w="x" size={18} color="#fff">{first[0]?.toUpperCase()}</T>
        </Pressable>
      </View>

      {/* Bank sync status */}
      {bank.on ? (
        <Pressable
          onPress={sync}
          onLongPress={() => router.push('/bank')}
          accessibilityLabel="Sync bank now"
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingHorizontal: 12, height: 32, borderRadius: 99, backgroundColor: bank.permission ? C.card : C.warnSoft, borderWidth: 1, borderColor: C.line, marginTop: -6, marginBottom: 14, opacity: pressed ? 0.6 : 1 })}
        >
          {bank.running ? <ActivityIndicator size="small" color={C.accent} /> : <Icon name={bank.permission ? 'bank' : 'zap'} size={14} color={bank.permission ? C.good : C.warn} />}
          <T w="s" size={12} color={C.sub}>
            {!bank.permission ? 'Bank sync paused · tap to fix' : bank.running ? 'Syncing bank…' : `Bank synced ${agoLabel(bank.lastRunAt)}`}
          </T>
          {bank.permission && !bank.running ? <Icon name="refresh" size={13} color={C.muted} /> : null}
        </Pressable>
      ) : bank.support === 'ok' ? (
        <Pressable onPress={() => router.push('/bank')} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20, backgroundColor: C.accentSoft, borderWidth: 1, borderColor: 'rgba(167,139,250,0.35)', marginBottom: 14, opacity: pressed ? 0.7 : 1 })}>
          <Icon name="bank" size={22} color={C.accent} />
          <View style={{ flex: 1 }}>
            <T w="b" size={14}>Connect your bank</T>
            <T size={12} color={C.sub}>Spends add themselves from your bank SMS</T>
          </View>
          <Icon name="chevron" size={16} color={C.accent} />
        </Pressable>
      ) : null}

      {/* Balance yesterday's overspend */}
      {s.needsBalanceChoice ? (
        <Card style={{ marginBottom: 14, gap: 12, borderColor: 'rgba(251,191,36,0.35)' }}>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: C.warnSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="scale" size={20} color={C.warn} />
            </View>
            <View style={{ flex: 1 }}>
              <T w="b" size={15}>Yesterday went {money(s.todayOffer)} over</T>
              <T size={13} color={C.sub}>Balance it by spending less today? Today's budget would be {money(s.baseDaily - s.todayOffer)} instead of {money(s.baseDaily)}.</T>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <SmallBtn label={`Balance · ${money(s.baseDaily - s.todayOffer)}`} primary onPress={() => balance('cut')} />
            <SmallBtn label={`Keep ${money(s.baseDaily)}`} onPress={() => balance('skip')} />
          </View>
          <Pressable onPress={alwaysBalance} style={{ alignSelf: 'center' }}>
            <T w="s" size={12} color={C.accent}>Always balance overspends automatically</T>
          </Pressable>
        </Card>
      ) : null}

      {/* Hero */}
      <Card glow style={{ alignItems: 'center', paddingVertical: 24 }}>
        <View style={{ alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <T w="b" size={15}>Today's budget</T>
          <StatusPill tone={tone} text={pill} />
        </View>
        <Ring pct={Math.min(1, used)} over={over}>
          <T size={13} color={C.sub}>{over ? 'Over by' : 'Left to spend'}</T>
          <T w="x" size={40} color={over ? C.bad : C.text} style={{ letterSpacing: -1.2 }} tabular>
            {money(Math.abs(s.todayLeft))}
          </T>
          <T size={13} color={C.muted}>of {money(s.todayBudget)}</T>
        </Ring>
        {s.todayCut > 0 ? (
          <Pressable
            onPress={() => (profile.autoBalance ? router.navigate('/profile') : balance('skip'))}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, backgroundColor: C.card2 }}
          >
            <Icon name="scale" size={13} color={C.sub} />
            <T size={12} color={C.sub}>
              {money(s.todayCut)} off to balance yesterday · {profile.autoBalance ? 'auto' : 'undo'}
            </T>
          </Pressable>
        ) : choice === 'skip' && s.todayOffer > 0 ? (
          <Pressable onPress={() => balance(null)} style={{ marginTop: 12 }}>
            <T size={12} color={C.muted}>Kept the full budget · change</T>
          </Pressable>
        ) : null}
        <View style={{ flexDirection: 'row', alignSelf: 'stretch', marginTop: 20 }}>
          <Mini label="Spent today" value={money(s.spentToday)} />
          <View style={{ width: 1, backgroundColor: C.line }} />
          <Mini label="Left this month" value={money(s.remainingMonth)} color={s.remainingMonth < 0 ? C.bad : undefined} />
          <View style={{ width: 1, backgroundColor: C.line }} />
          <Mini label="Days left" value={String(s.daysLeft)} />
        </View>
      </Card>

      {/* Smart tip */}
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 14, padding: 16, borderRadius: 20, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, alignItems: 'center' }}>
        <Text style={{ fontSize: 22 }}>{over ? '🧘' : '💡'}</Text>
        <T size={13} color={C.sub} style={{ flex: 1 }}>{tip}</T>
      </View>
      {streak >= 2 ? (
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 10, padding: 16, borderRadius: 20, backgroundColor: C.goodSoft, alignItems: 'center' }}>
          <Text style={{ fontSize: 22 }}>🔥</Text>
          <T w="s" size={13} color={C.text} style={{ flex: 1 }}>
            {streak} days in a row under budget. Keep the streak going!
          </T>
        </View>
      ) : null}

      {/* Quick add */}
      <Section title="Quick add">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}>
          <QuickTile emoji="📷" label="Scan & Pay" onPress={() => router.push('/pay')} highlight icon="target" />
          <QuickTile emoji="🏦" label={bank.on ? 'Sync bank' : 'Bank'} onPress={() => (bank.on ? sync() : router.push('/bank'))} highlight icon="bank" />
          {CATEGORIES.slice(0, 8).map((c) => (
            <QuickTile key={c.id} emoji={c.emoji} label={c.label} tint={c.color} onPress={() => router.push({ pathname: '/add', params: { category: c.id } })} />
          ))}
        </ScrollView>
      </Section>

      {/* Today's list */}
      <Section title="Today's spends" action={todays.length ? `${todays.length} · ${money(s.spentToday)}` : undefined}>
        <Card style={{ paddingVertical: 6 }}>
          {todays.length ? (
            todays.map((e, i) => (
              <View key={e.id} style={i > 0 ? { borderTopWidth: 1, borderTopColor: C.line } : undefined}>
                <ExpenseRow e={e} />
              </View>
            ))
          ) : (
            <Empty emoji="🌱" title="No spends yet today" body={bank.on ? 'Bank spends show up here by themselves. Tap + for cash.' : 'Tap + to log one, or connect your bank to track spends automatically.'} />
          )}
        </Card>
      </Section>

      {/* Week */}
      <Section title="Last 7 days" action="See all" onAction={() => router.navigate('/history')}>
        <Card>
          <DailyBars days={week} />
        </Card>
      </Section>
    </Screen>
  );
}

function Mini({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <T w="b" size={16} color={color} tabular>{value}</T>
      <T size={11} color={C.muted}>{label}</T>
    </View>
  );
}

function QuickTile({ emoji, label, onPress, tint, highlight, icon }: { emoji: string; label: string; onPress: () => void; tint?: string; highlight?: boolean; icon?: 'bank' | 'target' }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityLabel={`Add ${label}`}
      style={({ pressed }) => ({
        width: 82,
        paddingVertical: 14,
        borderRadius: 20,
        alignItems: 'center',
        gap: 8,
        backgroundColor: highlight ? C.accentSoft : C.card,
        borderWidth: 1,
        borderColor: highlight ? 'rgba(167,139,250,0.35)' : C.line,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: tint ? `${tint}22` : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {highlight && icon ? <Icon name={icon} size={22} color={C.accent} /> : <Text style={{ fontSize: 21 }}>{emoji}</Text>}
      </View>
      <T w="s" size={11} color={C.sub} lines={1}>{label}</T>
    </Pressable>
  );
}

function SmallBtn({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flex: 1,
        height: 42,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: primary ? C.accent : C.card2,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <T w="b" size={13} color={primary ? C.bg : C.text}>{label}</T>
    </Pressable>
  );
}

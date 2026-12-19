import React from 'react';
import { Alert, Pressable, Share, Switch, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Card, Screen, Section, T, tap, toast } from '@/components/ui';
import { Icon, IconName } from '@/components/Icon';
import { TimeStepper } from '@/components/TimeStepper';
import { useStore } from '@/lib/store';
import { makePlan, summarizeMonth } from '@/lib/budget';
import { getCategory } from '@/lib/categories';
import { agoLabel, money, prettyPhone } from '@/lib/format';
import { ensureNotificationSetup, sendPreview } from '@/lib/notify';
import { otpMode } from '@/lib/otp';
import { C, GRAD } from '@/lib/theme';
import type { Profile, TimeOfDay } from '@/lib/types';

export default function ProfileTab() {
  const { profile, expenses, saveProfile, signOut, deleteAccount, bank } = useStore();
  if (!profile) return null;
  const plan = makePlan(profile);
  const first = profile.name.split(' ')[0];

  const patch = (p: Partial<Profile>) => saveProfile({ ...profile, ...p });
  const edit = (jump: string) => router.push({ pathname: '/setup', params: { edit: '1', jump } });

  const toggleNotifs = async (on: boolean) => {
    if (on && !(await ensureNotificationSetup(true))) {
      Alert.alert('Notifications are blocked', 'Turn on notifications for Expo Go or Paisa Daily in your phone settings, then try again.');
      return;
    }
    await patch({ notificationsOn: on });
    toast(on ? 'Morning and night updates are on' : 'Updates turned off');
  };

  const exportCsv = async () => {
    const head = 'Date,Time,Amount,Category,Paid to,Note,Place,Method,Source';
    const esc = (s: string) => `"${(s ?? '').replace(/"/g, '""')}"`;
    const rows = expenses.map((e) => {
      const d = new Date(e.spentAt);
      return [d.toLocaleDateString('en-CA'), d.toTimeString().slice(0, 5), e.amount, getCategory(e.category).label, esc(e.merchant), esc(e.note), esc(e.place?.label ?? ''), e.method, e.source].join(',');
    });
    await Share.share({ title: 'Paisa Daily expenses', message: [head, ...rows].join('\n') });
  };

  const confirmSignOut = () =>
    Alert.alert('Sign out?', 'Your data stays on this phone. Sign in again with the same number to get it back.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', onPress: async () => { await signOut(); router.replace('/welcome'); } },
    ]);

  const confirmDelete = () =>
    Alert.alert('Delete everything?', `This permanently removes your plan and all ${expenses.length} expenses from this phone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await deleteAccount(); router.replace('/welcome'); } },
    ]);

  return (
    <Screen tabs>
      {/* Identity */}
      <View style={{ alignItems: 'center', marginTop: 8, marginBottom: 6 }}>
        <View style={{ width: 84, height: 84, borderRadius: 30, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          <LinearGradient colors={GRAD.brandDeep} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', inset: 0 }} />
          <T w="x" size={34} color="#fff">{first[0]?.toUpperCase()}</T>
        </View>
        <T w="x" size={22} style={{ marginTop: 12 }}>{profile.name}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
          <Icon name="shield" size={14} color={C.good} />
          <T size={13} color={C.sub}>{prettyPhone(profile.phone)} · verified{otpMode === 'demo' ? ' (demo)' : ''}</T>
        </View>
      </View>

      <Section title="Your plan">
        <Card style={{ paddingVertical: 4 }}>
          <Row icon="wallet" label="Monthly income" value={money(plan.income)} onPress={() => edit('income')} />
          <Row icon="calendar" label="Fixed bills" value={plan.fixedTotal ? money(plan.fixedTotal) : 'None'} onPress={() => edit('fixed')} />
          <Row icon="piggy" label="Savings goal" value={`${profile.savingsPct}% · ${money(plan.savingsTarget)}`} onPress={() => edit('savings')} />
          <Row icon="target" label="Free to spend" value={money(plan.spendable)} last />
        </Card>
      </Section>

      <Section title="Bank">
        <Card style={{ paddingVertical: 4 }}>
          <Row
            icon="bank"
            label="Bank sync"
            value={bank.on ? (bank.permission ? `On · ${agoLabel(bank.lastRunAt)}` : 'Paused') : 'Off'}
            onPress={() => router.push('/bank')}
            last
          />
        </Card>
      </Section>

      <Section title="Daily budget">
        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Icon name="scale" size={20} color={C.accent} />
            <View style={{ flex: 1 }}>
              <T w="s" size={15}>Balance overspends automatically</T>
              <T size={12} color={C.muted}>
                {profile.autoBalance
                  ? "Yesterday's overspend comes off today's budget without asking."
                  : 'Off: after an overspend, you choose each morning whether to balance it.'}
              </T>
            </View>
            <Switch
              value={!!profile.autoBalance}
              onValueChange={(on) => {
                patch({ autoBalance: on });
                toast(on ? 'Overspends will come off the next day' : "You'll be asked after each overspend");
              }}
              trackColor={{ true: C.accent, false: C.card3 }}
              thumbColor="#fff"
            />
          </View>
          <T size={12} color={C.muted}>
            Your budget is {money(summarizeMonth(profile, expenses, new Date()).baseDaily)} every day this month. Saving doesn't raise tomorrow's budget, it stays saved. Overspending only lowers the next day if you choose to balance it.
          </T>
        </Card>
      </Section>

      <Section title="Daily updates">
        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Icon name="bell" size={20} color={C.accent} />
            <View style={{ flex: 1 }}>
              <T w="s" size={15}>Morning & night notifications</T>
              <T size={12} color={C.muted}>Today's budget, then what's left</T>
            </View>
            <Switch value={profile.notificationsOn} onValueChange={toggleNotifs} trackColor={{ true: C.accent, false: C.card3 }} thumbColor="#fff" />
          </View>
          {profile.notificationsOn ? (
            <>
              <TimeStepper icon="sun" label="Morning budget" value={profile.morning} onChange={(t: TimeOfDay) => patch({ morning: t })} />
              <TimeStepper icon="moon" label="Night recap" value={profile.night} onChange={(t: TimeOfDay) => patch({ night: t })} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <PreviewBtn label="Preview morning" onPress={() => sendPreview(profile, expenses, 'morning')} />
                <PreviewBtn label="Preview night" onPress={() => sendPreview(profile, expenses, 'night')} />
              </View>
            </>
          ) : null}
        </Card>
      </Section>

      <Section title="Data">
        <Card style={{ paddingVertical: 4 }}>
          <Row icon="message" label="Paste a bank SMS" onPress={() => router.push('/sms')} />
          <Row icon="up" label="Export expenses (CSV)" value={`${expenses.length}`} onPress={exportCsv} />
          <Row icon="edit" label="Edit name" onPress={() => edit('name')} last />
        </Card>
      </Section>

      <Section title="Account">
        <Card style={{ paddingVertical: 4 }}>
          <Row icon="logout" label="Sign out" onPress={confirmSignOut} />
          <Row icon="trash" label="Delete all my data" danger onPress={confirmDelete} last />
        </Card>
      </Section>

      <T size={12} color={C.muted} center style={{ marginTop: 24 }}>
        Paisa Daily · Your expenses are stored only on this phone.
      </T>
    </Screen>
  );
}

function Row({ icon, label, value, onPress, last, danger }: { icon: IconName; label: string; value?: string; onPress?: () => void; last?: boolean; danger?: boolean }) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingVertical: 15,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: C.line,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: danger ? C.badSoft : C.card2, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={17} color={danger ? C.bad : C.sub} />
      </View>
      <T w="s" size={15} color={danger ? C.bad : C.text} style={{ flex: 1 }}>{label}</T>
      {value ? <T w="b" size={14} color={C.sub} tabular>{value}</T> : null}
      {onPress ? <Icon name="chevron" size={16} color={C.muted} /> : null}
    </Pressable>
  );
}

function PreviewBtn({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => ({ flex: 1, height: 42, borderRadius: 14, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
    >
      <T w="b" size={13} color={C.accent}>{label}</T>
    </Pressable>
  );
}

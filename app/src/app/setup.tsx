import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Switch, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { Btn, Card, Chip, Field, IconButton, Screen, T, success } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { BankExplainer, unsupportedText } from '@/components/BankExplainer';
import { TimeStepper } from '@/components/TimeStepper';
import { useStore } from '@/lib/store';
import { makePlan } from '@/lib/budget';
import { daysInMonth } from '@/lib/dates';
import { money } from '@/lib/format';
import { ensureNotificationSetup } from '@/lib/notify';
import { bankSyncSupport, requestSmsPermission } from '@/lib/bankSync';
import { setBackgroundSync } from '@/lib/backgroundSync';
import { newId } from '@/lib/storage';
import { C, F, GRAD } from '@/lib/theme';
import type { FixedCost, Profile, TimeOfDay } from '@/lib/types';

const STEPS = ['name', 'income', 'fixed', 'savings', 'bank', 'reminders', 'done'] as const;
type Step = (typeof STEPS)[number];

const FIXED_IDEAS = ['Rent', 'EMI', 'SIP / Investments', 'Phone & Internet', 'Subscriptions', 'Insurance', 'Family support', 'Gym'];
const SAVE_OPTIONS = [0, 10, 20, 30, 40, 50];

const num = (s: string) => {
  const n = parseFloat(s.replace(/[^\d.]/g, ''));
  return isFinite(n) ? n : 0;
};
const groupDigits = (s: string) => {
  const d = s.replace(/\D/g, '');
  return d ? new Intl.NumberFormat('en-IN').format(Number(d)) : '';
};

export default function SetupGate() {
  const { ready } = useStore();
  // Wait for saved data so edit mode starts from the real plan.
  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  return <Setup />;
}

function Setup() {
  const { edit, jump } = useLocalSearchParams<{ edit?: string; jump?: Step }>();
  const isEdit = edit === '1';
  const { phone, profile, saveProfile } = useStore();

  const [step, setStep] = useState<Step>(jump && STEPS.includes(jump) ? jump : 'name');
  const [name, setName] = useState(profile?.name ?? '');
  const [income, setIncome] = useState(profile?.monthlyIncome ? groupDigits(String(profile.monthlyIncome)) : '');
  const [fixed, setFixed] = useState<FixedCost[]>(profile?.fixedCosts ?? []);
  const [savingsPct, setSavingsPct] = useState(profile?.savingsPct ?? 20);
  const [morning, setMorning] = useState<TimeOfDay>(profile?.morning ?? { hour: 8, minute: 0 });
  const [night, setNight] = useState<TimeOfDay>(profile?.night ?? { hour: 21, minute: 30 });
  const [notifOn, setNotifOn] = useState(profile?.notificationsOn ?? true);
  const [notifNote, setNotifNote] = useState('');
  const [bankOn, setBankOn] = useState(profile?.bankSyncOn ?? false);
  const [bankNote, setBankNote] = useState('');

  const plan = useMemo(() => makePlan({ monthlyIncome: num(income), fixedCosts: fixed, savingsPct }), [income, fixed, savingsPct]);
  const daily = plan.spendable / daysInMonth(new Date());
  const idx = STEPS.indexOf(step);

  const canNext =
    (step === 'name' && name.trim().length > 0) ||
    (step === 'income' && num(income) > 0) ||
    step === 'fixed' ||
    step === 'savings' ||
    step === 'bank' ||
    step === 'reminders' ||
    step === 'done';

  const finish = async () => {
    if (!phone) return router.replace('/welcome');
    const p: Profile = {
      phone,
      name: name.trim(),
      monthlyIncome: num(income),
      fixedCosts: fixed.filter((f) => f.label.trim() && f.amount > 0),
      savingsPct,
      morning,
      night,
      notificationsOn: notifOn,
      createdAt: profile?.createdAt ?? new Date().toISOString(),
      bankSyncOn: bankOn,
      autoBalance: profile?.autoBalance,
      balance: profile?.balance,
    };
    await saveProfile(p);
    if (bankOn) await setBackgroundSync(true);
    success();
    if (isEdit && router.canGoBack()) router.back();
    else router.replace('/today');
  };

  const connectBank = async () => {
    setBankNote('');
    const r = await requestSmsPermission();
    if (r === 'granted') {
      setBankOn(true);
      success();
      setStep(STEPS[idx + 1]);
    } else {
      setBankNote(r === 'blocked' ? 'SMS access is blocked. You can allow it later from the You tab.' : 'No problem. You can connect your bank any time from the You tab.');
    }
  };

  const next = async () => {
    if (!canNext) return;
    if (step === 'bank' && !bankOn && bankSyncSupport === 'ok') return connectBank();
    if (step === 'reminders' && notifOn) {
      const ok = await ensureNotificationSetup(true);
      if (!ok) {
        setNotifOn(false);
        setNotifNote('Notifications are blocked in your phone settings. You can turn them on later from the You tab.');
        return;
      }
    }
    if (isEdit && step !== 'done' && jump) return finish();
    if (step === 'done') return finish();
    setStep(STEPS[idx + 1]);
  };

  const back = () => {
    if (idx === 0 || (isEdit && jump)) return router.canGoBack() ? router.back() : null;
    setStep(STEPS[idx - 1]);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen
        footer={
          <Btn
            title={
              step === 'done'
                ? isEdit
                  ? 'Save changes'
                  : 'Start tracking'
                : step === 'bank' && !bankOn && bankSyncSupport === 'ok'
                  ? 'Connect my bank'
                  : isEdit && jump
                    ? 'Save'
                    : 'Continue'
            }
            icon={step === 'done' ? 'check' : step === 'bank' && !bankOn && bankSyncSupport === 'ok' ? 'bank' : undefined}
            onPress={next}
            disabled={!canNext}
          />
        }
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 24 }}>
          {idx > 0 || isEdit ? <IconButton name="back" onPress={back} label="Back" /> : <View style={{ width: 44, height: 44 }} />}
          {!(isEdit && jump) ? (
            <View style={{ flex: 1, flexDirection: 'row', gap: 6 }}>
              {STEPS.map((s, i) => (
                <View key={s} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= idx ? C.accent : C.card2 }} />
              ))}
            </View>
          ) : null}
        </View>

        {step === 'name' && (
          <View>
            <Text style={{ fontSize: 44 }}>👋</Text>
            <T w="x" size={30} style={{ marginTop: 10, letterSpacing: -0.6 }}>Hi! What should we call you?</T>
            <T size={15} color={C.sub} style={{ marginTop: 8, marginBottom: 24 }}>We'll use it in your morning and night updates.</T>
            <Field autoFocus value={name} onChangeText={setName} placeholder="Your name" autoCapitalize="words" returnKeyType="next" onSubmitEditing={next} />
          </View>
        )}

        {step === 'income' && (
          <View>
            <Text style={{ fontSize: 44 }}>💰</Text>
            <T w="x" size={30} style={{ marginTop: 10, letterSpacing: -0.6 }}>How much comes in each month?</T>
            <T size={15} color={C.sub} style={{ marginTop: 8, marginBottom: 28 }}>Salary, stipend, pocket money, all of it, after tax.</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: C.accent, paddingBottom: 6 }}>
              <T w="x" size={40} color={C.muted}>₹</T>
              <TextInput
                autoFocus
                value={income}
                onChangeText={(t) => setIncome(groupDigits(t))}
                keyboardType="number-pad"
                placeholder="50,000"
                placeholderTextColor={C.card3}
                selectionColor={C.accent}
                style={{ flex: 1, fontFamily: F.x, fontSize: 44, color: C.text, marginLeft: 8, paddingVertical: 4 }}
                accessibilityLabel="Monthly income in rupees"
              />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 20 }}>
              {[15000, 25000, 40000, 60000, 100000].map((v) => (
                <Chip key={v} label={money(v)} onPress={() => setIncome(groupDigits(String(v)))} active={num(income) === v} />
              ))}
            </View>
          </View>
        )}

        {step === 'fixed' && (
          <View>
            <Text style={{ fontSize: 44 }}>🧾</Text>
            <T w="x" size={30} style={{ marginTop: 10, letterSpacing: -0.6 }}>Any fixed monthly bills?</T>
            <T size={15} color={C.sub} style={{ marginTop: 8, marginBottom: 20 }}>
              Rent, EMIs, SIPs. These come out first, so your daily budget is only what's truly free to spend.
            </T>
            {fixed.map((f) => (
              <View key={f.id} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 10 }}>
                <TextInput
                  value={f.label}
                  onChangeText={(t) => setFixed((list) => list.map((x) => (x.id === f.id ? { ...x, label: t } : x)))}
                  placeholder="Bill name"
                  placeholderTextColor={C.muted}
                  style={inputStyle(1.4)}
                />
                <TextInput
                  value={f.amount ? groupDigits(String(f.amount)) : ''}
                  onChangeText={(t) => setFixed((list) => list.map((x) => (x.id === f.id ? { ...x, amount: num(t) } : x)))}
                  placeholder="₹ Amount"
                  keyboardType="number-pad"
                  placeholderTextColor={C.muted}
                  style={inputStyle(1)}
                />
                <IconButton name="x" label={`Remove ${f.label}`} onPress={() => setFixed((list) => list.filter((x) => x.id !== f.id))} color={C.muted} />
              </View>
            ))}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
              {FIXED_IDEAS.filter((i) => !fixed.some((f) => f.label === i)).map((i) => (
                <Chip key={i} label={`+ ${i}`} onPress={() => setFixed((l) => [...l, { id: newId(), label: i, amount: 0 }])} />
              ))}
              <Chip label="+ Other" onPress={() => setFixed((l) => [...l, { id: newId(), label: '', amount: 0 }])} />
            </View>
            {plan.fixedTotal > 0 ? (
              <T w="s" size={14} color={C.sub} style={{ marginTop: 20 }}>
                Fixed bills: {money(plan.fixedTotal)} a month
              </T>
            ) : null}
          </View>
        )}

        {step === 'savings' && (
          <View>
            <Text style={{ fontSize: 44 }}>🐷</Text>
            <T w="x" size={30} style={{ marginTop: 10, letterSpacing: -0.6 }}>How much do you want to save?</T>
            <T size={15} color={C.sub} style={{ marginTop: 8, marginBottom: 20 }}>We set this aside before working out your daily budget.</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {SAVE_OPTIONS.map((v) => (
                <Chip key={v} label={v === 0 ? 'Not now' : `${v}%`} active={savingsPct === v} onPress={() => setSavingsPct(v)} />
              ))}
            </View>
            <Card style={{ marginTop: 24, gap: 12 }}>
              <Row label="Monthly income" value={money(plan.income)} />
              <Row label="Fixed bills" value={`-${money(plan.fixedTotal)}`} />
              <Row label={`Savings (${savingsPct}%)`} value={`-${money(plan.savingsTarget)}`} color={C.good} />
              <View style={{ height: 1, backgroundColor: C.line }} />
              <Row label="Free to spend" value={money(plan.spendable)} bold />
              <Row label="That's about" value={`${money(daily)} / day`} bold color={C.accent} />
            </Card>
            {plan.spendable === 0 && plan.income > 0 ? (
              <T size={13} color={C.warn} style={{ marginTop: 12 }}>
                Bills and savings use up all your income. Lower the savings goal or check your bills.
              </T>
            ) : null}
          </View>
        )}

        {step === 'bank' && (
          <View>
            <Text style={{ fontSize: 44 }}>🏦</Text>
            <T w="x" size={30} style={{ marginTop: 10, letterSpacing: -0.6 }}>Connect your bank</T>
            <T size={15} color={C.sub} style={{ marginTop: 8, marginBottom: 20 }}>
              {bankOn ? "Connected. Your bank spends will be added automatically." : 'Track every spend without typing a thing.'}
            </T>
            <BankExplainer />
            {unsupportedText(bankSyncSupport) ? (
              <T size={13} color={C.warn} style={{ marginTop: 12 }}>{unsupportedText(bankSyncSupport)}</T>
            ) : null}
            {bankNote ? <T size={13} color={C.warn} style={{ marginTop: 12 }}>{bankNote}</T> : null}
            {!bankOn && bankSyncSupport === 'ok' ? (
              <Pressable onPress={() => setStep(STEPS[idx + 1])} style={{ alignSelf: 'center', padding: 14, marginTop: 6 }}>
                <T w="s" size={14} color={C.muted}>Skip for now</T>
              </Pressable>
            ) : null}
          </View>
        )}

        {step === 'reminders' && (
          <View>
            <Text style={{ fontSize: 44 }}>⏰</Text>
            <T w="x" size={30} style={{ marginTop: 10, letterSpacing: -0.6 }}>When should we check in?</T>
            <T size={15} color={C.sub} style={{ marginTop: 8, marginBottom: 20 }}>
              A morning note with today's budget, and a night recap of what's left, saved or overspent.
            </T>
            <View style={{ gap: 10 }}>
              <TimeStepper icon="sun" label="Morning budget" value={morning} onChange={setMorning} />
              <TimeStepper icon="moon" label="Night recap" value={night} onChange={setNight} />
            </View>
            <Pressable
              onPress={() => setNotifOn((v) => !v)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18, padding: 14, backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.line }}
            >
              <Icon name="bell" size={20} color={C.accent} />
              <T w="s" size={15} style={{ flex: 1 }}>Send me these notifications</T>
              <Switch value={notifOn} onValueChange={setNotifOn} trackColor={{ true: C.accent, false: C.card3 }} thumbColor="#fff" />
            </Pressable>
            {notifNote ? <T size={13} color={C.warn} style={{ marginTop: 10 }}>{notifNote}</T> : null}
          </View>
        )}

        {step === 'done' && (
          <View>
            <T w="x" size={30} style={{ letterSpacing: -0.6 }}>{isEdit ? 'Your new plan' : `You're all set, ${name.trim().split(' ')[0]} ✨`}</T>
            <T size={15} color={C.sub} style={{ marginTop: 8, marginBottom: 24 }}>Here's how your month looks.</T>
            <View style={{ borderRadius: 28, overflow: 'hidden', padding: 24 }}>
              <LinearGradient colors={GRAD.brandDeep} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', inset: 0 }} />
              <T w="s" size={14} color="rgba(255,255,255,0.85)">Your daily budget</T>
              <T w="x" size={52} color="#fff" style={{ letterSpacing: -1.5 }}>{money(daily)}</T>
              <T size={13} color="rgba(255,255,255,0.85)">
                {money(plan.spendable)} free to spend this month · {money(plan.savingsTarget)} saved
              </T>
            </View>
            <Card style={{ marginTop: 16, gap: 14 }}>
              <Tip emoji="📌" text="Your daily budget stays the same every day. What you don't spend is saved, it doesn't pile onto tomorrow." />
              <Tip emoji="⚖️" text="Went over? The next morning you choose whether to take it off that day's budget." />
              <Tip emoji="☀️" text={`Every morning at your set time you'll get today's budget.`} />
              <Tip emoji="🌙" text="Every night you'll see what's left, and whether you saved or went over." />
              <Tip emoji="🏦" text={bankOn ? 'Bank spends are added by themselves. Use + for cash.' : 'Connect your bank any time from the You tab to track spends automatically.'} />
            </Card>
          </View>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

function Row({ label, value, bold, color }: { label: string; value: string; bold?: boolean; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <T size={14} color={bold ? C.text : C.sub} w={bold ? 'b' : 'm'}>{label}</T>
      <T size={14} w={bold ? 'x' : 's'} color={color ?? C.text} tabular>{value}</T>
    </View>
  );
}

function Tip({ emoji, text }: { emoji: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <Text style={{ fontSize: 18 }}>{emoji}</Text>
      <T size={13} color={C.sub} style={{ flex: 1 }}>{text}</T>
    </View>
  );
}

const inputStyle = (flex: number) => ({
  flex,
  height: 48,
  backgroundColor: C.card,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: C.line,
  paddingHorizontal: 14,
  color: C.text,
  fontFamily: F.s,
  fontSize: 15,
});

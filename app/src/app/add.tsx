import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Btn, Chip, Field, IconButton, Screen, T, TopBar, success, tap, toast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useStore } from '@/lib/store';
import { CATEGORIES, getCategory, guessCategory } from '@/lib/categories';
import { summarizeMonth } from '@/lib/budget';
import { addDays, dayKey, isSameDay } from '@/lib/dates';
import { money, relativeDayLabel, time12 } from '@/lib/format';
import { currentPlace } from '@/lib/where';
import { C, F } from '@/lib/theme';
import type { CategoryId, PayMethod, Place } from '@/lib/types';

const METHODS: PayMethod[] = ['UPI', 'Card', 'Cash', 'NetBanking', 'Wallet'];

export default function AddExpense() {
  const params = useLocalSearchParams<{ id?: string; category?: CategoryId; amount?: string; merchant?: string; shared?: string; alt?: string }>();
  const shared = params.shared === '1';
  const { profile, expenses, now, addExpense, updateExpense, removeExpense, restoreExpense } = useStore();
  const existing = params.id ? expenses.find((e) => e.id === params.id) : undefined;

  const [amount, setAmount] = useState(existing ? String(existing.amount) : params.amount ?? '');
  const [category, setCategory] = useState<CategoryId | null>(existing?.category ?? params.category ?? null);
  const [pickedCategory, setPickedCategory] = useState(!!existing || !!params.category);
  const [merchant, setMerchant] = useState(existing?.merchant ?? params.merchant ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [place, setPlace] = useState<Place | undefined>(existing?.place);
  const [placeText, setPlaceText] = useState(existing?.place?.label ?? '');
  const [method, setMethod] = useState<PayMethod>(existing?.method ?? 'UPI');
  const [when, setWhen] = useState(() => (existing ? new Date(existing.spentAt) : new Date()));
  const [locBusy, setLocBusy] = useState(false);
  const [err, setErr] = useState('');
  const amountRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const value = parseFloat(amount) || 0;

  // How this spend lands on that day's budget.
  const impact = useMemo(() => {
    if (!profile) return null;
    const others = expenses.filter((e) => e.id !== existing?.id);
    const s = summarizeMonth(profile, others, when, now);
    const day = s.days[when.getDate() - 1];
    if (!day || day.status === 'before') return null;
    const left = day.budget - day.spent - value;
    return { budget: day.budget, left, isToday: isSameDay(when, now) };
  }, [profile, expenses, existing?.id, when, now, value]);

  // A shared receipt the bank SMS (or an app notification) already added.
  const alreadyTracked = useMemo(() => {
    if (!shared || !value) return undefined;
    return expenses.find(
      (e) => e.source !== 'manual' && Math.abs(e.amount - value) < 0.5 && Math.abs(new Date(e.spentAt).getTime() - when.getTime()) < 45 * 60_000,
    );
  }, [shared, value, expenses, when]);

  // Smart category from merchant / note until the user picks one.
  const autoCat = !pickedCategory ? guessCategory(merchant, note) : null;
  const effectiveCat: CategoryId = category && pickedCategory ? category : autoCat ?? category ?? 'other';

  const setAmountSafe = (t: string) => {
    let c = t.replace(/[^\d.]/g, '');
    const parts = c.split('.');
    if (parts.length > 2) c = `${parts[0]}.${parts.slice(1).join('')}`;
    const [i, d] = c.split('.');
    c = d !== undefined ? `${i.slice(0, 8)}.${d.slice(0, 2)}` : i.slice(0, 8);
    setErr('');
    setAmount(c);
  };

  const useLocation = async () => {
    setLocBusy(true);
    const r = await currentPlace();
    setLocBusy(false);
    if (r.place) {
      setPlace(r.place);
      setPlaceText(r.place.label);
    } else toast(r.error ?? 'Location unavailable');
  };

  const save = async () => {
    if (value <= 0) {
      setErr('Enter how much you spent.');
      amountRef.current?.focus();
      return;
    }
    const finalPlace: Place | undefined = placeText.trim()
      ? { ...(place && place.label === placeText.trim() ? place : {}), label: placeText.trim() }
      : undefined;
    const data = {
      amount: Math.round(value * 100) / 100,
      category: effectiveCat,
      merchant: merchant.trim(),
      note: note.trim(),
      place: finalPlace,
      method,
      spentAt: when.toISOString(),
      // A shared receipt counts as a tracked payment, so the bank SMS for it isn't added again.
      source: existing?.source ?? (shared ? ('pay' as const) : ('manual' as const)),
      ...(shared && !existing ? { smsKey: `share:${Date.now()}` } : {}),
    };
    if (existing) await updateExpense({ ...existing, ...data });
    else await addExpense(data);
    success();
    router.back();
    if (!existing && impact && impact.isToday) {
      setTimeout(
        () => toast(impact.left >= 0 ? `Added. ${money(impact.left)} left today ✨` : `Added. You're ${money(-impact.left)} over today`),
        250,
      );
    }
  };

  const del = () => {
    if (!existing) return;
    Alert.alert('Delete this expense?', `${money(existing.amount)} · ${existing.merchant || getCategory(existing.category).label}`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const gone = await removeExpense(existing.id);
          router.back();
          if (gone) setTimeout(() => toast('Expense deleted', { label: 'Undo', run: () => restoreExpense(gone) }), 250);
        },
      },
    ]);
  };

  const shiftDay = (n: number) => {
    const next = addDays(when, n);
    if (next > now) return;
    if (isSameDay(next, now)) setWhen(new Date(now));
    else {
      next.setHours(when.getHours(), when.getMinutes());
      setWhen(next);
    }
    tap();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen footer={<Btn title={existing ? 'Save changes' : 'Add expense'} icon="check" onPress={save} disabled={value <= 0} />}>
        <TopBar
          title={existing ? 'Edit expense' : 'New expense'}
          right={existing ? <IconButton name="trash" label="Delete expense" onPress={del} color={C.bad} /> : null}
        />

        {/* Amount */}
        <Pressable onPress={() => amountRef.current?.focus()} style={{ alignItems: 'center', paddingVertical: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <T w="x" size={34} color={C.muted} style={{ marginRight: 4 }}>₹</T>
            <TextInput
              ref={amountRef}
              value={amount}
              onChangeText={setAmountSafe}
              autoFocus={!existing}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={C.card3}
              selectionColor={C.accent}
              style={[
                { fontFamily: F.x, fontSize: 56, color: C.text, width: Math.max(44, (amount.length || 1) * 34 + 16), textAlign: 'center', padding: 0, letterSpacing: -1.5 },
                Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
              ]}
              accessibilityLabel="Amount in rupees"
            />
          </View>
          {impact && value > 0 ? (
            <View style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, backgroundColor: impact.left >= 0 ? C.goodSoft : C.badSoft }}>
              <Icon name={impact.left >= 0 ? 'check' : 'zap'} size={13} color={impact.left >= 0 ? C.good : C.bad} stroke={2.6} />
              <T w="s" size={12} color={impact.left >= 0 ? C.good : C.bad}>
                {impact.left >= 0
                  ? `Leaves ${money(impact.left)} of ${impact.isToday ? "today's" : "that day's"} ${money(impact.budget)}`
                  : `${money(-impact.left)} over ${impact.isToday ? "today's" : "that day's"} budget`}
              </T>
            </View>
          ) : impact ? (
            <T size={12} color={C.muted} style={{ marginTop: 8 }}>
              {money(Math.max(0, impact.left))} left {impact.isToday ? 'today' : 'that day'}
            </T>
          ) : null}
          {err ? <T size={13} color={C.bad} style={{ marginTop: 6 }}>{err}</T> : null}
        </Pressable>

        {/* Category */}
        <Label text="Category" extra={autoCat && !pickedCategory ? `Auto: ${getCategory(autoCat).label}` : undefined} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {CATEGORIES.map((c) => (
            <Chip
              key={c.id}
              label={c.label}
              emoji={c.emoji}
              color={c.color}
              active={effectiveCat === c.id && (pickedCategory || !!autoCat || category === c.id)}
              onPress={() => {
                setCategory(c.id);
                setPickedCategory(true);
              }}
            />
          ))}
        </View>

        {/* Who & what */}
        <View style={{ marginTop: 22 }}>
          <Field label="Paid to" value={merchant} onChangeText={setMerchant} placeholder="Zomato, chai stall, Uber…" autoCapitalize="words" />
          <Field label="Note" value={note} onChangeText={setNote} placeholder="What was it for?" />
        </View>

        {/* Where */}
        <Label text="Where" />
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Field
              value={placeText}
              onChangeText={(t) => {
                setPlaceText(t);
                if (!t) setPlace(undefined);
              }}
              placeholder="Area, mall, city…"
              left={<Icon name="pin" size={18} color={C.muted} />}
              style={{ marginBottom: 0 }}
            />
          </View>
          <Pressable
            onPress={useLocation}
            accessibilityLabel="Use my current location"
            style={({ pressed }) => ({ height: 54, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, opacity: pressed ? 0.7 : 1 })}
          >
            {locBusy ? <ActivityIndicator color={C.accent} /> : <Icon name="target" size={18} color={C.accent} />}
            <T w="b" size={13} color={C.accent}>Here</T>
          </Pressable>
        </View>

        {/* Method */}
        <Label text="Paid with" style={{ marginTop: 22 }} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {METHODS.map((m) => (
            <Chip key={m} label={m === 'NetBanking' ? 'Net banking' : m} emoji={{ UPI: '📲', Card: '💳', Cash: '💵', NetBanking: '🏦', Wallet: '👛' }[m]} active={method === m} onPress={() => setMethod(m)} />
          ))}
        </ScrollView>

        {/* When */}
        <Label text="When" style={{ marginTop: 22 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderRadius: 18, padding: 10, borderWidth: 1, borderColor: C.line }}>
          <IconButton name="chevronLeft" label="Previous day" onPress={() => shiftDay(-1)} bg={C.card2} />
          <View style={{ flex: 1, alignItems: 'center' }}>
            <T w="b" size={15}>{relativeDayLabel(when, now)}</T>
            <T size={12} color={C.muted}>{time12(when)}</T>
          </View>
          <IconButton name="chevron" label="Next day" onPress={() => shiftDay(1)} bg={dayKey(when) === dayKey(now) ? C.bg2 : C.card2} color={dayKey(when) === dayKey(now) ? C.card3 : C.text} />
        </View>
        {alreadyTracked ? (
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 16, padding: 14, borderRadius: 16, backgroundColor: C.warnSoft, alignItems: 'center' }}>
            <Icon name="zap" size={16} color={C.warn} />
            <T size={13} color={C.text} style={{ flex: 1 }}>
              Looks already tracked: {money(alreadyTracked.amount)}{alreadyTracked.merchant ? ` at ${alreadyTracked.merchant}` : ''}, {time12(new Date(alreadyTracked.spentAt))}. Saving adds it again.
            </T>
          </View>
        ) : shared ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 16, alignItems: 'center' }}>
            <Text>📲</Text>
            <T size={12} color={C.muted}>Filled in from a shared receipt. Check it and save.</T>
          </View>
        ) : null}
        {shared && params.alt && amount !== params.alt ? (
          <Pressable onPress={() => setAmountSafe(params.alt!)} style={{ alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99, backgroundColor: C.card2 }}>
            <T w="s" size={12} color={C.accent}>Actually {money(Number(params.alt))}? Tap to use that</T>
          </Pressable>
        ) : null}
        {existing?.source === 'sms' ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 16, alignItems: 'center' }}>
            <Text>📩</Text>
            <T size={12} color={C.muted}>Added automatically from a bank SMS</T>
          </View>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

function Label({ text, extra, style }: { text: string; extra?: string; style?: object }) {
  return (
    <View style={[{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }, style]}>
      <T w="s" size={13} color={C.sub}>{text}</T>
      {extra ? <T w="s" size={12} color={C.accent}>✨ {extra}</T> : null}
    </View>
  );
}

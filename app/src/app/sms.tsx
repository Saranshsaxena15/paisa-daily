import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { Btn, Card, Empty, Screen, T, TopBar, success, tap, toast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useStore } from '@/lib/store';
import { parseManySms } from '@/lib/smsParser';
import { getCategory } from '@/lib/categories';
import { dayKey } from '@/lib/dates';
import { money, relativeDayLabel } from '@/lib/format';
import { C, F } from '@/lib/theme';

const SAMPLE = `Sent Rs.249.00 From HDFC Bank A/C *4321 To swiggy@icici On 31/10/26 Ref 512345678901

INR 1,299.00 spent on ICICI Bank Card XX9876 on 30-Oct-26 at AMAZON PAY INDIA. Avl Lmt: INR 45,000.00`;

export default function SmsImport() {
  const { expenses, addExpenses, now } = useStore();
  const [text, setText] = useState('');
  const [skip, setSkip] = useState<Record<number, boolean>>({});

  const parsed = useMemo(() => {
    const list = parseManySms(text, now);
    return list.map((p) => {
      const dup = expenses.some(
        (e) => Math.abs(e.amount - p.amount) < 0.01 && dayKey(new Date(e.spentAt)) === dayKey(p.spentAt) && (e.merchant || '').toLowerCase() === p.merchant.toLowerCase(),
      );
      return { ...p, dup };
    });
  }, [text, expenses, now]);

  const chosen = parsed.filter((p, i) => (skip[i] === undefined ? !p.dup : !skip[i]));
  const total = chosen.reduce((s, p) => s + p.amount, 0);

  const paste = async () => {
    const t = await Clipboard.getStringAsync();
    if (!t.trim()) return toast('Clipboard is empty. Copy a bank SMS first.');
    setSkip({});
    setText(t);
  };

  const importAll = async () => {
    const n = await addExpenses(
      chosen.map((p) => ({
        amount: p.amount,
        category: p.category,
        merchant: p.merchant,
        note: p.account ? `A/c ••${p.account}` : '',
        method: p.method,
        spentAt: p.spentAt.toISOString(),
        source: 'sms' as const,
      })),
    );
    success();
    router.back();
    setTimeout(() => toast(`Added ${n} ${n === 1 ? 'expense' : 'expenses'} from SMS`), 250);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen
        footer={
          <Btn
            title={chosen.length ? `Add ${chosen.length} · ${money(total)}` : 'Nothing to add yet'}
            icon="check"
            onPress={importAll}
            disabled={!chosen.length}
          />
        }
      >
        <TopBar title="Add from bank SMS" />
        <T size={14} color={C.sub} style={{ marginBottom: 16 }}>
          Copy debit messages from your bank or UPI app and paste them here. We pick out the amount, who you paid, the card or UPI, and the date. Credits and OTPs are skipped.
        </T>

        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
          <Pressable onPress={paste} style={({ pressed }) => [pill, { backgroundColor: C.accentSoft, opacity: pressed ? 0.7 : 1 }]}>
            <Icon name="message" size={16} color={C.accent} />
            <T w="b" size={13} color={C.accent}>Paste from clipboard</T>
          </Pressable>
          {!text ? (
            <Pressable onPress={() => setText(SAMPLE)} style={({ pressed }) => [pill, { backgroundColor: C.card, opacity: pressed ? 0.7 : 1 }]}>
              <T w="s" size={13} color={C.sub}>Try a sample</T>
            </Pressable>
          ) : (
            <Pressable onPress={() => { setText(''); setSkip({}); }} style={({ pressed }) => [pill, { backgroundColor: C.card, opacity: pressed ? 0.7 : 1 }]}>
              <T w="s" size={13} color={C.sub}>Clear</T>
            </Pressable>
          )}
        </View>

        <TextInput
          value={text}
          onChangeText={(t) => {
            setText(t);
            setSkip({});
          }}
          multiline
          placeholder="Paste one or more messages…"
          placeholderTextColor={C.muted}
          selectionColor={C.accent}
          style={{
            minHeight: 120,
            maxHeight: 220,
            backgroundColor: C.card,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: C.line,
            padding: 16,
            color: C.text,
            fontFamily: F.m,
            fontSize: 13,
            textAlignVertical: 'top',
          }}
        />

        {text.trim() ? (
          <View style={{ marginTop: 20 }}>
            <T w="b" size={16} style={{ marginBottom: 10 }}>
              {parsed.length ? `Found ${parsed.length} ${parsed.length === 1 ? 'spend' : 'spends'}` : 'No spends found'}
            </T>
            {parsed.length ? (
              <View style={{ gap: 10 }}>
                {parsed.map((p, i) => {
                  const c = getCategory(p.category);
                  const on = skip[i] === undefined ? !p.dup : !skip[i];
                  return (
                    <Pressable
                      key={i}
                      onPress={() => {
                        tap();
                        setSkip((s) => ({ ...s, [i]: on }));
                      }}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                    >
                      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, opacity: on ? 1 : 0.5, borderColor: on ? 'rgba(167,139,250,0.35)' : C.line }}>
                        <View style={{ width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: on ? C.accent : C.muted, backgroundColor: on ? C.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                          {on ? <Icon name="check" size={14} color="#fff" stroke={3} /> : null}
                        </View>
                        <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: `${c.color}24`, alignItems: 'center', justifyContent: 'center' }}>
                          <Text style={{ fontSize: 19 }}>{c.emoji}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <T w="s" size={14} lines={1}>{p.merchant || c.label}</T>
                          <T size={12} color={C.muted} lines={1}>
                            {relativeDayLabel(p.spentAt, now)} · {p.method}
                            {p.account ? ` · ••${p.account}` : ''}
                          </T>
                          {p.dup ? <T size={11} w="s" color={C.warn}>Looks already added. Tap to add anyway</T> : null}
                        </View>
                        <T w="b" size={15} tabular>{money(p.amount, { decimals: true })}</T>
                      </Card>
                    </Pressable>
                  );
                })}
                <T size={12} color={C.muted}>You can change the category or add a place after importing, by tapping the expense.</T>
              </View>
            ) : (
              <Empty emoji="🤔" title="Couldn't read a debit here" body="Make sure it's a debit message with an amount like Rs.250 or INR 1,200." />
            )}
          </View>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const pill = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingHorizontal: 14, height: 40, borderRadius: 99 };

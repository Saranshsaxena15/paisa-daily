import React, { useMemo, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { Btn, Card, Chip, Field, Screen, T, TopBar, success, tap, toast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useStore } from '@/lib/store';
import { CATEGORIES, getCategory, guessCategory } from '@/lib/categories';
import { summarizeMonth } from '@/lib/budget';
import { money } from '@/lib/format';
import { canPayHere, payWithUpi } from '@/lib/bankSync';
import { buildUpiUri, isVpa, parseUpiQr, payeeLabel, readUpiResponse, type UpiPayee } from '@/lib/upi';
import { C, F } from '@/lib/theme';
import type { CategoryId } from '@/lib/types';

export default function ScanAndPay() {
  const [payee, setPayee] = useState<UpiPayee | null>(null);
  if (!canPayHere) return <NotHere />;
  return payee ? <Details payee={payee} onRescan={() => setPayee(null)} /> : <Scan onPayee={setPayee} />;
}

function NotHere() {
  return (
    <Screen>
      <TopBar title="Scan & Pay" />
      <Card style={{ gap: 10 }}>
        <T w="b" size={16}>Works in the installed Android app</T>
        <T size={14} color={C.sub}>Scan & Pay opens your UPI app to pay, which isn't possible in Expo Go, on iPhone or in a browser.</T>
      </Card>
    </Screen>
  );
}

/* ---------- Step 1: scan a UPI QR, or type a UPI ID ---------- */

function Scan({ onPayee }: { onPayee: (p: UpiPayee) => void }) {
  const [perm, requestPerm] = useCameraPermissions();
  const [vpa, setVpa] = useState('');
  const [hint, setHint] = useState('');
  const handled = useRef(false);

  const onScan = (data: string) => {
    if (handled.current) return;
    const p = parseUpiQr(data);
    if (!p) {
      setHint("That's not a UPI payment QR. Try the shop's GPay, PhonePe, Paytm or BHIM QR.");
      return;
    }
    handled.current = true;
    tap();
    onPayee(p);
  };

  const useVpa = () => {
    const v = vpa.trim();
    if (!isVpa(v)) return setHint('Enter a UPI ID like name@okicici.');
    onPayee({ vpa: v, name: '', note: '', params: {} });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <TopBar title="Scan & Pay" />
        <T size={14} color={C.sub} style={{ marginBottom: 14 }}>
          Scan any UPI QR. You pay in your usual UPI app, and the spend is tracked here the moment it goes through.
        </T>
        <View style={{ height: 340, borderRadius: 28, overflow: 'hidden', backgroundColor: C.card, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
          {perm?.granted ? (
            <>
              <CameraView
                style={{ position: 'absolute', inset: 0 }}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={(r) => onScan(r.data)}
              />
              <View pointerEvents="none" style={{ width: 220, height: 220, borderRadius: 28, borderWidth: 3, borderColor: 'rgba(255,255,255,0.85)' }} />
            </>
          ) : (
            <View style={{ alignItems: 'center', padding: 24, gap: 12 }}>
              <Icon name="target" size={34} color={C.accent} />
              <T w="b" size={16} center>Allow the camera to scan QR codes</T>
              <Btn
                title={perm && !perm.canAskAgain ? 'Open settings' : 'Allow camera'}
                kind="soft"
                onPress={() => (perm && !perm.canAskAgain ? Linking.openSettings() : requestPerm())}
              />
            </View>
          )}
        </View>
        {hint ? <T size={13} color={C.warn} style={{ marginTop: 12 }}>{hint}</T> : null}

        <T w="b" size={15} style={{ marginTop: 24, marginBottom: 10 }}>Or pay a UPI ID</T>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field value={vpa} onChangeText={(t) => { setVpa(t); setHint(''); }} placeholder="name@okicici" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" onSubmitEditing={useVpa} />
          </View>
          <Pressable
            onPress={useVpa}
            accessibilityLabel="Continue with this UPI ID"
            style={({ pressed }) => ({ width: 56, borderRadius: 18, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
          >
            <Icon name="chevron" size={20} color={C.accent} />
          </Pressable>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

/* ---------- Step 2: amount, category, pay ---------- */

function Details({ payee, onRescan }: { payee: UpiPayee; onRescan: () => void }) {
  const { profile, expenses, now, addExpense } = useStore();
  const fixed = payee.amount !== undefined;
  const [amount, setAmount] = useState(fixed ? String(payee.amount) : '');
  const [category, setCategory] = useState<CategoryId | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const name = payeeLabel(payee);
  const value = parseFloat(amount) || 0;
  const cat: CategoryId = category ?? guessCategory(name, `${payee.note} ${note}`) ?? 'other';

  const left = useMemo(() => {
    if (!profile) return null;
    const s = summarizeMonth(profile, expenses, now, now);
    return s.todayLeft - value;
  }, [profile, expenses, now, value]);

  const record = async (txnId: string | undefined, ref: string) => {
    await addExpense({
      amount: Math.round(value * 100) / 100,
      category: cat,
      merchant: name,
      note: note.trim(),
      method: 'UPI',
      spentAt: new Date().toISOString(),
      source: 'pay',
      smsKey: `pay:${txnId || ref}`,
    });
    success();
    router.back();
    setTimeout(() => toast(left !== null && left >= 0 ? `Paid and tracked. ${money(left)} left today ✨` : 'Paid and tracked'), 250);
  };

  const pay = async () => {
    if (value <= 0) return toast('Enter the amount first');
    const ref = `PD${Date.now().toString(36).toUpperCase()}`;
    const uri = buildUpiUri(payee, value, note.trim(), ref);
    setBusy(true);
    try {
      const r = await payWithUpi(uri);
      const { outcome, txnId } = readUpiResponse(r.response, r.resultCode);
      if (outcome === 'success') return await record(txnId, ref);
      if (outcome === 'failed') {
        toast("Payment didn't go through. Nothing was added.");
        return;
      }
      // Some UPI apps don't say how it went. Ask, so the record is right.
      Alert.alert('Did the payment go through?', `${money(value, { decimals: true })} to ${name}`, [
        { text: 'No', style: 'cancel', onPress: () => toast('Okay, nothing was added') },
        { text: 'Yes, it did', onPress: () => record(txnId, ref) },
      ]);
    } catch (e) {
      toast(e instanceof Error && /UPI/.test(e.message) ? 'No UPI app found on this phone' : "Couldn't open a UPI app");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen footer={<Btn title={value > 0 ? `Pay ${money(value, { decimals: value % 1 !== 0 })}` : 'Enter amount'} icon="zap" loading={busy} disabled={value <= 0} onPress={pay} />}>
        <TopBar title="Scan & Pay" />
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: `${getCategory(cat).color}24`, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 22 }}>{getCategory(cat).emoji}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <T w="b" size={16} lines={1}>{name}</T>
            <T size={12} color={C.muted} lines={1}>{payee.vpa}{payee.mc && payee.mc !== '0000' ? ' · registered shop' : ''}</T>
          </View>
          <Pressable onPress={onRescan} hitSlop={10}>
            <T w="s" size={13} color={C.accent}>Change</T>
          </Pressable>
        </Card>

        <View style={{ alignItems: 'center', marginTop: 28 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <T w="x" size={44} color={C.muted}>₹</T>
            <TextInput
              autoFocus={!fixed}
              editable={!fixed}
              value={amount}
              onChangeText={(t) => setAmount(t.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').replace(/(\.\d{2}).+/, '$1').slice(0, 9))}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={C.card3}
              selectionColor={C.accent}
              style={{ fontFamily: F.x, fontSize: 56, color: C.text, minWidth: 60, textAlign: 'center', padding: 0 }}
              accessibilityLabel="Amount in rupees"
            />
          </View>
          {fixed ? <T size={12} color={C.muted}>Amount set by the shop's QR</T> : null}
          {left !== null && value > 0 ? (
            <T w="s" size={13} color={left >= 0 ? C.good : C.bad} style={{ marginTop: 6 }}>
              {left >= 0 ? `Leaves ${money(left)} of today's budget` : `${money(-left)} over today's budget`}
            </T>
          ) : null}
        </View>

        <T w="b" size={15} style={{ marginTop: 24, marginBottom: 10 }}>Category</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {CATEGORIES.map((c) => (
            <Chip key={c.id} label={c.label} emoji={c.emoji} active={cat === c.id} onPress={() => setCategory(c.id)} />
          ))}
        </ScrollView>

        <View style={{ marginTop: 18 }}>
          <Field value={note} onChangeText={setNote} placeholder="Note (optional), like lunch with team" />
        </View>
        <T size={12} color={C.muted} style={{ marginTop: 12 }}>
          You'll pick your UPI app and enter your PIN there, as usual. Paisa Daily never sees your PIN.
        </T>
      </Screen>
    </KeyboardAvoidingView>
  );
}

import React, { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Btn, Card, Screen, T, TopBar, success, toast } from '@/components/ui';
import { BankExplainer, unsupportedText } from '@/components/BankExplainer';
import { openAppAccessSettings, openScreenAccessSettings } from '@/lib/bankSync';
import { Icon } from '@/components/Icon';
import { useStore } from '@/lib/store';
import { agoLabel, money } from '@/lib/format';
import { C } from '@/lib/theme';

export default function BankScreen() {
  const { bank, connectBank, disconnectBank, syncNow, rescanBank, expenses, now } = useStore();
  const [busy, setBusy] = useState(false);
  const blocked = unsupportedText(bank.support);
  const lost = bank.on && !bank.permission;

  const fromBank = expenses.filter((e) => e.source === 'sms' || e.source === 'app' || (e.source === 'pay' && e.note.startsWith('via ')));
  const monthFromBank = fromBank.filter((e) => {
    const d = new Date(e.spentAt);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });

  const connect = async () => {
    setBusy(true);
    const r = await connectBank();
    setBusy(false);
    if (r === 'connected') {
      success();
      toast('Bank connected. Reading this month’s bank SMS…');
    } else if (r === 'blocked') {
      Alert.alert('SMS access is off', 'Open settings, tap Permissions, then SMS, and choose Allow.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open settings', onPress: () => Linking.openSettings() },
      ]);
    } else if (r === 'denied') {
      toast('Bank sync needs SMS access to work');
    }
  };

  const sync = async () => {
    const n = await syncNow();
    if (n === 0) toast('All caught up. No new bank spends.');
  };

  const rescan = () =>
    Alert.alert(
      'Re-scan this month?',
      "Removes every spend added from bank SMS or payment apps, then reads this month's messages again. Spends you added yourself stay. Category or note changes on auto-added spends will be lost.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Re-scan',
          onPress: async () => {
            const n = await rescanBank();
            toast(`Re-scanned. ${n} ${n === 1 ? 'spend' : 'spends'} found this month.`);
          },
        },
      ],
    );

  const turnOff = () =>
    Alert.alert('Turn off bank sync?', 'Spends already added stay. New bank SMS will not be added.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Turn off', style: 'destructive', onPress: () => disconnectBank() },
    ]);

  return (
    <Screen
      footer={
        blocked ? (
          <Btn title="Paste a bank SMS instead" kind="soft" icon="message" onPress={() => router.replace('/sms')} />
        ) : !bank.on || lost ? (
          <Btn title={lost ? 'Allow SMS access again' : 'Connect my bank'} icon="bank" loading={busy} onPress={connect} />
        ) : (
          <Btn title="Done" onPress={() => router.back()} />
        )
      }
    >
      <TopBar title="Bank sync" />

      {bank.on && !lost ? (
        <Card glow style={{ gap: 14, marginBottom: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 15, backgroundColor: C.goodSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="bank" size={22} color={C.good} />
            </View>
            <View style={{ flex: 1 }}>
              <T w="x" size={17}>Connected</T>
              <T size={13} color={C.sub}>{bank.running ? 'Syncing now…' : `Last synced ${agoLabel(bank.lastRunAt)}`}</T>
            </View>
            <Pressable
              onPress={sync}
              disabled={bank.running}
              accessibilityLabel="Sync now"
              style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 15, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
            >
              {bank.running ? <ActivityIndicator color={C.accent} /> : <Icon name="refresh" size={19} color={C.accent} />}
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Stat label="Added this month" value={`${monthFromBank.length}`} />
            <Stat label="Amount" value={money(monthFromBank.reduce((t, e) => t + e.amount, 0))} />
          </View>
          <T size={12} color={C.muted}>
            New spends appear a moment after you pay while the app is open. When it's closed, Android checks about every 15 to 30 minutes, and everything catches up the moment you open the app.
          </T>
        </Card>
      ) : (
        <View style={{ alignItems: 'center', marginTop: 4, marginBottom: 20 }}>
          <View style={{ width: 72, height: 72, borderRadius: 24, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="bank" size={34} color={C.accent} />
          </View>
          <T w="x" size={24} center style={{ marginTop: 14, letterSpacing: -0.4 }}>
            {lost ? 'SMS access was turned off' : 'Track spends automatically'}
          </T>
          <T size={14} color={C.sub} center style={{ marginTop: 6 }}>
            {lost ? 'Allow it again so new bank spends keep coming in.' : 'Connect once. Every debit from your bank is added by itself.'}
          </T>
        </View>
      )}

      {blocked ? (
        <View style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: 18, backgroundColor: C.warnSoft, marginBottom: 16 }}>
          <Icon name="zap" size={18} color={C.warn} />
          <T size={13} color={C.text} style={{ flex: 1 }}>{blocked}</T>
        </View>
      ) : null}

      {bank.on && !lost ? (
        <Card style={{ gap: 12, marginBottom: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: bank.appAccess ? C.goodSoft : C.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="phone" size={19} color={bank.appAccess ? C.good : C.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <T w="b" size={15}>Payment apps {bank.appAccess ? '· On' : ''}</T>
              <T size={12} color={C.sub}>Google Pay, PhonePe, Paytm, BHIM and bank apps</T>
            </View>
          </View>
          <T size={13} color={C.sub}>
            Catches payments your bank never texts about: UPI Lite, Paytm Wallet, and banks that skip or delay SMS. If a payment shows up in both, it's counted once.
          </T>
          {!bank.appAccess ? (
            <Btn
              title="Turn on payment apps"
              kind="soft"
              icon="phone"
              onPress={() => {
                toast('Find Paisa Daily in the list and switch it on');
                openAppAccessSettings();
              }}
            />
          ) : null}
        </Card>
      ) : null}

      {bank.on && !lost ? (
        <Card style={{ gap: 12, marginBottom: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: bank.screenAccess ? C.goodSoft : C.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="check" size={19} color={bank.screenAccess ? C.good : C.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <T w="b" size={15}>Payment screens {bank.screenAccess ? '· On' : ''}</T>
              <T size={12} color={C.sub}>The surest way to catch every UPI payment</T>
            </View>
          </View>
          <T size={13} color={C.sub}>
            When Google Pay, PhonePe, Paytm or your bank app shows "Payment successful", Paisa Daily reads the amount and who you paid. It works even when no SMS or notification comes. It only looks inside those apps, never reads PINs or passwords, and nothing leaves your phone.
          </T>
          {!bank.screenAccess ? (
            <>
              <Btn
                title="Turn on payment screens"
                kind="soft"
                icon="check"
                onPress={() => {
                  toast('Tap Paisa Daily payment tracking, then switch it on');
                  openScreenAccessSettings();
                }}
              />
              <T size={12} color={C.muted}>
                Switch greyed out, or "Restricted setting"? Open Settings, Apps, Paisa Daily, tap ⋮ at the top right, choose "Allow restricted settings", then try again. Android asks this for apps not installed from the Play Store. The same fix works for Payment apps.
              </T>
              <Pressable onPress={() => Linking.openSettings()} style={{ alignSelf: 'flex-start' }}>
                <T w="s" size={13} color={C.accent}>Open Paisa Daily's App info</T>
              </Pressable>
            </>
          ) : null}
        </Card>
      ) : null}

      <BankExplainer />

      <T size={12} color={C.muted} style={{ marginTop: 14 }}>
        Transfers to your own accounts or a card bill payment count as spends too. Tap one and delete it, and it won't come back.
      </T>

      {bank.on && !lost ? (
        <Pressable onPress={rescan} style={({ pressed }) => ({ alignSelf: 'center', padding: 14, marginTop: 8, opacity: pressed ? 0.6 : 1 })}>
          <T w="s" size={14} color={C.accent}>Spends look wrong? Re-scan this month</T>
        </Pressable>
      ) : null}

      {bank.on && !lost ? (
        <Pressable onPress={turnOff} style={({ pressed }) => ({ alignSelf: 'center', padding: 14, marginTop: 8, opacity: pressed ? 0.6 : 1 })}>
          <T w="s" size={14} color={C.bad}>Turn off bank sync</T>
        </Pressable>
      ) : null}
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: C.card2, borderRadius: 16, padding: 12 }}>
      <T w="x" size={18} tabular>{value}</T>
      <T size={12} color={C.muted}>{label}</T>
    </View>
  );
}

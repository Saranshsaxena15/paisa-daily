import React from 'react';
import { Text, View } from 'react-native';
import { Card, T } from './ui';
import { C } from '@/lib/theme';
import type { BankSyncSupport } from '@/lib/bankSync';

const POINTS: [string, string, string][] = [
  ['🏦', 'Every bank, no login', 'Your bank already texts you for every UPI, card, net banking and ATM debit. Paisa Daily reads those texts, so it works with HDFC, ICICI, SBI, Axis, Kotak and the rest.'],
  ['⚡', 'Hands-free', 'Each spend shows up a moment after you pay: amount, who you paid, UPI or card, and the time. Nothing to type or paste.'],
  ['🔒', 'Stays on your phone', 'Messages are read on this phone and never uploaded. Only debits from bank senders are used. Chats, OTPs and credits are ignored.'],
];

export function BankExplainer() {
  return (
    <Card style={{ gap: 16 }}>
      {POINTS.map(([emoji, title, body]) => (
        <View key={title} style={{ flexDirection: 'row', gap: 12 }}>
          <Text style={{ fontSize: 20 }}>{emoji}</Text>
          <View style={{ flex: 1 }}>
            <T w="b" size={14}>{title}</T>
            <T size={13} color={C.sub} style={{ marginTop: 2 }}>{body}</T>
          </View>
        </View>
      ))}
    </Card>
  );
}

/** Why bank sync can't run here, or null when it can. */
export function unsupportedText(support: BankSyncSupport): string | null {
  if (support === 'android-only') return "Bank sync works only in the Android app, because iPhones and browsers don't let apps read SMS. You can still add spends by hand.";
  if (support === 'needs-app')
    return "You're running Paisa Daily inside Expo Go, which can't read SMS. Install the Paisa Daily app (see the readme) and bank sync turns on with one tap.";
  return null;
}

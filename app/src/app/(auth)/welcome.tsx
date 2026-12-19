import React from 'react';
import { Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Btn, Screen, T } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { C, GRAD } from '@/lib/theme';

const FEATURES = [
  { emoji: '☀️', title: 'A fresh budget every morning', body: 'Your income, split into what you can spend today.' },
  { emoji: '🌙', title: 'A night recap', body: 'Saved or over? You will know before bed.' },
  { emoji: '📍', title: 'What and where', body: 'Every spend tagged by category and place.' },
];

export default function Welcome() {
  return (
    <Screen
      scroll={false}
      footer={
        <View style={{ gap: 12 }}>
          <Btn title="Get started" icon="phone" onPress={() => router.push('/phone')} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Icon name="shield" size={14} color={C.muted} />
            <T size={12} color={C.muted}>Your money data stays on your phone</T>
          </View>
        </View>
      }
    >
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <View style={{ alignItems: 'center', marginBottom: 36 }}>
          <View style={{ width: 120, height: 120, borderRadius: 40, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-8deg' }] }}>
            <LinearGradient colors={GRAD.brandDeep} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', inset: 0 }} />
            <Text style={{ fontSize: 58, transform: [{ rotate: '8deg' }] }}>🪙</Text>
          </View>
          <T w="x" size={36} center style={{ marginTop: 28, letterSpacing: -1 }}>Paisa Daily</T>
          <T size={16} color={C.sub} center style={{ marginTop: 8, maxWidth: 290 }}>
            Know exactly what you can spend today, and keep the rest.
          </T>
        </View>
        <View style={{ gap: 12 }}>
          {FEATURES.map((f) => (
            <View key={f.title} style={{ flexDirection: 'row', gap: 14, alignItems: 'center', backgroundColor: C.card, borderRadius: 20, padding: 14, borderWidth: 1, borderColor: C.line }}>
              <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 22 }}>{f.emoji}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <T w="b" size={15}>{f.title}</T>
                <T size={13} color={C.muted}>{f.body}</T>
              </View>
            </View>
          ))}
        </View>
      </View>
    </Screen>
  );
}

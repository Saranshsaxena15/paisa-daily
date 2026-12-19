import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { Expense } from '@/lib/types';
import { getCategory } from '@/lib/categories';
import { money, time12 } from '@/lib/format';
import { C } from '@/lib/theme';
import { T, tap } from './ui';
import { Icon } from './Icon';

export function ExpenseRow({ e, showDate }: { e: Expense; showDate?: boolean }) {
  const c = getCategory(e.category);
  const when = new Date(e.spentAt);
  const title = e.merchant || e.note || c.label;
  const bits = [c.label, e.place?.label, showDate ? when.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : time12(when)].filter(Boolean);
  return (
    <Pressable
      onPress={() => {
        tap();
        router.push({ pathname: '/add', params: { id: e.id } });
      }}
      accessibilityLabel={`${title}, ${money(e.amount)}, ${c.label}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: `${c.color}24`, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 21 }}>{c.emoji}</Text>
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <T w="s" size={15} lines={1}>{title}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {e.place?.label ? <Icon name="pin" size={11} color={C.muted} /> : null}
          <T size={12} color={C.muted} lines={1} style={{ flexShrink: 1 }}>{bits.join(' · ')}</T>
        </View>
        {e.merchant && e.note ? <T size={12} color={C.sub} lines={1}>“{e.note}”</T> : null}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 3 }}>
        <T w="b" size={15} tabular>-{money(e.amount, { decimals: true })}</T>
        <T size={11} color={C.muted}>{e.source === 'sms' ? `${e.method} · Bank` : e.source === 'app' ? `${e.method} · ${e.note.replace(/^via /, '') || 'App'}` : e.source === 'pay' ? `${e.method} · ${e.note.startsWith('via ') ? e.note.slice(4) : 'Scan & Pay'}` : e.method}</T>
      </View>
    </Pressable>
  );
}

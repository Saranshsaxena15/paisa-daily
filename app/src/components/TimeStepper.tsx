import React from 'react';
import { Pressable, View } from 'react-native';
import type { TimeOfDay } from '@/lib/types';
import { timeOfDayLabel } from '@/lib/format';
import { C } from '@/lib/theme';
import { Icon, IconName } from './Icon';
import { T, tap } from './ui';

/** Pick a time in 15-minute steps without a native picker. */
export function TimeStepper({ icon, label, value, onChange }: { icon: IconName; label: string; value: TimeOfDay; onChange: (t: TimeOfDay) => void }) {
  const shift = (mins: number) => {
    tap();
    const total = (((value.hour * 60 + value.minute + mins) % 1440) + 1440) % 1440;
    onChange({ hour: Math.floor(total / 60), minute: total % 60 });
  };
  const Step = ({ d, name }: { d: number; name: IconName }) => (
    <Pressable
      onPress={() => shift(d)}
      onLongPress={() => shift(d * 4)}
      hitSlop={6}
      accessibilityLabel={d > 0 ? `Later ${label}` : `Earlier ${label}`}
      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 12, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
    >
      <Icon name={name} size={18} color={C.text} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 18, padding: 12, borderWidth: 1, borderColor: C.line }}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={19} color={C.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <T size={12} color={C.muted}>{label}</T>
        <T w="b" size={17} tabular>{timeOfDayLabel(value)}</T>
      </View>
      <Step d={-15} name="chevronLeft" />
      <Step d={15} name="chevron" />
    </View>
  );
}

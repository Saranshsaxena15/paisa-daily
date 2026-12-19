import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { C, GRAD } from '@/lib/theme';
import { Icon, IconName } from './Icon';
import { T, thud, tap } from './ui';

const ICONS: Record<string, { icon: IconName; label: string }> = {
  today: { icon: 'home', label: 'Today' },
  history: { icon: 'calendar', label: 'History' },
  insights: { icon: 'chart', label: 'Insights' },
  profile: { icon: 'user', label: 'You' },
};

export function TabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const routes = state.routes.filter((r) => ICONS[r.name]);
  const half = Math.ceil(routes.length / 2);
  const item = (r: (typeof routes)[number]) => {
    const meta = ICONS[r.name];
    const focused = state.routes[state.index]?.key === r.key;
    return (
      <Pressable
        key={r.key}
        onPress={() => {
          tap();
          navigateToTab(r.key);
        }}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={meta.label}
        style={st.item}
      >
        <Icon name={meta.icon} size={22} color={focused ? C.text : C.muted} stroke={focused ? 2.3 : 2} />
        <T w={focused ? 'b' : 's'} size={10.5} color={focused ? C.text : C.muted}>{meta.label}</T>
        <View style={[st.dot, { opacity: focused ? 1 : 0 }]} />
      </Pressable>
    );
  };
  return (
    <View pointerEvents="box-none" style={[st.wrap, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={st.bar}>
        <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(23,21,39,0.82)' }]} />
        {routes.slice(0, half).map(item)}
        <View style={{ width: 68 }} />
        {routes.slice(half).map(item)}
      </View>
      <Pressable
        onPress={() => {
          thud();
          router.push('/add');
        }}
        accessibilityRole="button"
        accessibilityLabel="Add an expense"
        style={({ pressed }) => [st.fab, { bottom: Math.max(insets.bottom, 12) + 22, transform: [{ scale: pressed ? 0.94 : 1 }] }]}
      >
        <LinearGradient colors={GRAD.brandDeep} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 24 }]} />
        <View style={{ zIndex: 1 }}>
          <Icon name="plus" size={30} color="#fff" stroke={2.6} />
        </View>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, alignItems: 'center' },
  bar: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    height: 70,
    borderRadius: 26,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: C.line2,
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, height: '100%' },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: C.accent, marginTop: 1 },
  fab: {
    position: 'absolute',
    width: 64,
    height: 64,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#DB2777',
    shadowOpacity: 0.5,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
});

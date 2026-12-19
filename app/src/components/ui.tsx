import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { C, F, GRAD, R } from '@/lib/theme';
import { Icon, IconName } from './Icon';

export const tap = () => Haptics.selectionAsync().catch(() => {});
export const thud = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
export const success = () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

/* ---------- Text ---------- */

type Weight = 'r' | 'm' | 's' | 'b' | 'x';
interface TProps {
  children?: React.ReactNode;
  w?: Weight;
  size?: number;
  color?: string;
  center?: boolean;
  style?: StyleProp<TextStyle>;
  lines?: number;
  tabular?: boolean;
}
export function T({ children, w = 'm', size = 15, color = C.text, center, style, lines, tabular }: TProps) {
  return (
    <Text
      numberOfLines={lines}
      allowFontScaling
      maxFontSizeMultiplier={1.3}
      style={[
        { fontFamily: F[w], fontSize: size, color, lineHeight: Math.round(size * 1.35) },
        center && { textAlign: 'center' },
        tabular && { fontVariant: ['tabular-nums'] },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/* ---------- Screen ---------- */

interface ScreenProps {
  children: React.ReactNode;
  scroll?: boolean;
  /** Leave room for the floating tab bar. */
  tabs?: boolean;
  style?: StyleProp<ViewStyle>;
  footer?: React.ReactNode;
}
export function Screen({ children, scroll = true, tabs, style, footer }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const pad = { paddingTop: insets.top + 8, paddingBottom: (tabs ? 120 : 32) + insets.bottom };
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <LinearGradient
        colors={['rgba(124,58,237,0.22)', 'rgba(219,39,119,0.06)', 'transparent']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.6, y: 0.55 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {scroll ? (
        <ScrollView
          contentContainerStyle={[{ paddingHorizontal: 20 }, pad, style]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1, paddingHorizontal: 20 }, pad, style]}>{children}</View>
      )}
      {footer ? <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 16, paddingTop: 8 }}>{footer}</View> : null}
    </View>
  );
}

export function TopBar({ title, right, onBack }: { title?: string; right?: React.ReactNode; onBack?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, minHeight: 44 }}>
      <IconButton name="back" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} label="Go back" />
      {title ? <T w="b" size={17}>{title}</T> : <View />}
      <View style={{ minWidth: 44, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}

export function IconButton({ name, onPress, label, color = C.text, bg = C.card }: { name: IconName; onPress: () => void; label: string; color?: string; bg?: string }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 14,
        backgroundColor: bg,
        borderWidth: 1,
        borderColor: C.line,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon name={name} size={20} color={color} />
    </Pressable>
  );
}

/* ---------- Surfaces ---------- */

export function Card({ children, style, glow }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; glow?: boolean }) {
  return (
    <View style={[s.card, glow && { borderColor: 'rgba(167,139,250,0.28)' }, style]}>
      {glow ? <LinearGradient colors={GRAD.card} style={[StyleSheet.absoluteFill, { borderRadius: R.lg }]} /> : null}
      {children}
    </View>
  );
}

export function Section({ title, action, onAction, children, style }: { title: string; action?: string; onAction?: () => void; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ marginTop: 26 }, style]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <T w="b" size={17}>{title}</T>
        {action ? (
          <Pressable onPress={onAction} hitSlop={10}>
            <T w="s" size={13} color={C.accent}>{action}</T>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/* ---------- Buttons ---------- */

interface BtnProps {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'soft' | 'ghost' | 'danger';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}
export function Btn({ title, onPress, kind = 'primary', icon, loading, disabled, style }: BtnProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  const fg = kind === 'primary' ? '#fff' : kind === 'danger' ? C.bad : kind === 'soft' ? C.accent : C.sub;
  const inner = (
    <View style={s.btnInner}>
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={19} color={fg} /> : null}
      {!loading ? <T w="b" size={16} color={fg}>{title}</T> : null}
    </View>
  );
  return (
    <Animated.View style={[{ transform: [{ scale }], opacity: disabled ? 0.45 : 1 }, style]}>
      <Pressable
        disabled={disabled || loading}
        onPressIn={() => to(0.97)}
        onPressOut={() => to(1)}
        onPress={() => {
          tap();
          onPress();
        }}
        accessibilityRole="button"
        accessibilityLabel={title}
        style={[
          s.btn,
          kind === 'soft' && { backgroundColor: C.accentSoft },
          kind === 'ghost' && { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.line2 },
          kind === 'danger' && { backgroundColor: C.badSoft },
        ]}
      >
        {kind === 'primary' ? (
          <LinearGradient colors={GRAD.brandDeep} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: R.md }]} />
        ) : null}
        {inner}
      </Pressable>
    </Animated.View>
  );
}

/* ---------- Inputs ---------- */

export function Field({ label, hint, left, style, ...rest }: TextInputProps & { label?: string; hint?: string; left?: React.ReactNode }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={[{ marginBottom: 14 }, style as StyleProp<ViewStyle>]}>
      {label ? <T w="s" size={13} color={C.sub} style={{ marginBottom: 8 }}>{label}</T> : null}
      <View style={[s.field, focus && { borderColor: C.accent }]}>
        {left}
        <TextInput
          placeholderTextColor={C.muted}
          selectionColor={C.accent}
          cursorColor={C.accent}
          {...rest}
          onFocus={(e) => {
            setFocus(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocus(false);
            rest.onBlur?.(e);
          }}
          style={{ flex: 1, color: C.text, fontFamily: F.s, fontSize: 16, paddingVertical: 14 }}
        />
      </View>
      {hint ? <T size={12} color={C.muted} style={{ marginTop: 6 }}>{hint}</T> : null}
    </View>
  );
}

export function Chip({ label, emoji, active, onPress, color }: { label: string; emoji?: string; active?: boolean; onPress: () => void; color?: string }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      style={({ pressed }) => [
        s.chip,
        active && { backgroundColor: color ? `${color}2E` : C.accentSoft, borderColor: color ?? C.accent },
        pressed && { opacity: 0.75 },
      ]}
    >
      {emoji ? <Text style={{ fontSize: 15 }}>{emoji}</Text> : null}
      <T w={active ? 'b' : 's'} size={13} color={active ? C.text : C.sub}>{label}</T>
    </Pressable>
  );
}

export function Segmented<V extends string>({ options, value, onChange }: { options: { value: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  return (
    <View style={s.seg}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => {
              tap();
              onChange(o.value);
            }}
            style={[s.segItem, on && { backgroundColor: C.card3 }]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
          >
            <T w={on ? 'b' : 's'} size={13} color={on ? C.text : C.muted}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------- Status ---------- */

export function StatusPill({ tone, text }: { tone: 'good' | 'bad' | 'warn' | 'neutral'; text: string }) {
  const map = {
    good: { bg: C.goodSoft, fg: C.good, icon: 'up' as IconName },
    bad: { bg: C.badSoft, fg: C.bad, icon: 'down' as IconName },
    warn: { bg: C.warnSoft, fg: C.warn, icon: 'zap' as IconName },
    neutral: { bg: C.card2, fg: C.sub, icon: 'clock' as IconName },
  }[tone];
  return (
    <View style={[s.pill, { backgroundColor: map.bg }]}>
      <Icon name={map.icon} size={13} color={map.fg} stroke={2.4} />
      <T w="b" size={12} color={map.fg}>{text}</T>
    </View>
  );
}

export function Bar({ pct, color = C.accent, height = 8, track = C.card3 }: { pct: number; color?: string; height?: number; track?: string }) {
  const w = Math.max(0, Math.min(1, pct));
  return (
    <View style={{ height, backgroundColor: track, borderRadius: height, overflow: 'hidden' }}>
      <View style={{ width: `${w * 100}%`, height, backgroundColor: color, borderRadius: height }} />
    </View>
  );
}

export function Empty({ emoji, title, body, children }: { emoji: string; title: string; body?: string; children?: React.ReactNode }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 28, paddingHorizontal: 16 }}>
      <Text style={{ fontSize: 42, marginBottom: 10 }}>{emoji}</Text>
      <T w="b" size={16} center>{title}</T>
      {body ? <T size={13} color={C.muted} center style={{ marginTop: 6 }}>{body}</T> : null}
      {children ? <View style={{ marginTop: 16, alignSelf: 'stretch' }}>{children}</View> : null}
    </View>
  );
}

/* ---------- Toast with optional action ---------- */

type ToastMsg = { text: string; action?: { label: string; run: () => void } };
let pushToast: ((m: ToastMsg) => void) | null = null;
export const toast = (text: string, action?: ToastMsg['action']) => pushToast?.({ text, action });

export function ToastHost() {
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const y = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    pushToast = (m) => {
      setMsg(m);
      Animated.spring(y, { toValue: 1, useNativeDriver: true }).start();
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        Animated.timing(y, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setMsg(null));
      }, 4000);
    };
    return () => {
      pushToast = null;
    };
  }, [y]);
  if (!msg) return null;
  return (
    <Animated.View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 16,
        right: 16,
        bottom: insets.bottom + 100,
        opacity: y,
        transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }],
      }}
    >
      <View style={s.toast}>
        <T w="s" size={14} style={{ flex: 1 }}>{msg.text}</T>
        {msg.action ? (
          <Pressable
            onPress={() => {
              msg.action?.run();
              setMsg(null);
            }}
            hitSlop={10}
          >
            <T w="b" size={14} color={C.accent}>{msg.action.label}</T>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  card: {
    backgroundColor: C.card,
    borderRadius: R.lg,
    borderWidth: 1,
    borderColor: C.line,
    padding: 18,
    overflow: 'hidden',
  },
  btn: {
    height: 56,
    borderRadius: R.md,
    backgroundColor: C.card2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  btnInner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, zIndex: 1 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: C.card,
    borderRadius: R.md,
    borderWidth: 1.5,
    borderColor: C.line,
    paddingHorizontal: 16,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: R.pill,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
  },
  seg: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 14, padding: 4, borderWidth: 1, borderColor: C.line },
  segItem: { flex: 1, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: R.pill, alignSelf: 'flex-start' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.card3,
    borderRadius: R.md,
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: C.line2,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
});

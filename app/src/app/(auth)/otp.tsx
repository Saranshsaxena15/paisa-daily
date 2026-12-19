import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Btn, Screen, T, TopBar, success } from '@/components/ui';
import { sendOtp, verifyOtp } from '@/lib/otp';
import { useStore } from '@/lib/store';
import { prettyPhone } from '@/lib/format';
import { C } from '@/lib/theme';

const LEN = 6;

export default function OtpScreen() {
  const { phone = '', demo = '' } = useLocalSearchParams<{ phone: string; demo?: string }>();
  const { signIn } = useStore();
  const [code, setCode] = useState('');
  const [demoCode, setDemoCode] = useState(demo);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(30);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const submit = async (c = code) => {
    if (c.length !== LEN || busy) return;
    setBusy(true);
    setError('');
    const r = await verifyOtp(phone, c);
    if (!r.ok) {
      setBusy(false);
      setError(r.error ?? 'Wrong code');
      setCode('');
      return;
    }
    success();
    const { returning } = await signIn(phone);
    setBusy(false);
    router.dismissAll?.();
    router.replace(returning ? '/today' : '/setup');
  };

  const resend = async () => {
    setWait(30);
    setError('');
    const r = await sendOtp(phone);
    if (r.demoCode) setDemoCode(r.demoCode);
    if (!r.ok) setError(r.error ?? 'Could not resend.');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen scroll={false} footer={<Btn title="Verify" onPress={() => submit()} loading={busy} disabled={code.length !== LEN} />}>
        <TopBar />
        <T w="x" size={30} style={{ marginTop: 12, letterSpacing: -0.6 }}>Enter the code</T>
        <T size={15} color={C.sub} style={{ marginTop: 8, marginBottom: 28 }}>
          Sent to <T w="b" size={15}>{prettyPhone(phone)}</T>
        </T>

        <Pressable onPress={() => input.current?.focus()} style={{ flexDirection: 'row', gap: 8, justifyContent: 'space-between' }}>
          {Array.from({ length: LEN }).map((_, i) => {
            const ch = code[i];
            const active = i === code.length;
            return (
              <View
                key={i}
                style={{
                  flex: 1,
                  height: 62,
                  borderRadius: 16,
                  backgroundColor: C.card,
                  borderWidth: 1.5,
                  borderColor: error ? C.bad : active ? C.accent : ch ? C.line2 : C.line,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <T w="x" size={24}>{ch ?? ''}</T>
              </View>
            );
          })}
        </Pressable>
        <TextInput
          ref={input}
          value={code}
          onChangeText={(t) => {
            const c = t.replace(/\D/g, '').slice(0, LEN);
            setCode(c);
            setError('');
            if (c.length === LEN) submit(c);
          }}
          autoFocus
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          maxLength={LEN}
          style={{ position: 'absolute', opacity: 0, height: 1, width: 1 }}
          accessibilityLabel="Verification code"
        />

        {error ? <T size={13} color={C.bad} style={{ marginTop: 12 }}>{error}</T> : null}

        <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 24 }}>
          {wait > 0 ? (
            <T size={14} color={C.muted}>Resend code in 0:{String(wait).padStart(2, '0')}</T>
          ) : (
            <Pressable onPress={resend} hitSlop={10}>
              <T w="b" size={14} color={C.accent}>Resend code</T>
            </Pressable>
          )}
        </View>

        {demoCode ? (
          <View style={{ marginTop: 'auto', backgroundColor: C.card, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: C.line, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <T w="b" size={13} color={C.warn}>Demo code: {demoCode}</T>
              <T size={12} color={C.muted}>Also sent as a notification. Real SMS needs the sign-in server.</T>
            </View>
            <Pressable
              onPress={() => {
                setCode(demoCode);
                submit(demoCode);
              }}
              hitSlop={8}
            >
              <T w="b" size={13} color={C.accent}>Fill</T>
            </Pressable>
          </View>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

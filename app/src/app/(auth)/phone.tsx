import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { router } from 'expo-router';
import { Btn, Field, Screen, T, TopBar } from '@/components/ui';
import { isValidIndianMobile, otpMode, sendOtp } from '@/lib/otp';
import { C } from '@/lib/theme';

export default function PhoneScreen() {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const valid = isValidIndianMobile(digits);

  const pretty = digits.length > 5 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits;

  const send = async () => {
    if (!valid) {
      setError('Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9.');
      return;
    }
    setBusy(true);
    setError('');
    const r = await sendOtp(digits);
    setBusy(false);
    if (!r.ok) {
      setError(r.error ?? 'Could not send the code.');
      return;
    }
    router.push({ pathname: '/otp', params: { phone: digits, demo: r.demoCode ?? '' } });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen scroll={false} footer={<Btn title="Send code" onPress={send} loading={busy} disabled={digits.length < 10} />}>
        <TopBar />
        <T w="x" size={30} style={{ marginTop: 12, letterSpacing: -0.6 }}>What's your number?</T>
        <T size={15} color={C.sub} style={{ marginTop: 8, marginBottom: 28 }}>
          We'll send a 6-digit code to verify it's you. Your account is linked to this number.
        </T>
        <Field
          autoFocus
          value={pretty}
          onChangeText={(t) => {
            setError('');
            setDigits(t.replace(/\D/g, '').slice(0, 10));
          }}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          placeholder="98765 43210"
          maxLength={11}
          onSubmitEditing={send}
          left={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 10, borderRightWidth: 1, borderRightColor: C.line2 }}>
              <T size={18}>🇮🇳</T>
              <T w="b" size={16}>+91</T>
            </View>
          }
        />
        {error ? <T size={13} color={C.bad}>{error}</T> : null}
        {otpMode === 'demo' ? (
          <View style={{ marginTop: 'auto', backgroundColor: C.card, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: C.line }}>
            <T w="b" size={13} color={C.warn}>Demo sign-in</T>
            <T size={12} color={C.muted} style={{ marginTop: 4 }}>
              No SMS provider is connected yet, so your code will arrive as a phone notification. See the README to switch on real SMS.
            </T>
          </View>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

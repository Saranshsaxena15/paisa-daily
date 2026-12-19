import * as Notifications from 'expo-notifications';
import { ensureNotificationSetup } from './notify';

/**
 * Phone sign-in.
 *
 * Real SMS: set EXPO_PUBLIC_OTP_API_URL to the URL of the small server in /server
 * (it sends codes through Twilio Verify). Without it the app runs in demo mode:
 * the code arrives as a phone notification instead of an SMS, so you can use the
 * app right away without paying for an SMS provider.
 */
const API = process.env.EXPO_PUBLIC_OTP_API_URL?.replace(/\/$/, '');

export const otpMode: 'sms' | 'demo' = API ? 'sms' : 'demo';

const pending = new Map<string, { code: string; expires: number; tries: number }>();

export function isValidIndianMobile(digits: string): boolean {
  return /^[6-9]\d{9}$/.test(digits);
}

export interface SendResult {
  ok: boolean;
  error?: string;
  /** Demo mode only: the code, so the screen can show it if notifications are off. */
  demoCode?: string;
}

export async function sendOtp(phone: string): Promise<SendResult> {
  if (API) {
    try {
      const res = await fetch(`${API}/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: `+91${phone}` }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data.error ?? 'Could not send the code. Try again.' };
      return { ok: true };
    } catch {
      return { ok: false, error: 'No connection to the sign-in server.' };
    }
  }

  const code = String(Math.floor(100000 + Math.random() * 900000));
  pending.set(phone, { code, expires: Date.now() + 5 * 60_000, tries: 0 });
  try {
    const allowed = await ensureNotificationSetup(true);
    if (allowed) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Paisa Daily',
          body: `${code} is your verification code. It expires in 5 minutes.`,
        },
        trigger: null,
      });
    }
  } catch {
    // The screen still shows the code in demo mode.
  }
  return { ok: true, demoCode: code };
}

export async function verifyOtp(phone: string, code: string): Promise<{ ok: boolean; error?: string }> {
  if (API) {
    try {
      const res = await fetch(`${API}/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: `+91${phone}`, code }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) return { ok: true };
      return { ok: false, error: data.error ?? 'That code is not right.' };
    } catch {
      return { ok: false, error: 'No connection to the sign-in server.' };
    }
  }

  const p = pending.get(phone);
  if (!p) return { ok: false, error: 'Code expired. Tap resend.' };
  if (Date.now() > p.expires) {
    pending.delete(phone);
    return { ok: false, error: 'Code expired. Tap resend.' };
  }
  p.tries += 1;
  if (p.tries > 5) {
    pending.delete(phone);
    return { ok: false, error: 'Too many tries. Tap resend for a new code.' };
  }
  if (p.code !== code) return { ok: false, error: "That code isn't right. Check and try again." };
  pending.delete(phone);
  return { ok: true };
}

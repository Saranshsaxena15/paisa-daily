import { useEffect, useRef } from 'react';
import { router } from 'expo-router';
import { useStore } from '@/lib/store';
import { listenForShares, readImageText, takeSharedPayload, type SharedPayload } from '@/lib/bankSync';
import { parseReceipt } from '@/lib/upi';
import { parseBankSms } from '@/lib/smsParser';
import { toast } from './ui';

/**
 * Handles "Share → Paisa Daily" from Google Pay, PhonePe, Paytm and others.
 * Reads the shared receipt (text, or a screenshot read on the phone) and opens
 * the add screen filled in, so you only check it and tap Save.
 */
export function ShareHandler() {
  const { ready, profile } = useStore();
  const signedIn = ready && !!profile;
  const busy = useRef(false);

  useEffect(() => {
    if (!signedIn) return;
    const handle = async (s: SharedPayload) => {
      if (busy.current) return;
      busy.current = true;
      try {
        let text = s.text || '';
        if (s.image) {
          toast('Reading the receipt…');
          try {
            text = `${text}\n${await readImageText(s.image)}`;
          } catch {
            toast("Couldn't read that image. Fill in the amount yourself.");
          }
        }
        const r = parseReceipt(text);
        const sms = r ? null : parseBankSms(text);
        const amount = r?.amount ?? sms?.amount;
        const merchant = r?.merchant || sms?.merchant || '';
        router.push({
          pathname: '/add',
          params: {
            ...(amount ? { amount: String(amount) } : {}),
            ...(r?.alt ? { alt: String(r.alt) } : {}),
            merchant,
            shared: '1',
          },
        });
        if (!amount) setTimeout(() => toast("Couldn't find the amount. Type it in."), 400);
      } finally {
        busy.current = false;
      }
    };
    // When a share opens the app, let start-up finish first (it redirects to Today),
    // or that redirect would replace the add screen.
    const first = takeSharedPayload();
    const timer = first ? setTimeout(() => handle(first), 1200) : undefined;
    const stop = listenForShares(handle);
    return () => {
      if (timer) clearTimeout(timer);
      stop();
    };
  }, [signedIn]);

  return null;
}

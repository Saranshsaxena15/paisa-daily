import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBankSms, parseManySms } from '../src/lib/smsParser.ts';
import { guessCategory } from '../src/lib/categories.ts';

const now = new Date(2026, 9, 31, 18, 45);

test('HDFC UPI debit to a VPA', () => {
  const r = parseBankSms('Sent Rs.249.00 From HDFC Bank A/C *4321 To swiggy.instamart@icici On 31/10/26 Ref 123456789012 Not You? Call 18002586161', now);
  assert.ok(r);
  assert.equal(r.amount, 249);
  assert.equal(r.merchant, 'Swiggy Instamart');
  assert.equal(r.method, 'UPI');
  assert.equal(r.account, '4321');
  assert.equal(r.category, 'food');
});

test('card spend with merchant after "at"', () => {
  const r = parseBankSms('INR 1,299.00 spent on ICICI Bank Card XX9876 on 29-Oct-26 at AMAZON PAY INDIA. Avl Lmt: INR 45,000.00', now);
  assert.ok(r);
  assert.equal(r.amount, 1299);
  assert.equal(r.method, 'Card');
  assert.equal(r.merchant, 'Amazon Pay India');
  assert.equal(r.category, 'shopping');
  assert.equal(r.spentAt.getDate(), 29);
  assert.equal(r.spentAt.getMonth(), 9);
});

test('SBI style without currency symbol', () => {
  const r = parseBankSms('Dear UPI user A/C X1234 debited by 180.0 on date 30Oct26 trf to UBER INDIA Refno 512345678901. If not u? call 1800111109. -SBI', now);
  assert.ok(r);
  assert.equal(r.amount, 180);
  assert.equal(r.merchant, 'Uber India');
  assert.equal(r.category, 'transport');
  assert.equal(r.spentAt.getDate(), 30);
});

test('ATM withdrawal is cash', () => {
  const r = parseBankSms('Rs 2000.00 withdrawn at ATM S1AW0123 from A/c XX1111 on 31-10-2026. Avl bal Rs 10,000', now);
  assert.ok(r);
  assert.equal(r.method, 'Cash');
  assert.equal(r.amount, 2000);
});

test('ignores credits and OTPs', () => {
  assert.equal(parseBankSms('Rs.5000.00 credited to your A/c XX1234 on 31-10-26 by NEFT from ACME. Avl bal Rs 9000', now), null);
  assert.equal(parseBankSms('123456 is your OTP for txn of Rs 499 at Myntra. Do not share.', now), null);
  assert.equal(parseBankSms('Hey, are we meeting tonight?', now), null);
});

test('several messages in one paste', () => {
  const list = parseManySms(
    'Sent Rs.120.00 From HDFC Bank A/C *4321 To zomato@hdfcbank On 31/10/26 Ref 1\n\nRs.5000.00 credited to A/c XX1 on 31-10-26\n\nINR 60.00 spent on Card XX9 at STARBUCKS on 31-10-26.',
    now,
  );
  assert.equal(list.length, 2);
  assert.equal(list[0].category, 'food');
  assert.equal(list[1].category, 'coffee');
});

test('category guess avoids partial words', () => {
  assert.equal(guessCategory('coca cola'), null);
  assert.equal(guessCategory('Ola ride'), 'transport');
  assert.equal(guessCategory('difficult day'), null);
  assert.equal(guessCategory('chai at tapri'), 'coffee');
});

import { isFromBankLikeSender, smsKey, smsToExpenses } from '../src/lib/smsSync.ts';

test('bank senders pass, personal numbers do not', () => {
  assert.equal(isFromBankLikeSender('VM-HDFCBK'), true);
  assert.equal(isFromBankLikeSender('AD-ICICIT'), true);
  assert.equal(isFromBankLikeSender('56767'), true);
  assert.equal(isFromBankLikeSender('+919876543210'), false);
  assert.equal(isFromBankLikeSender('9876543210'), false);
});

test('inbox messages become expenses once, timed by arrival', () => {
  const at = new Date(2026, 9, 31, 13, 45).getTime();
  const msgs = [
    { address: 'VM-HDFCBK', body: 'Sent Rs.249.00 From HDFC Bank A/C *4321 To swiggy@icici On 31/10/26 Ref 512345678901', date: at },
    { address: 'VM-HDFCBK', body: 'Your OTP for login is 123456', date: at + 1000 },
    { address: '+919876543210', body: 'Sent Rs.500 to you, paid for dinner', date: at + 2000 },
    { address: 'AD-SBIINB', body: 'Rs 1,000.00 credited to your A/c XX1234 on 31-10-26', date: at + 3000 },
  ];
  const seen = new Set<string>();
  const first = smsToExpenses(msgs, seen);
  assert.equal(first.added.length, 1);
  assert.equal(first.added[0].amount, 249);
  assert.equal(first.added[0].source, 'sms');
  assert.equal(new Date(first.added[0].spentAt).getTime(), at);
  assert.equal(first.added[0].smsKey, smsKey(msgs[0]));
  const again = smsToExpenses(msgs, seen);
  assert.equal(again.added.length, 0);
});

test('the same message has the same key from the inbox and the live listener', () => {
  assert.equal(smsKey({ address: 'VM-HDFCBK', body: 'Sent Rs.10  to X' }), smsKey({ address: 'vm-hdfcbk', body: 'Sent Rs.10 to X ' }));
});

test('payment app notifications become spends, and a bank SMS for the same payment is not counted twice', () => {
  const t = new Date(2026, 9, 31, 12, 0).getTime();
  const msgs = [
    { address: 'Paytm', body: 'Paid ₹40 to Chai Point. UPI Lite', date: t, kind: 'app' as const },
    { address: 'Google Pay', body: '₹250 paid to Swiggy', date: t + 60_000, kind: 'app' as const },
    { address: 'PhonePe', body: 'Received ₹500 from Rahul', date: t + 120_000, kind: 'app' as const },
    { address: 'Paytm', body: 'Payment of ₹300 is pending', date: t + 150_000, kind: 'app' as const },
    { address: 'VM-HDFCBK', body: 'Sent Rs.250.00 From HDFC Bank A/C *4321 To swiggy@icici On 31/10/26 Ref 512345678909', date: t + 180_000 },
  ];
  const { added } = smsToExpenses(msgs, new Set());
  assert.deepEqual(added.map((a) => [a.amount, a.source]), [[40, 'app'], [250, 'app']]);
  assert.equal(added[0].note, 'via Paytm');
  assert.equal(added[0].merchant, 'Chai Point');
});

test('a payment already added from SMS earlier is not re-added from a later app notification', () => {
  const t = new Date(2026, 9, 31, 12, 0).getTime();
  const existing = [{ amount: 120, spentAt: new Date(t).toISOString(), source: 'sms' as const }];
  const { added } = smsToExpenses([{ address: 'PhonePe', body: 'Paid ₹120 to Rapido', date: t + 5 * 60_000, kind: 'app' }], new Set(), existing);
  assert.equal(added.length, 0);
  const later = smsToExpenses([{ address: 'PhonePe', body: 'Paid ₹120 to Rapido', date: t + 3 * 3600_000, kind: 'app' }], new Set(), existing);
  assert.equal(later.added.length, 1); // hours later it's a new payment
});

test('the balance is never taken as the amount', () => {
  const p = parseBankSms('Avl Bal INR 45,210.50. Rs.250.00 debited from A/c XX4321 on 30-Oct-26 to VPA zomato@hdfcbank');
  assert.equal(p?.amount, 250);
  const q = parseBankSms('Your A/c XX1234 debited for Rs 1,200 on 29-10-26. Avl Bal Rs 8,000');
  assert.equal(q?.amount, 1200);
});

test('bills, card payments, wallet top-ups and self transfers are not daily spends', () => {
  for (const sms of [
    'Payment of Rs 15,430 received towards your ICICI Bank Credit Card XX9876. Thank you',
    'Rs.15430 debited from A/c XX4321 for Credit Card Bill payment',
    'Rs 5,000 debited from A/c XX4321 towards EMI for Loan 12345',
    'Rs.2000 debited from A/c XX4321 for SIP in Axis Mutual Fund',
    'Rs 500 debited from A/c XX4321 for UPI AutoPay mandate Netflix',
    'Rs.1000 added to your Paytm Wallet. Paid using A/c XX4321',
    'Rs 10,000 sent to self A/c XX5678 via IMPS',
  ]) {
    assert.equal(parseBankSms(sms), null, sms);
  }
});

test('promotional texts with amounts are ignored', () => {
  assert.equal(parseBankSms('Get up to Rs 500 cashback on your next purchase with HDFC Card. T&C apply'), null);
  assert.equal(parseBankSms('You are pre-approved for a personal loan of Rs 5,00,000. Apply now'), null);
});

test('one payment texted by the bank and the UPI app counts once', () => {
  const t = new Date(2026, 9, 31, 13, 0).getTime();
  const { added } = smsToExpenses(
    [
      { address: 'VM-HDFCBK', body: 'Rs.180.00 debited from A/c XX4321 on 31-Oct-26 to VPA uber@axisbank (UPI Ref 612345678901)', date: t },
      { address: 'JD-PHONPE', body: 'Paid Rs.180 to Uber from A/c XX4321. UPI Ref 612345678901', date: t + 30_000 },
      { address: 'AD-HDFCBK', body: 'Rs.180.00 debited from A/c XX4321 on 31-Oct-26 to VPA rapido@ybl (UPI Ref 612345678999)', date: t + 3600_000 },
    ],
    new Set(),
  );
  assert.equal(added.length, 2);
});

test('payment success screens are tracked once, today only, and pair with the bank SMS', () => {
  const now = new Date(2026, 10, 15, 13, 0);
  const t = now.getTime();
  const screen = 'Payment successful\n₹349\nPaid to\nThird Wave Coffee\n15 Nov 2026, 1:00 pm\nUPI transaction ID 612398765432';
  const msgs = [
    { address: 'Google Pay', body: screen, date: t, kind: 'screen' as const },
    // The same screen read again while it redraws.
    { address: 'Google Pay', body: screen + '\nShare', date: t + 20_000, kind: 'screen' as const },
    // An old receipt opened from history.
    { address: 'PhonePe', body: 'Transaction Successful\nPaid to\nRapido\n₹120\n2 Nov 2026', date: t + 60_000, kind: 'screen' as const },
    // A history list with many amounts.
    { address: 'Paytm', body: 'Paid to A ₹10\nPaid to B ₹20\nPaid to C ₹30', date: t + 70_000, kind: 'screen' as const },
    // The bank SMS for the coffee arrives later.
    { address: 'VM-HDFCBK', body: 'Rs.349.00 debited from A/c XX4321 on 15-Nov-26 to VPA thirdwave@okaxis (UPI Ref 612398765432)', date: t + 5 * 60_000 },
  ];
  const { added } = smsToExpenses(msgs, new Set());
  assert.equal(added.length, 1);
  assert.equal(added[0].amount, 349);
  assert.equal(added[0].merchant, 'Third Wave Coffee');
  assert.equal(added[0].source, 'pay');
  assert.equal(added[0].note, 'via Google Pay');
  assert.equal(added[0].category, 'coffee');
});

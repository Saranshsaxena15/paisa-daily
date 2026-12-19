import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildUpiUri, parseReceipt, parseUpiQr, payeeLabel, readUpiResponse } from '../src/lib/upi.ts';

test('reads a shop UPI QR', () => {
  const p = parseUpiQr('upi://pay?pa=chaipoint.blr@okicici&pn=Chai%20Point&mc=5814&tn=Order&cu=INR');
  assert.equal(p?.vpa, 'chaipoint.blr@okicici');
  assert.equal(p?.name, 'Chai Point');
  assert.equal(p?.mc, '5814');
  assert.equal(p?.amount, undefined);
});

test('reads a fixed amount and rejects non-UPI codes', () => {
  assert.equal(parseUpiQr('upi://pay?pa=shop@ybl&am=249.00')?.amount, 249);
  assert.equal(parseUpiQr('https://example.com'), null);
  assert.equal(parseUpiQr('upi://pay?pn=NoId'), null);
});

test('builds a payment link that keeps the QR fields', () => {
  const p = parseUpiQr('upi://pay?pa=shop@ybl&pn=Shop&mc=5411&sign=abc')!;
  const uri = buildUpiUri(p, 120.5, 'snacks', 'PD123');
  assert.match(uri, /^upi:\/\/pay\?/);
  assert.match(uri, /pa=shop%40ybl/);
  assert.match(uri, /am=120\.50/);
  assert.match(uri, /mc=5411/);
  assert.match(uri, /sign=abc/);
  assert.match(uri, /tr=PD123/);
  assert.equal(payeeLabel({ name: '', vpa: 'ramesh.kumar@okaxis' }), 'Ramesh Kumar');
});

test('understands what UPI apps report back', () => {
  assert.equal(readUpiResponse('txnId=AXI123&responseCode=00&Status=SUCCESS&txnRef=PD1', -1).outcome, 'success');
  assert.equal(readUpiResponse('txnId=AXI123&responseCode=ZD&Status=FAILURE', -1).outcome, 'failed');
  assert.equal(readUpiResponse('', 0).outcome, 'failed');
  assert.equal(readUpiResponse('Status=SUBMITTED', -1).outcome, 'unknown');
});

test('reads payment receipts from Google Pay, PhonePe and Paytm', () => {
  assert.deepEqual(parseReceipt('₹250\nPaid to Swiggy\nUPI transaction ID 612345678901\nCompleted'), { amount: 250, merchant: 'Swiggy' });
  assert.deepEqual(parseReceipt('Transaction Successful\nPaid to\nRamesh Kirana Store\n₹ 1,240'), { amount: 1240, merchant: 'Ramesh Kirana Store' });
  assert.equal(parseReceipt('Paid ₹40 to Chai Point using UPI Lite')?.amount, 40);
  assert.equal(parseReceipt('Received ₹500 from Rahul'), null);
  assert.equal(parseReceipt('Payment failed\n₹300'), null);
});

test('reads a one-line shared receipt with Rs', () => {
  assert.deepEqual(parseReceipt('Paid Rs 180 to Rapido. UPI transaction ID 612345678901. Completed'), { amount: 180, merchant: 'Rapido' });
  assert.deepEqual(parseReceipt('Paid ₹40 to Chai Point using UPI Lite'), { amount: 40, merchant: 'Chai Point' });
});

test('a screenshot where the ₹ sign was read as 7', () => {
  const ocr = '7349\nPaid to\nThird Wave Coffee\n31 Oct 2026, 12:20 pm\nUPI transaction ID 612398765432\nCompleted';
  assert.deepEqual(parseReceipt(ocr), { amount: 349, merchant: 'Third Wave Coffee', alt: 7349 });
  assert.deepEqual(parseReceipt('₹1,240\nPaid to\nRamesh Store\nCompleted'), { amount: 1240, merchant: 'Ramesh Store' });
});

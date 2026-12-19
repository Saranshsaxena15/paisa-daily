# Paisa Daily

A daily budget app for India. It works out how much you can spend today, tracks spending from bank SMS and UPI payments, and tells you each evening how you did.

Monthly budgets are easy to ignore until the money is gone. A number for today is easier to act on.

## How the budget works

```
monthly income - fixed bills - savings = spending money
spending money / days in the month     = daily budget
```

- The daily budget stays fixed. Saving today does not inflate tomorrow.
- If you overspend, you can take the extra off the next day's budget or leave it. Auto-balance does this for you.
- A cut never takes more than one full day's budget.

## Features

- **Automatic tracking on Android** from bank SMS, payment notifications and UPI success screens
- **No double counting** when the bank and the UPI app report the same payment
- **Ignores what isn't daily spending**: OTPs, refunds, promotions, card bills, wallet top-ups, EMIs and SIPs
- **Scan and pay** with UPI QR codes
- **Share a receipt** from Google Pay, PhonePe or Paytm to add it
- Morning and evening notifications, history and charts

## Results

The budget, SMS and UPI logic has 39 tests and all of them pass:

| Area | Tests |
|---|---:|
| Budget rules | 15 |
| SMS parsing and duplicate detection | 17 |
| UPI codes and receipts | 7 |

They run on sample messages. I have not measured accuracy on a large set of real bank SMS.

```bash
cd app
node --test tests/budget.test.ts tests/sms.test.ts tests/upi.test.ts
```

This needs Node 24 and no installed packages.

## Project layout

```
app/src/app/          screens (Expo Router)
app/src/components/   shared UI and charts
app/src/lib/          budget, SMS, UPI and notification logic
app/modules/bank-sms/ Kotlin code that reads payments on Android
app/tests/            tests
server/               small server that sends sign-in codes
```

Built with Expo 58, React Native 0.88 and TypeScript.

## Current state

This repo has the source code, but **not the project config** (`package.json`, `app.json` and the native module's Gradle setup). The tests and server run as they are. The full app needs that config before it can be built.

## Sign-in server

Sends codes by SMS through Twilio Verify. It has no npm dependencies.

```bash
cd server
TWILIO_ACCOUNT_SID=... TWILIO_AUTH_TOKEN=... TWILIO_VERIFY_SID=... node index.mjs
```

Set `EXPO_PUBLIC_OTP_API_URL` in the app to the server's address. Without it, the app runs in demo mode and shows the code as a notification.

## Privacy

Automatic tracking needs access to SMS, notifications and, for success screens, Android's accessibility service. These are sensitive permissions. Each one is optional, and the payment text is processed on the phone.

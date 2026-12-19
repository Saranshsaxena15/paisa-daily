import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { Expense, Profile, TimeOfDay } from './types';
import { genericMorning, genericNight, morningMessage, nightMessage, trackedMessage } from './messages';
import { addDays } from './dates';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const CHANNEL = 'daily-budget';
let channelReady = false;

/** Creates the Android channel and, if `ask`, asks for permission. Returns whether we may notify. */
export async function ensureNotificationSetup(ask: boolean): Promise<boolean> {
  if (Platform.OS === 'android' && !channelReady) {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Daily budget',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#A78BFA',
    });
    channelReady = true;
  }
  const current = await Notifications.getPermissionsAsync();
  if (isGranted(current)) return true;
  if (!ask || !current.canAskAgain) return false;
  return isGranted(await Notifications.requestPermissionsAsync());
}

function isGranted(s: Notifications.NotificationPermissionsStatus): boolean {
  if (Platform.OS === 'ios') {
    const st = s.ios?.status;
    return (
      st === Notifications.IosAuthorizationStatus.AUTHORIZED ||
      st === Notifications.IosAuthorizationStatus.PROVISIONAL ||
      st === Notifications.IosAuthorizationStatus.EPHEMERAL
    );
  }
  return s.granted;
}

function at(day: Date, t: TimeOfDay): Date {
  const d = new Date(day);
  d.setHours(t.hour, t.minute, 0, 0);
  return d;
}

const DAYS_AHEAD = 7;

/**
 * Schedules the next week of morning and night updates.
 * The next morning and the next night carry real numbers; later ones are
 * gentle reminders, because spending on those days is not known yet.
 * Called every time the profile or an expense changes, so the numbers stay current.
 */
let queue: Promise<void> = Promise.resolve();

/**
 * Many things trigger a reschedule at once (opening the app, a new spend, a bank sync).
 * Running them one at a time stops two runs from each adding a full set of notifications.
 */
export function rescheduleDaily(profile: Profile, expenses: Expense[]): Promise<void> {
  const run = () => rescheduleNow(profile, expenses);
  queue = queue.then(run, run);
  return queue;
}

async function rescheduleNow(profile: Profile, expenses: Expense[]): Promise<void> {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((n) => (n.content.data as { kind?: string } | undefined)?.kind === 'daily')
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
    if (!profile.notificationsOn) return;
    if (!(await ensureNotificationSetup(false))) return;

    const now = new Date();
    let firstMorning = true;
    let firstNight = true;
    for (let i = 0; i <= DAYS_AHEAD; i++) {
      const day = addDays(now, i);
      const m = at(day, profile.morning);
      if (m > now) {
        const text = firstMorning ? morningMessage(profile, expenses, m) : genericMorning(profile);
        firstMorning = false;
        await schedule(m, text.title, text.body, 'morning', i);
      }
      const n = at(day, profile.night);
      if (n > now) {
        const text = firstNight && i === 0 ? nightMessage(profile, expenses, n) : genericNight();
        firstNight = false;
        await schedule(n, text.title, text.body, 'night', i);
      }
    }
  } catch (e) {
    console.warn('Could not schedule daily updates', e);
  }
}

async function schedule(date: Date, title: string, body: string, slot: 'morning' | 'night', dayIndex: number) {
  await Notifications.scheduleNotificationAsync({
    // A fixed id per slot means scheduling again replaces the old one instead of adding a copy.
    identifier: `pd-${slot}-${dayIndex}`,
    content: { title, body, data: { kind: 'daily', slot, url: slot === 'morning' ? '/' : '/' } },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date,
      ...(Platform.OS === 'android' ? { channelId: CHANNEL } : {}),
    },
  });
}

/** Fires a preview of tonight's message right now, for the Profile screen. */
export async function sendPreview(profile: Profile, expenses: Expense[], which: 'morning' | 'night') {
  if (!(await ensureNotificationSetup(true))) return false;
  const now = new Date();
  const text = which === 'morning' ? morningMessage(profile, expenses, now) : nightMessage(profile, expenses, now);
  await Notifications.scheduleNotificationAsync({ content: { title: text.title, body: text.body }, trigger: null });
  return true;
}

/** Tells you right away that bank SMS spends were added, with what's left today. */
export async function sendTracked(profile: Profile, expenses: Expense[], added: Expense[]) {
  try {
    if (!added.length || !profile.notificationsOn) return;
    if (!(await ensureNotificationSetup(false))) return;
    const text = trackedMessage(profile, expenses, added, new Date());
    await Notifications.scheduleNotificationAsync({
      content: { title: text.title, body: text.body, data: { kind: 'tracked' } },
      trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null,
    });
  } catch (e) {
    console.warn('Could not send tracked note', e);
  }
}

import { AppState, Platform } from 'react-native';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { storage } from './storage';
import { bankSyncSupport, syncBankSms } from './bankSync';
import { rescheduleDaily, sendTracked } from './notify';

/**
 * While the app is closed, Android wakes this task roughly every 15 to 30
 * minutes (it decides exactly when, to save battery). It reads new bank SMS,
 * saves the spends and refreshes tonight's notification numbers.
 */
export const BANK_TASK = 'paisa-bank-sync';

const enabled = Platform.OS === 'android' && bankSyncSupport === 'ok';

if (enabled) {
  TaskManager.defineTask(BANK_TASK, async () => {
    try {
      // When the app is open it syncs by itself; avoid two writers.
      if (AppState.currentState === 'active') return BackgroundTask.BackgroundTaskResult.Success;
      const phone = await storage.getSession();
      if (!phone) return BackgroundTask.BackgroundTaskResult.Success;
      const profile = await storage.getProfile(phone);
      if (!profile?.bankSyncOn) return BackgroundTask.BackgroundTaskResult.Success;
      const list = await storage.getExpenses(phone);
      const added = await syncBankSms(phone, list);
      const next = added.length ? [...added, ...list].sort((a, b) => b.spentAt.localeCompare(a.spentAt)) : list;
      if (added.length) {
        await storage.setExpenses(phone, next);
        await sendTracked(profile, next, added);
      }
      await rescheduleDaily(profile, next);
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch (e) {
      console.warn('Background bank sync failed', e);
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

export async function setBackgroundSync(on: boolean): Promise<void> {
  if (!enabled) return;
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(BANK_TASK);
    if (on && !registered) await BackgroundTask.registerTaskAsync(BANK_TASK, { minimumInterval: 15 });
    if (!on && registered) await BackgroundTask.unregisterTaskAsync(BANK_TASK);
  } catch (e) {
    console.warn('Could not update background sync', e);
  }
}

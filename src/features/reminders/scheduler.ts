import type { TFunction } from 'i18next';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { Platform } from 'react-native';

import { listAssets } from '@/features/assets/api';
import { listTasks } from '@/features/maintenance/api';
import { todayISO } from '@/features/maintenance/dates';
import { localized } from '@/features/maintenance/display';
import type { Language } from '@/i18n';
import { formatDate } from '@/lib/format';

import { planReminders } from './plan';

/** Android groups notifications in "channels" that users can tune in system settings. */
export const REMINDER_CHANNEL = 'reminders';
/** Our scheduled ids start with these, so we never cancel anything else (e.g. the test). */
const OUR_PREFIXES = ['task:', 'odometer:'];

// Show reminders even while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export type PermissionState = 'granted' | 'denied' | 'undetermined';

export type Permission = { state: PermissionState; canAskAgain: boolean };

/** Android 13+ only shows the permission prompt once a channel exists. */
async function ensureChannel(t: TFunction): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
    name: t('reminders.channelName'),
    importance: AndroidImportance.DEFAULT,
  });
}

function toPermission(status: Notifications.NotificationPermissionsStatus): Permission {
  const granted =
    status.granted ||
    status.ios?.status === IosAuthorizationStatus.PROVISIONAL ||
    status.ios?.status === IosAuthorizationStatus.EPHEMERAL;
  return {
    state: granted ? 'granted' : status.status === 'undetermined' ? 'undetermined' : 'denied',
    canAskAgain: status.canAskAgain,
  };
}

export async function getPermission(): Promise<Permission> {
  return toPermission(await Notifications.getPermissionsAsync());
}

export async function requestPermission(t: TFunction): Promise<Permission> {
  await ensureChannel(t);
  return toPermission(await Notifications.requestPermissionsAsync());
}

/** Cancels the reminders we scheduled (leaves anything else alone). */
export async function cancelReminders(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => OUR_PREFIXES.some((prefix) => n.identifier.startsWith(prefix)))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

/**
 * Rebuilds all reminders from the current tasks and cars: cancel ours, then schedule
 * the new plan. Cheap enough to run after every change.
 */
export async function syncReminders(t: TFunction, language: Language): Promise<number> {
  const [tasks, assets] = await Promise.all([listTasks(), listAssets()]);
  await ensureChannel(t);
  await cancelReminders();

  const today = todayISO();
  const plan = planReminders(
    tasks.map((task) => ({
      id: task.id,
      asset_id: task.asset_id,
      next_due_date: task.next_due_date,
      lead_days: task.template.lead_days,
    })),
    assets.filter((a) => a.type === 'car').map((a) => a.id),
    Date.now(),
    today,
  );

  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const assetById = new Map(assets.map((asset) => [asset.id, asset]));

  for (const reminder of plan) {
    const task = reminder.taskId ? taskById.get(reminder.taskId) : undefined;
    const assetName = assetById.get(reminder.assetId)?.name ?? '';
    const taskName = task ? localized(task.template, 'title', language) : '';
    const content =
      reminder.kind === 'odometer'
        ? { title: t('reminders.odometer.title'), body: t('reminders.odometer.body', { asset: assetName }) }
        : reminder.kind === 'lead'
          ? {
              title: t('reminders.lead.title', { task: taskName }),
              body: t('reminders.lead.body', {
                asset: assetName,
                date: formatDate(reminder.dueDate!, language),
              }),
            }
          : { title: t('reminders.due.title', { task: taskName }), body: t('reminders.due.body', { asset: assetName }) };

    await Notifications.scheduleNotificationAsync({
      identifier: reminder.id,
      content: { ...content, data: { url: reminder.url } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: reminder.at,
        channelId: REMINDER_CHANNEL,
      },
    });
  }
  return plan.length;
}

/** "Send test notification": arrives in 5 seconds and opens Home when tapped. */
export async function sendTestNotification(t: TFunction): Promise<void> {
  await ensureChannel(t);
  await Notifications.scheduleNotificationAsync({
    identifier: 'test',
    content: { title: t('reminders.test.title'), body: t('reminders.test.body'), data: { url: '/' } },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 5,
      channelId: REMINDER_CHANNEL,
    },
  });
}

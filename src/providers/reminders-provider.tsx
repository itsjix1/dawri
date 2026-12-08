import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, AppState, Linking } from 'react-native';

import {
  cancelReminders,
  getPermission,
  requestPermission,
  sendTestNotification,
  syncReminders,
  type Permission,
} from '@/features/reminders/scheduler';
import { onDataChanged } from '@/lib/data-events';
import { storage, StorageKeys } from '@/lib/storage';
import { useAuth } from '@/providers/auth-provider';
import { useLanguage } from '@/providers/language-provider';
import { logHandled } from '@/lib/log';

type RemindersContextValue = {
  /** The user's choice (saved on the phone). Reminders also need the OS permission. */
  enabled: boolean;
  permission: Permission | null;
  /** Turns reminders on (asking for permission if needed) or off. */
  setEnabled: (on: boolean) => Promise<void>;
  /** "Send test notification" (asks for permission first if needed). Resolves true if sent. */
  sendTest: () => Promise<boolean>;
  /** After the first asset: explain reminders and ask for permission (only once). */
  askAfterFirstAsset: () => void;
};

const RemindersContext = createContext<RemindersContextValue | null>(null);

/** Wait this long after a change before rescheduling, so bursts of changes sync once. */
const SYNC_DELAY_MS = 800;

/** Opens the screen stored in a notification's `data.url` (e.g. `/task/123`). */
function openFromNotification(response: Notifications.NotificationResponse | null): void {
  const url = response?.notification.request.content.data?.url;
  if (typeof url === 'string' && url.startsWith('/')) router.push(url as Href);
}

/** Keeps local reminders in step with the user's tasks. Mounted inside the signed-in app. */
export function RemindersProvider({ children }: PropsWithChildren) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { session } = useAuth();
  const userId = session?.user.id;

  const [enabled, setEnabledState] = useState(() => storage.get(StorageKeys.reminders) !== 'off');
  const [permission, setPermission] = useState<Permission | null>(null);

  // The latest values, for the debounced sync below.
  const latest = useRef({ enabled, permission, t, language });
  useEffect(() => {
    latest.current = { enabled, permission, t, language };
  });

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleSync = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const { enabled: on, permission: perm, t: tr, language: lang } = latest.current;
      if (!perm) return; // not known yet: a sync follows once it is
      const job = on && perm.state === 'granted' ? syncReminders(tr, lang) : cancelReminders();
      job.catch((e) => logHandled('Could not update reminders', e));
    }, SYNC_DELAY_MS);
  }, []);

  // Read the permission at start and whenever the app comes back (it may have
  // been changed in the phone's settings).
  useEffect(() => {
    const refresh = () => {
      getPermission().then(setPermission, (e) => logHandled('Permission check failed', e));
    };
    refresh();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, []);

  // Re-plan when the data, the choice, the permission, the language or the user changes.
  useEffect(() => onDataChanged(scheduleSync), [scheduleSync]);
  useEffect(() => {
    scheduleSync();
  }, [scheduleSync, enabled, permission?.state, language, userId]);

  // Signed out (this provider unmounts): remove this user's reminders.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      cancelReminders().catch(() => undefined);
    },
    [],
  );

  // Tapping a notification opens the right screen (also when it started the app).
  useEffect(() => {
    const last = Notifications.getLastNotificationResponse();
    if (last) {
      openFromNotification(last);
      Notifications.clearLastNotificationResponse();
    }
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      openFromNotification(response);
      Notifications.clearLastNotificationResponse();
    });
    return () => sub.remove();
  }, []);

  /** Ask the OS; if it says "never ask again", offer to open the phone's settings. */
  const ensurePermission = useCallback(async (): Promise<boolean> => {
    let current = permission ?? (await getPermission());
    if (current.state !== 'granted' && current.canAskAgain) current = await requestPermission(t);
    setPermission(current);
    if (current.state === 'granted') return true;
    Alert.alert(t('reminders.blocked.title'), t('reminders.blocked.message'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('reminders.blocked.openSettings'), onPress: () => void Linking.openSettings() },
    ]);
    return false;
  }, [permission, t]);

  const setEnabled = useCallback(
    async (on: boolean) => {
      if (on && !(await ensurePermission())) return;
      storage.set(StorageKeys.reminders, on ? 'on' : 'off');
      setEnabledState(on);
    },
    [ensurePermission],
  );

  const sendTest = useCallback(async () => {
    if (!(await ensurePermission())) return false;
    await sendTestNotification(t);
    return true;
  }, [ensurePermission, t]);

  const askAfterFirstAsset = useCallback(() => {
    if (storage.get(StorageKeys.remindersAsked)) return;
    storage.set(StorageKeys.remindersAsked, '1');
    getPermission()
      .then((current) => {
        if (current.state !== 'undetermined') return;
        Alert.alert(t('reminders.ask.title'), t('reminders.ask.message'), [
          { text: t('reminders.ask.notNow'), style: 'cancel' },
          {
            text: t('reminders.ask.turnOn'),
            onPress: () => {
              requestPermission(t).then(setPermission, (e) => logHandled('Permission request failed', e));
            },
          },
        ]);
      })
      .catch((e) => logHandled('Permission check failed', e));
  }, [t]);

  return (
    <RemindersContext.Provider value={{ enabled, permission, setEnabled, sendTest, askAfterFirstAsset }}>
      {children}
    </RemindersContext.Provider>
  );
}

export function useReminders(): RemindersContextValue {
  const ctx = useContext(RemindersContext);
  if (!ctx) throw new Error('useReminders must be used inside <RemindersProvider>');
  return ctx;
}

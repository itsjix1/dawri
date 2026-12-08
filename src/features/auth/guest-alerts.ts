import type { TFunction } from 'i18next';
import { Alert } from 'react-native';

/**
 * A guest's data belongs to their guest user. Signing in to another account or signing
 * out leaves that user behind for good, so we always ask first: data is never lost silently.
 */

/** "Switch to an existing account? Your guest data on this phone will not come along." */
export function confirmSwitchAccount(t: TFunction): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      t('guest.switchConfirm.title'),
      t('guest.switchConfirm.message'),
      [
        { text: t('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
        { text: t('guest.switchConfirm.confirm'), style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

export type GuestSignOutChoice = 'cancel' | 'createAccount' | 'signOut';

/** "Sign out? As a guest, your assets and tasks will be lost." */
export function confirmGuestSignOut(t: TFunction): Promise<GuestSignOutChoice> {
  return new Promise((resolve) => {
    Alert.alert(
      t('guest.signOutConfirm.title'),
      t('guest.signOutConfirm.message'),
      [
        { text: t('common.cancel'), style: 'cancel', onPress: () => resolve('cancel') },
        { text: t('guest.createAccount'), onPress: () => resolve('createAccount') },
        { text: t('guest.signOutConfirm.confirm'), style: 'destructive', onPress: () => resolve('signOut') },
      ],
      { cancelable: true, onDismiss: () => resolve('cancel') },
    );
  });
}

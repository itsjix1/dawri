import { Link, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { AuthHeader } from '@/components/auth-header';
import { Button } from '@/components/button';
import { GoogleButton } from '@/components/google-button';
import { OrDivider } from '@/components/or-divider';
import { Card } from '@/components/card';
import { ErrorState } from '@/components/error-state';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { authErrorMessage } from '@/features/auth/errors';
import { confirmSwitchAccount } from '@/features/auth/guest-alerts';
import { useGoogleSignIn } from '@/features/auth/use-google-sign-in';
import { isValidEmail } from '@/features/auth/validation';
import { errorDetail } from '@/lib/errors';
import { useAuth } from '@/providers/auth-provider';
import { useLanguage } from '@/providers/language-provider';
import { spacing } from '@/theme';

export default function SignInScreen() {
  const { t } = useTranslation();
  const { signIn, isGuest, guestError, retryGuest } = useAuth();
  const { isRTL } = useLanguage();
  // Set by the sign-up screen when the user still has to confirm their email.
  const { confirm } = useLocalSearchParams<{ confirm?: string }>();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const google = useGoogleSignIn(() => setFormError(null));

  const onGoogle = async () => {
    if (isGuest && !(await confirmSwitchAccount(t))) return;
    await google.start();
  };

  const onSubmit = async () => {
    setFormError(null);
    if (!isValidEmail(email)) {
      setEmailError(t('auth.errors.emailInvalid'));
      return;
    }
    setEmailError(null);
    // A guest's data stays with the guest user: ask before switching accounts.
    if (isGuest && !(await confirmSwitchAccount(t))) return;
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
      // No navigation needed: the root layout sees the new session and shows the app.
    } catch (e) {
      setFormError(authErrorMessage(e, t));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      {isGuest && router.canGoBack() ? (
        <IconButton
          icon={isRTL ? 'arrow-forward' : 'arrow-back'}
          accessibilityLabel={t('common.back')}
          onPress={() => router.back()}
        />
      ) : null}
      <AuthHeader title={t('auth.welcomeBack')} />

      {guestError ? (
        <ErrorState
          title={t('guest.startError.title')}
          message={authErrorMessage(guestError, t)}
          detail={errorDetail(guestError)}
          onRetry={retryGuest}
        />
      ) : null}

      {isGuest ? (
        <Card>
          <AppText variant="label">{t('guest.signInWarning.title')}</AppText>
          <AppText color="textMuted">{t('guest.signInWarning.message')}</AppText>
          <Button
            title={t('guest.createAccount')}
            variant="secondary"
            onPress={() => router.replace('/account/create')}
          />
        </Card>
      ) : null}

      {confirm ? (
        <Card>
          <AppText color="success">{t('auth.checkEmail')}</AppText>
        </Card>
      ) : null}

      <TextField
        label={t('auth.email')}
        value={email}
        onChangeText={setEmail}
        error={emailError}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
      />
      <TextField
        label={t('auth.password')}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        onSubmitEditing={onSubmit}
      />

      <Button
        title={t('auth.signIn')}
        onPress={onSubmit}
        loading={submitting}
        disabled={google.loading}
      />

      <OrDivider />
      <GoogleButton onPress={onGoogle} loading={google.loading} disabled={submitting} />

      {formError || google.error ? (
        <AppText color="danger" style={styles.center}>
          {formError ?? google.error}
        </AppText>
      ) : null}

      <View style={styles.footer}>
        <AppText color="textMuted">{t('auth.noAccount')}</AppText>
        {/* Guests "create an account" by upgrading, which keeps their data. */}
        <Link href={isGuest ? '/account/create' : '/sign-up'} replace>
          <AppText variant="label" color="accentText">
            {t('auth.signUp')}
          </AppText>
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  footer: {
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'center',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
});

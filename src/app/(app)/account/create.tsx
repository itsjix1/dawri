import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ErrorState } from '@/components/error-state';
import { GoogleButton } from '@/components/google-button';
import { LoadingState } from '@/components/loading-state';
import { OrDivider } from '@/components/or-divider';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import {
  addEmailToGuest,
  fetchCurrentUser,
  finishEmailUpgrade,
  hasPendingPassword,
  linkGoogle,
} from '@/features/auth/api';
import { authErrorMessage, isAccountConflict } from '@/features/auth/errors';
import { isValidEmail, isValidPassword } from '@/features/auth/validation';
import { errorDetail, friendlyError } from '@/lib/errors';
import { useAuth } from '@/providers/auth-provider';
import { radius, spacing, useTheme } from '@/theme';

/**
 * Turns a guest into a real account WITHOUT changing their user id, so every asset and
 * task they created stays. Google = link the Google account to this user. Email = add
 * the email, wait for the confirmation link, then choose a password.
 */
type Stage =
  | { kind: 'loading' }
  | { kind: 'choose' }
  | { kind: 'verify'; email: string }
  | { kind: 'password'; email: string }
  | { kind: 'done' };

/** Asks the server where this user is in the upgrade (works after an app restart too). */
async function loadStage(): Promise<Stage> {
  const user = await fetchCurrentUser();
  if (!user) return { kind: 'choose' };
  if (user.new_email) return { kind: 'verify', email: user.new_email };
  if (user.email && hasPendingPassword(user)) return { kind: 'password', email: user.email };
  return user.is_anonymous ? { kind: 'choose' } : { kind: 'done' };
}

export default function CreateAccountScreen() {
  const { t } = useTranslation();
  const { session, refreshProfile } = useAuth();
  const [stage, setStage] = useState<Stage>({ kind: 'loading' });
  const [loadError, setLoadError] = useState<unknown>(null);

  const check = useCallback(
    () =>
      loadStage().then(
        (next) => {
          setLoadError(null);
          setStage(next);
        },
        (e: unknown) => setLoadError(e),
      ),
    [],
  );

  // On open, and whenever the session changes (e.g. the email link opened the app).
  const accessToken = session?.access_token;
  useEffect(() => {
    let cancelled = false;
    loadStage().then(
      (next) => !cancelled && setStage(next),
      (e: unknown) => !cancelled && setLoadError(e),
    );
    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  // While waiting for the email link: check again when the user comes back to the app.
  const waiting = stage.kind === 'verify';
  useEffect(() => {
    if (!waiting) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => sub.remove();
  }, [waiting, check]);

  const finished = async () => {
    await refreshProfile().catch(() => undefined);
    setStage({ kind: 'done' });
  };

  if (loadError) {
    return (
      <Screen edges={['bottom']}>
        <ErrorState
          title={t('errors.loadTitle')}
          message={friendlyError(loadError, t)}
          detail={errorDetail(loadError)}
          onRetry={() => {
            setLoadError(null);
            void check();
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']}>
      {stage.kind === 'loading' ? <LoadingState /> : null}
      {stage.kind === 'choose' ? (
        <ChooseStep
          onEmailSent={(email, applied) =>
            setStage(applied ? { kind: 'password', email } : { kind: 'verify', email })
          }
          onLinked={finished}
        />
      ) : null}
      {stage.kind === 'verify' ? (
        <VerifyStep email={stage.email} onCheck={check} onChangeEmail={() => setStage({ kind: 'choose' })} />
      ) : null}
      {stage.kind === 'password' ? <PasswordStep email={stage.email} onDone={finished} /> : null}
      {stage.kind === 'done' ? <DoneStep /> : null}
    </Screen>
  );
}

// ---------------------------------------------------------------------------------

function ChooseStep({
  onEmailSent,
  onLinked,
}: {
  onEmailSent: (email: string, applied: boolean) => void;
  onLinked: () => void;
}) {
  const { t } = useTranslation();
  const { profile, updateProfile } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<{ fullName?: string; email?: string }>({});
  const [busy, setBusy] = useState<'email' | 'google' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<'email' | 'google' | null>(null);

  const fail = (e: unknown, via: 'email' | 'google') => {
    if (isAccountConflict(e)) setConflict(via);
    else setError(authErrorMessage(e, t));
  };

  const onGoogle = async () => {
    setError(null);
    setConflict(null);
    setBusy('google');
    try {
      if (await linkGoogle()) onLinked();
    } catch (e) {
      fail(e, 'google');
    } finally {
      setBusy(null);
    }
  };

  const onEmail = async () => {
    setError(null);
    setConflict(null);
    const next: typeof errors = {};
    if (!fullName.trim()) next.fullName = t('auth.errors.nameRequired');
    if (!isValidEmail(email)) next.email = t('auth.errors.emailInvalid');
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setBusy('email');
    try {
      const name = fullName.trim();
      if (name !== profile?.full_name) await updateProfile({ full_name: name });
      const applied = await addEmailToGuest(email.trim(), name);
      onEmailSent(email.trim(), applied);
    } catch (e) {
      fail(e, 'email');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <View style={styles.intro}>
        <AppText variant="title">{t('guest.upgrade.title')}</AppText>
        <AppText color="textMuted">{t('guest.upgrade.message')}</AppText>
      </View>

      {conflict ? <ConflictCard via={conflict} /> : null}

      <GoogleButton onPress={onGoogle} loading={busy === 'google'} disabled={busy === 'email'} />
      <OrDivider />
      <TextField
        label={t('auth.fullName')}
        value={fullName}
        onChangeText={setFullName}
        error={errors.fullName}
        autoComplete="name"
        textContentType="name"
      />
      <TextField
        label={t('auth.email')}
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        onSubmitEditing={onEmail}
      />
      <Button
        title={t('guest.upgrade.continueEmail')}
        onPress={onEmail}
        loading={busy === 'email'}
        disabled={busy === 'google'}
      />
      {error ? (
        <AppText color="danger" style={styles.center}>
          {error}
        </AppText>
      ) : null}
    </>
  );
}

/** "That account already exists": explain, keep the guest data, offer a clear choice. */
function ConflictCard({ via }: { via: 'email' | 'google' }) {
  const { t } = useTranslation();
  return (
    <Card accessibilityRole="alert">
      <AppText variant="heading">{t(`guest.conflict.title.${via}`)}</AppText>
      <AppText>{t('guest.conflict.message')}</AppText>
      <AppText color="textMuted">{t('guest.conflict.options')}</AppText>
      <Button title={t('guest.conflict.signIn')} variant="ghost" onPress={() => router.push('/sign-in')} />
    </Card>
  );
}

function VerifyStep({
  email,
  onCheck,
  onChangeEmail,
}: {
  email: string;
  onCheck: () => Promise<void>;
  onChangeEmail: () => void;
}) {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const onConfirmed = async () => {
    setChecking(true);
    setNote(null);
    await onCheck();
    // Still on this step = not confirmed yet (the screen moves on otherwise).
    setNote(t('guest.verify.notYet'));
    setChecking(false);
  };

  const onResend = async () => {
    setResending(true);
    setNote(null);
    try {
      await addEmailToGuest(email, profile?.full_name ?? '');
      setNote(t('guest.verify.resent'));
    } catch (e) {
      setNote(authErrorMessage(e, t));
    } finally {
      setResending(false);
    }
  };

  return (
    <>
      <StepIcon icon="mail-unread" />
      <AppText variant="title" style={styles.center}>
        {t('guest.verify.title')}
      </AppText>
      <AppText color="textMuted" style={styles.center}>
        {t('guest.verify.message', { email })}
      </AppText>
      <Button title={t('guest.verify.done')} onPress={onConfirmed} loading={checking} />
      {note ? (
        <AppText color="textMuted" style={styles.center}>
          {note}
        </AppText>
      ) : null}
      <Button title={t('guest.verify.resend')} variant="ghost" onPress={onResend} loading={resending} />
      <Button title={t('guest.verify.changeEmail')} variant="ghost" onPress={onChangeEmail} />
    </>
  );
}

function PasswordStep({ email, onDone }: { email: string; onDone: () => void }) {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSave = async () => {
    setError(null);
    if (!isValidPassword(password)) {
      setFieldError(t('auth.errors.passwordShort'));
      return;
    }
    setFieldError(null);
    setSaving(true);
    try {
      await finishEmailUpgrade(password);
      onDone();
    } catch (e) {
      setError(authErrorMessage(e, t));
      setSaving(false);
    }
  };

  return (
    <>
      <StepIcon icon="checkmark-circle" />
      <AppText variant="title" style={styles.center}>
        {t('guest.password.title')}
      </AppText>
      <AppText color="textMuted" style={styles.center}>
        {t('guest.password.message', { email })}
      </AppText>
      <TextField
        label={t('auth.password')}
        value={password}
        onChangeText={setPassword}
        error={fieldError}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        onSubmitEditing={onSave}
      />
      <Button title={t('guest.password.save')} onPress={onSave} loading={saving} />
      {error ? (
        <AppText color="danger" style={styles.center}>
          {error}
        </AppText>
      ) : null}
    </>
  );
}

function DoneStep() {
  const { t } = useTranslation();
  return (
    <>
      <StepIcon icon="cloud-done" />
      <AppText variant="title" style={styles.center}>
        {t('guest.done.title')}
      </AppText>
      <AppText color="textMuted" style={styles.center}>
        {t('guest.done.message')}
      </AppText>
      <Button title={t('guest.done.button')} onPress={() => router.back()} />
    </>
  );
}

function StepIcon({ icon }: { icon: keyof typeof Ionicons.glyphMap }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.icon, { backgroundColor: colors.primary }]}>
      <Ionicons name={icon} size={32} color={colors.onPrimary} />
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { gap: spacing.xs },
  center: { textAlign: 'center' },
  icon: {
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginTop: spacing.lg,
  },
});

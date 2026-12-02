import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { THEME } from '../lib/theme';
import { subscribeToNewsletter } from '../lib/api';

type Status = { kind: 'idle' } | { kind: 'sending' } | { kind: 'done' | 'error'; message: string };

/** "This Week in Der Town" signup card — mirrors the website footer form. */
export function NewsletterSignup() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const shownAt = useRef(Date.now());

  const submit = async () => {
    if (status.kind === 'sending') return;
    setStatus({ kind: 'sending' });
    try {
      const message = await subscribeToNewsletter(email.trim(), Date.now() - shownAt.current);
      setStatus({ kind: 'done', message });
      setEmail('');
    } catch (err: unknown) {
      setStatus({ kind: 'error', message: (err as Error).message });
    }
  };

  const sending = status.kind === 'sending';

  return (
    <View style={styles.card}>
      <Text style={styles.title}>This Week in Der Town</Text>
      <Text style={styles.subtitle}>Next week's events in your inbox every Thursday.</Text>
      <View style={styles.row}>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          placeholderTextColor={THEME.textMuted}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={submit}
          editable={!sending}
          accessibilityLabel="Email address"
        />
        <TouchableOpacity
          style={[styles.button, (sending || !email.trim()) && styles.buttonDisabled]}
          onPress={submit}
          disabled={sending || !email.trim()}
          activeOpacity={0.7}
          accessibilityRole="button"
        >
          {sending ? (
            <ActivityIndicator size="small" color={THEME.onAccent} />
          ) : (
            <Text style={styles.buttonText}>Subscribe</Text>
          )}
        </TouchableOpacity>
      </View>
      {(status.kind === 'done' || status.kind === 'error') && (
        <Text
          style={[styles.status, status.kind === 'error' && styles.statusError]}
          accessibilityLiveRegion="polite"
        >
          {status.message}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    margin: 16,
    padding: 16,
    backgroundColor: THEME.cardBackground,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    gap: 4,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.textPrimary,
  },
  subtitle: {
    fontSize: 13,
    color: THEME.textSecondary,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: THEME.feedBackground,
    color: THEME.textPrimary,
    fontSize: 15,
  },
  button: {
    height: 44,
    minWidth: 96,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: THEME.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
    color: THEME.onAccent,
  },
  status: {
    marginTop: 8,
    fontSize: 13,
    color: THEME.textSecondary,
  },
  statusError: {
    color: THEME.errorRed,
  },
});

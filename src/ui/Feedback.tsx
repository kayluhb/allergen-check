import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from './Button';
import { Sheet } from './Sheet';
import { colors, radius, space, type } from './theme';

type ConfirmOptions = { title: string; message?: string; confirmLabel: string; destructive?: boolean };
type ToastOptions = { actionLabel?: string; onAction?: () => void };
type Toast = ToastOptions & { id: number; message: string };

type Feedback = {
  /** Asks in a bottom sheet. Resolves true only if the person taps the confirm button. */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  toast: (message: string, options?: ToastOptions) => void;
};

const FeedbackContext = createContext<Feedback | null>(null);

export function useFeedback(): Feedback {
  const value = useContext(FeedbackContext);
  if (!value) throw new Error('useFeedback must be used inside FeedbackProvider');
  return value;
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ConfirmOptions | null>(null);
  // Kept after answering so the sheet's content stays on screen while it slides away.
  const [sheet, setSheet] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const [current, setCurrent] = useState<Toast | null>(null);
  const nextId = useRef(0);

  const confirm = useCallback((options: ConfirmOptions) => {
    resolver.current?.(false);
    setRequest(options);
    setSheet(options);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const answer = (ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setRequest(null);
  };

  const toast = useCallback((message: string, options: ToastOptions = {}) => {
    nextId.current += 1;
    setCurrent({ id: nextId.current, message, ...options });
  }, []);

  const clearToast = useCallback(() => setCurrent(null), []);
  const value = useMemo(() => ({ confirm, toast }), [confirm, toast]);

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <Sheet visible={request !== null} onClose={() => answer(false)}>
        {sheet ? (
          <>
            <View style={styles.copy}>
              <Text style={type.title}>{sheet.title}</Text>
              {sheet.message ? <Text style={[type.body, styles.message]}>{sheet.message}</Text> : null}
            </View>
            <View style={styles.actions}>
              <Button title={sheet.confirmLabel} variant={sheet.destructive ? 'danger' : 'primary'} onPress={() => answer(true)} />
              <Button title="Cancel" variant="ghost" onPress={() => answer(false)} />
            </View>
          </>
        ) : null}
      </Sheet>
      {current ? <ToastView key={current.id} toast={current} onDone={clearToast} /> : null}
    </FeedbackContext.Provider>
  );
}

function ToastView({ toast, onDone }: { toast: Toast; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const [progress] = useState(() => new Animated.Value(0));

  const hide = useCallback(() => {
    Animated.timing(progress, { toValue: 0, duration: 160, useNativeDriver: true }).start(onDone);
  }, [progress, onDone]);

  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const timer = setTimeout(hide, toast.actionLabel ? 6000 : 3500);
    return () => clearTimeout(timer);
  }, [progress, hide, toast.actionLabel]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });

  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[styles.toast, { bottom: insets.bottom + space.lg, opacity: progress, transform: [{ translateY }] }]}
    >
      <Text style={styles.toastText}>{toast.message}</Text>
      {toast.actionLabel ? (
        <Text
          accessibilityRole="button"
          style={styles.toastAction}
          onPress={() => {
            toast.onAction?.();
            hide();
          }}
        >
          {toast.actionLabel}
        </Text>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  copy: { gap: space.sm },
  message: { color: colors.muted },
  actions: { gap: space.xs },
  toast: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.text,
    borderRadius: radius.md,
    paddingVertical: 14,
    paddingHorizontal: space.lg,
  },
  toastText: { flex: 1, color: 'white', fontSize: 15, lineHeight: 20 },
  toastAction: { color: '#AEB6FF', fontSize: 15, fontWeight: '700', paddingVertical: 4, paddingHorizontal: 4 },
});

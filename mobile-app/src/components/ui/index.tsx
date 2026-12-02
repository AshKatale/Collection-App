import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleProp,
  StyleSheet,
  TextInput,
  TextInputProps,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { AppText, FONT } from './text';
import { radius, useTheme } from '@/theme';

export { AppText } from './text';
export { toast, Toaster } from './toast';
export { confirm } from './confirm';
export type FeatherName = keyof typeof Feather.glyphMap;

export const Icon = ({ name, size = 20, color = 'text' }: { name: FeatherName; size?: number; color?: string }) => {
  const theme = useTheme();
  return <Feather name={name} size={size} color={(theme as any)[color] ?? color} />;
};

/* ───────── Card ───────── */
export function Card({ children, style, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const theme = useTheme();
  const base: ViewStyle = { backgroundColor: theme.card, borderRadius: radius.xl, borderWidth: 1, borderColor: theme.border, padding: 16 };
  if (onPress) return <Pressable onPress={onPress} style={({ pressed }) => [base, pressed && { opacity: 0.85 }, style]}>{children}</Pressable>;
  return <View style={[base, style]}>{children}</View>;
}

/* ───────── Button ───────── */
type BtnVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  small,
  style,
  full,
}: {
  title: string;
  onPress?: () => void;
  variant?: BtnVariant;
  icon?: FeatherName;
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  full?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const map = {
    primary: { bg: theme.primary, fg: theme.onPrimary, border: theme.primary },
    secondary: { bg: theme.cardAlt, fg: theme.text, border: theme.cardAlt },
    outline: { bg: 'transparent', fg: theme.primary, border: theme.primary },
    danger: { bg: theme.danger, fg: '#fff', border: theme.danger },
    ghost: { bg: 'transparent', fg: theme.primary, border: 'transparent' },
  }[variant];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        {
          backgroundColor: map.bg,
          borderColor: map.border,
          borderWidth: 1,
          borderRadius: radius.lg,
          paddingVertical: small ? 8 : 13,
          paddingHorizontal: small ? 12 : 18,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: off ? 0.5 : pressed ? 0.85 : 1,
          alignSelf: full ? 'stretch' : undefined,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={map.fg} /> : icon ? <Feather name={icon} size={small ? 15 : 18} color={map.fg} /> : null}
      <AppText weight="semibold" size={small ? 13 : 15} color={map.fg}>
        {title}
      </AppText>
    </Pressable>
  );
}

/* ───────── Inputs ───────── */
/** Inside a bottom sheet: lets a focused field ask the sheet to keep it clear of the keyboard. */
type ViewRef = React.ComponentRef<typeof View>;
const SheetFocusContext = createContext<((field: ViewRef) => void) | null>(null);

export function Field({
  label,
  error,
  hint,
  right,
  style,
  ...rest
}: TextInputProps & { label?: string; error?: string | null; hint?: string; right?: React.ReactNode }) {
  const theme = useTheme();
  const [focus, setFocus] = useState(false);
  const box = useRef<ViewRef>(null);
  const revealInSheet = useContext(SheetFocusContext);
  // A fixed-width box (e.g. the amount editor inside a row) must not also ask to "grow to fill":
  // flex wins over width, and in a row without a set width the box would collapse to its padding.
  const fixedWidth = StyleSheet.flatten(style)?.width !== undefined;
  return (
    <View ref={box} style={{ gap: 4 }}>
      {label ? (
        <AppText size={13} weight="semibold" color="textMuted">
          {label}
        </AppText>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <TextInput
          placeholderTextColor={theme.textFaint}
          {...rest}
          onFocus={(e) => {
            setFocus(true);
            if (box.current) revealInSheet?.(box.current);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocus(false);
            rest.onBlur?.(e);
          }}
          style={[
            {
              ...(fixedWidth ? null : { flex: 1 }),
              fontFamily: FONT.medium,
              fontSize: 16,
              color: theme.text,
              backgroundColor: theme.input,
              borderWidth: focus ? 2 : 1,
              borderColor: error ? theme.danger : focus ? theme.primary : theme.border,
              borderRadius: radius.lg,
              paddingHorizontal: 12,
              paddingVertical: Platform.OS === 'ios' ? 12 : 9,
              minHeight: 46,
            },
            style,
          ]}
        />
        {right ? <View style={{ position: 'absolute', right: 8 }}>{right}</View> : null}
      </View>
      {error ? (
        <AppText size={12} color="danger">
          {error}
        </AppText>
      ) : hint ? (
        <AppText size={12} color="textMuted">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

/* ───────── Badge / chips ───────── */
export function Badge({ text, bg, fg }: { text: string; bg: string; fg: string }) {
  return (
    <View style={{ backgroundColor: bg, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 1, alignSelf: 'flex-start' }}>
      <AppText size={11} weight="semibold" color={fg}>
        {text}
      </AppText>
    </View>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { key: T; label: string }[]; onChange: (k: T) => void }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: 8,
              borderRadius: radius.lg,
              borderWidth: 1,
              backgroundColor: on ? theme.primary : theme.card,
              borderColor: on ? theme.primary : theme.border,
            }}
          >
            <AppText size={13} weight="semibold" color={on ? theme.onPrimary : theme.textMuted} numberOfLines={1}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ───────── Screen scaffolding ───────── */
export function ScreenHeader({ title, subtitle, back, right, onBack }: { title: string; subtitle?: string; back?: boolean; right?: React.ReactNode; onBack?: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: theme.header, paddingTop: insets.top + 8, paddingBottom: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {back ? (
        <Pressable onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} hitSlop={10} accessibilityLabel="Back" style={{ padding: 4 }}>
          <Feather name="arrow-left" size={24} color="#fff" />
        </Pressable>
      ) : null}
      <View style={{ flex: 1, paddingLeft: back ? 0 : 4 }}>
        <AppText size={19} weight="bold" color="#ffffff" numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText size={12} color="rgba(255,255,255,0.8)" numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function Screen({
  title,
  subtitle,
  back,
  right,
  children,
  scroll = true,
  onRefresh,
  refreshing,
  banner,
  padded = true,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  right?: React.ReactNode;
  children: React.ReactNode;
  scroll?: boolean;
  onRefresh?: () => void | Promise<void>;
  refreshing?: boolean;
  banner?: React.ReactNode;
  padded?: boolean;
}) {
  const theme = useTheme();
  const [pulling, setPulling] = useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScreenHeader title={title} subtitle={subtitle} back={back} right={right} />
      {banner}
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: padded ? 14 : 0, paddingBottom: 40, gap: 12 }}
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={!!refreshing || pulling}
                onRefresh={async () => {
                  setPulling(true);
                  try {
                    await onRefresh();
                  } finally {
                    setPulling(false);
                  }
                }}
                tintColor={theme.primary}
              />
            ) : undefined
          }
        >
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>{children}</View>
      )}
    </View>
  );
}

/* ───────── Bottom sheet ───────── */
/**
 * Android: a Modal is its own window and (with edge-to-edge) is NOT resized for the keyboard, so a field
 * near the bottom ends up hidden behind it. When a field is focused the sheet therefore grows to the full
 * screen and scrolls that field to the top, well above any keyboard. This needs no keyboard measurements,
 * so it behaves the same on every phone. iOS uses KeyboardAvoidingView.
 */
export function Sheet({
  visible,
  onClose,
  title,
  children,
  resetKey,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  /** Change this when the sheet stays open but shows something new: it goes back to normal size, scrolled to the top. */
  resetKey?: string;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [typing, setTyping] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const content = useRef<ViewRef>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // start as a normal bottom sheet every time it is opened
  const [wasVisible, setWasVisible] = useState(visible);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (!visible) setTyping(false);
  }
  const [shownKey, setShownKey] = useState(resetKey);
  if (shownKey !== resetKey) {
    setShownKey(resetKey);
    setTyping(false);
  }
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [resetKey]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const reveal = useCallback((field: ViewRef) => {
    if (Platform.OS !== 'android') return;
    setTyping(true);
    if (timer.current) clearTimeout(timer.current);
    // wait for the sheet to take its new size before measuring
    timer.current = setTimeout(() => {
      if (!content.current) return;
      field.measureLayout(
        content.current,
        (_x: number, y: number) => scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: true }),
        () => undefined
      );
    }, 150);
  }, []);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable
          style={[{ backgroundColor: theme.overlay }, typing ? { height: insets.top + 8 } : { flex: 1 }]}
          onPress={() => (Keyboard.dismiss(), onClose())}
        />
        <View
          style={[
            {
              backgroundColor: theme.card,
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              paddingBottom: Math.max(insets.bottom, 12),
            },
            typing ? { flex: 1 } : { maxHeight: '88%' },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, paddingBottom: 8 }}>
            <AppText size={17} weight="bold" style={{ flex: 1 }} numberOfLines={2}>
              {title}
            </AppText>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
              <Feather name="x" size={22} color={theme.textMuted} />
            </Pressable>
          </View>
          <ScrollView
            ref={scroll}
            keyboardShouldPersistTaps="handled"
            // the extra space lets even the last field scroll up above the keyboard
            contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: typing ? Math.round(height * 0.6) : 16 }}
          >
            <SheetFocusContext.Provider value={reveal}>
              <View ref={content} collapsable={false} style={{ gap: 12 }}>
                {children}
              </View>
            </SheetFocusContext.Provider>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/* ───────── states ───────── */
export function Banner({ kind = 'warn', children, onPress }: { kind?: 'warn' | 'info' | 'error'; children: React.ReactNode; onPress?: () => void }) {
  const theme = useTheme();
  const c = kind === 'warn' ? { bg: theme.warnSoft, fg: theme.warnText, ic: 'wifi-off' } : kind === 'error' ? { bg: theme.dangerSoft, fg: theme.danger, ic: 'alert-triangle' } : { bg: theme.blueSoft, fg: theme.blueText, ic: 'info' };
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.bg, paddingHorizontal: 14, paddingVertical: 8 }}>
      <Feather name={c.ic as any} size={16} color={c.fg} />
      <View style={{ flex: 1 }}>{typeof children === 'string' ? <AppText size={13} weight="medium" color={c.fg}>{children}</AppText> : children}</View>
    </View>
  );
  return onPress ? <Pressable onPress={onPress}>{body}</Pressable> : body;
}

export function Empty({ icon = 'inbox', title, text, action }: { icon?: FeatherName; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 20, gap: 8 }}>
      <Icon name={icon} size={36} color="textFaint" />
      <AppText weight="semibold" align="center">
        {title}
      </AppText>
      {text ? (
        <AppText size={13} color="textMuted" align="center">
          {text}
        </AppText>
      ) : null}
      {action}
    </View>
  );
}

export function Loading({ rows = 0 }: { rows?: number }) {
  const theme = useTheme();
  if (rows > 0) {
    return (
      <View style={{ gap: 12, padding: 14 }}>
        {Array.from({ length: rows }).map((_, i) => (
          <View key={i} style={{ height: 52, borderRadius: 10, backgroundColor: theme.cardAlt, opacity: 0.7 }} />
        ))}
      </View>
    );
  }
  return (
    <View style={{ padding: 30, alignItems: 'center' }}>
      <ActivityIndicator color={theme.primary} />
    </View>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, style]}>{children}</View>;
}

/** Debounce a changing value (search boxes). */
export function useDebounced<T>(value: T, ms = 200): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

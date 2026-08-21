import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from "react-native";
import { BlurView } from "expo-blur";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";
import { fileUrl } from "@/src/api";
import { colors, radius, spacing, font, shadow, STATUS_META, PRIORITY_META } from "@/src/theme";

/* ---------------- Buttons ---------------- */
export function PrimaryButton({
  title,
  onPress,
  loading,
  disabled,
  icon,
  variant = "primary",
  testID,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  icon?: string;
  variant?: "primary" | "secondary" | "danger";
  testID?: string;
}) {
  const bg =
    variant === "primary" ? colors.brandPrimary : variant === "danger" ? colors.error : colors.surfaceTertiary;
  const fg = variant === "secondary" ? colors.onSurface : variant === "danger" ? colors.onError : colors.onBrandPrimary;
  const isDisabled = disabled || loading;
  return (
    <Pressable
      testID={testID}
      onPress={() => {
        if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        onPress();
      }}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg, opacity: isDisabled ? 0.5 : pressed ? 0.9 : 1 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.btnInner}>
          {icon ? <Ionicons name={icon as any} size={18} color={fg} /> : null}
          <Text style={[styles.btnText, { color: fg }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

/* ---------------- Field ---------------- */
export function Field({
  label,
  hint,
  containerStyle,
  ...props
}: TextInputProps & { label?: string; hint?: string; containerStyle?: ViewStyle }) {
  return (
    <View style={[{ gap: spacing.xs }, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.onSurfaceMuted}
        style={[styles.input, props.multiline && { minHeight: 96, paddingTop: spacing.md }]}
        {...props}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

/* ---------------- Segmented Control ---------------- */
export function Segmented({
  options,
  value,
  onChange,
  testID,
}: {
  options: { label: string; value: string }[];
  value: string;
  onChange: (v: string) => void;
  testID?: string;
}) {
  return (
    <View style={styles.segment} testID={testID}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            testID={`${testID}-${o.value}`}
            onPress={() => {
              if (Platform.OS !== "web") Haptics.selectionAsync();
              onChange(o.value);
            }}
            style={[styles.segmentItem, active && styles.segmentItemActive]}
          >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------------- Chips ---------------- */
export function StatusChip({ status }: { status: string }) {
  const m = STATUS_META[status] || STATUS_META.pending;
  return (
    <View style={[styles.chip, { backgroundColor: m.bg }]}>
      <Ionicons name={m.icon as any} size={13} color={m.fg} />
      <Text style={[styles.chipText, { color: m.fg }]}>{m.label}</Text>
    </View>
  );
}

export function PriorityChip({ priority }: { priority: string }) {
  const m = PRIORITY_META[priority] || PRIORITY_META.medium;
  return (
    <View style={[styles.chip, { backgroundColor: m.bg }]}>
      <View style={[styles.dot, { backgroundColor: m.fg }]} />
      <Text style={[styles.chipText, { color: m.fg }]}>{m.label}</Text>
    </View>
  );
}

/* ---------------- Avatar ---------------- */
export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const initials = (name || "?")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
    >
      <Text style={[styles.avatarText, { fontSize: size * 0.38 }]}>{initials}</Text>
    </View>
  );
}

/* ---------------- Glass footer ---------------- */
export function GlassFooter({ children, bottomInset = 0 }: { children: React.ReactNode; bottomInset?: number }) {
  return (
    <BlurView intensity={Platform.OS === "android" ? 0 : 40} tint="dark" style={styles.footer}>
      <View style={[styles.footerInner, { paddingBottom: Math.max(bottomInset, spacing.md) }]}>{children}</View>
    </BlurView>
  );
}

/* ---------------- Search bar ---------------- */
export function SearchBar({
  value,
  onChange,
  placeholder = "Search",
  testID,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  testID?: string;
}) {
  return (
    <View style={styles.searchWrap}>
      <Ionicons name="search" size={18} color={colors.onSurfaceMuted} />
      <TextInput
        testID={testID}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.onSurfaceMuted}
        style={styles.searchInput}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      {value.length > 0 ? (
        <Pressable testID={`${testID}-clear`} onPress={() => onChange("")} hitSlop={8}>
          <Ionicons name="close-circle" size={18} color={colors.onSurfaceMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/* ---------------- Selfie thumbnail (with manual placeholder) ---------------- */
export function SelfieThumb({
  path,
  token,
  size = 48,
  rounded,
  testID,
}: {
  path?: string | null;
  token: string;
  size?: number;
  rounded?: number;
  testID?: string;
}) {
  const br = rounded ?? radius.sm;
  if (path) {
    return (
      <Image
        testID={testID}
        source={{ uri: fileUrl(path, token) }}
        style={{ width: size, height: size, borderRadius: br, backgroundColor: colors.surfaceTertiary }}
        contentFit="cover"
        transition={150}
      />
    );
  }
  return (
    <View
      testID={testID}
      style={{ width: size, height: size, borderRadius: br, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" }}
    >
      <Ionicons name="shield-checkmark" size={size * 0.42} color={colors.brandPrimary} />
    </View>
  );
}

/* ---------------- Empty / Card ---------------- */
export function EmptyState({ icon, title, subtitle }: { icon: string; title: string; subtitle?: string }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon as any} size={34} color={colors.brand} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptySub}>{subtitle}</Text> : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  btn: {
    height: 52,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  btnInner: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  btnText: { fontSize: font.lg, fontWeight: "700" },
  label: { fontSize: font.base, fontWeight: "600", color: colors.onSurfaceTertiary },
  hint: { fontSize: font.sm, color: colors.onSurfaceMuted },
  input: {
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    height: 52,
    fontSize: font.lg,
    color: colors.onSurface,
  },
  segment: {
    flexDirection: "row",
    backgroundColor: colors.surfaceTertiary,
    borderRadius: radius.md,
    padding: 3,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceTertiary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 44,
  },
  searchInput: { flex: 1, fontSize: font.lg, color: colors.onSurface, paddingVertical: 0 },
  segmentItem: {
    flex: 1,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm + 2,
  },
  segmentItemActive: { backgroundColor: colors.surfaceSecondary, ...shadow.card },
  segmentText: { fontSize: font.base, fontWeight: "600", color: colors.onSurfaceMuted },
  segmentTextActive: { color: colors.onSurface },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  chipText: { fontSize: font.sm, fontWeight: "700" },
  dot: { width: 7, height: 7, borderRadius: 4 },
  avatar: {
    backgroundColor: colors.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: colors.brandPrimary, fontWeight: "800" },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: Platform.OS === "android" ? colors.surfaceSecondary : "rgba(14,17,22,0.85)",
  },
  footerInner: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  empty: { alignItems: "center", justifyContent: "center", paddingVertical: spacing["3xl"], gap: spacing.md },
  emptyIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { fontSize: font.xl, fontWeight: "700", color: colors.onSurface },
  emptySub: { fontSize: font.base, color: colors.onSurfaceMuted, textAlign: "center", paddingHorizontal: spacing.xl },
});

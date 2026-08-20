import React, { useState } from "react";
import { StyleSheet, Text, View, Pressable, Platform } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAwareScrollView, KeyboardStickyView } from "react-native-keyboard-controller";
import * as Haptics from "expo-haptics";

import { useAuth } from "@/src/auth";
import { useToast } from "@/src/toast";
import { Field, PrimaryButton, Segmented } from "@/src/ui";
import { colors, spacing, font, radius } from "@/src/theme";

const HERO = "https://images.pexels.com/photos/17842832/pexels-photo-17842832.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940";

export default function Login() {
  const { login } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();

  const [role, setRole] = useState("master");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmit = async () => {
    if (!username.trim() || !password) {
      toast("Enter your username and password", "error");
      return;
    }
    setLoading(true);
    try {
      const user = await login(username.trim(), password);
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace(user.role === "master" ? "/master" : "/tech");
    } catch (e: any) {
      toast(e.message || "Login failed", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.hero}>
        <Image source={{ uri: HERO }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
        <LinearGradient
          colors={["rgba(28,28,30,0.1)", "rgba(28,28,30,0.55)", colors.surface]}
          locations={[0, 0.6, 1]}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.heroText, { paddingTop: insets.top + spacing.xl }]}>
          <View style={styles.badge}>
            <Ionicons name="construct" size={16} color={colors.onBrandPrimary} />
            <Text style={styles.badgeText}>FieldForce</Text>
          </View>
          <Text style={styles.heroTitle}>Dispatch work.{"\n"}Capture results.</Text>
        </View>
      </View>

      <KeyboardAwareScrollView
        style={styles.form}
        contentContainerStyle={{ padding: spacing.xl, paddingBottom: 140 }}
        bottomOffset={90}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.welcome}>Sign in</Text>
        <Text style={styles.sub}>Select your role and enter your credentials.</Text>

        <View style={{ height: spacing.lg }} />
        <Segmented
          testID="login-role-segment"
          options={[
            { label: "Master", value: "master" },
            { label: "Technician", value: "technician" },
          ]}
          value={role}
          onChange={setRole}
        />

        <View style={{ height: spacing.xl }} />
        <Field
          label="Username"
          testID="login-username-input"
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="e.g. master"
          returnKeyType="next"
        />
        <View style={{ height: spacing.lg }} />
        <Field
          label="Password"
          testID="login-password-input"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Your password"
          returnKeyType="done"
          onSubmitEditing={onSubmit}
        />

        {role === "technician" ? (
          <View style={styles.note}>
            <Ionicons name="information-circle-outline" size={16} color={colors.info} />
            <Text style={styles.noteText}>Your account is created by your master admin.</Text>
          </View>
        ) : null}
      </KeyboardAwareScrollView>

      <KeyboardStickyView offset={{ closed: 0, opened: 0 }}>
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <PrimaryButton title="Sign in" onPress={onSubmit} loading={loading} testID="login-submit-button" />
        </View>
      </KeyboardStickyView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  hero: { height: 300 },
  heroText: { flex: 1, paddingHorizontal: spacing.xl, justifyContent: "flex-start", gap: spacing.md },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  badgeText: { color: colors.onBrandPrimary, fontWeight: "800", fontSize: font.base },
  heroTitle: { color: "#FFFFFF", fontSize: 30, fontWeight: "800", lineHeight: 36 },
  form: { flex: 1 },
  welcome: { fontSize: font["2xl"], fontWeight: "800", color: colors.onSurface },
  sub: { fontSize: font.base, color: colors.onSurfaceMuted, marginTop: spacing.xs },
  note: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.lg,
    backgroundColor: colors.surfaceTertiary,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  noteText: { flex: 1, color: colors.onSurfaceTertiary, fontSize: font.sm },
  footer: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});

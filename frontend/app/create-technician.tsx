import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAwareScrollView, KeyboardStickyView } from "react-native-keyboard-controller";

import { apiJson } from "@/src/api";
import { useToast } from "@/src/toast";
import { Field, PrimaryButton } from "@/src/ui";
import { colors, spacing, font } from "@/src/theme";

export default function CreateTechnician() {
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string; name?: string; username?: string }>();
  const editing = !!params.id;

  const [name, setName] = useState((params.name as string) || "");
  const [username, setUsername] = useState((params.username as string) || "");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const onSave = async () => {
    if (!name.trim() || !username.trim()) {
      toast("Enter name and username", "error");
      return;
    }
    if (!editing && password.length < 4) {
      toast("Password must be at least 4 characters", "error");
      return;
    }
    if (editing && password.length > 0 && password.length < 4) {
      toast("Password must be at least 4 characters", "error");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        const payload: any = { name: name.trim(), username: username.trim().toLowerCase() };
        if (password.length > 0) payload.password = password;
        await apiJson(`/technicians/${params.id}`, { method: "PUT", body: JSON.stringify(payload) });
        toast("Technician updated", "success");
      } else {
        await apiJson("/technicians", {
          method: "POST",
          body: JSON.stringify({ name: name.trim(), username: username.trim().toLowerCase(), password }),
        });
        toast("Technician created", "success");
      }
      router.back();
    } catch (e: any) {
      toast(e.message || "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <Text style={styles.title}>{editing ? "Edit Technician" : "New Technician"}</Text>
        <Pressable testID="close-button" onPress={() => router.back()} hitSlop={10} style={styles.close}>
          <Ionicons name="close" size={22} color={colors.onSurfaceTertiary} />
        </Pressable>
      </View>

      <KeyboardAwareScrollView
        contentContainerStyle={{ padding: spacing.xl, gap: spacing.lg, paddingBottom: 140 }}
        bottomOffset={90}
        keyboardShouldPersistTaps="handled"
      >
        <Field
          label="Full name"
          testID="tech-name-input"
          value={name}
          onChangeText={setName}
          placeholder="e.g. Sarah Wilson"
        />
        <Field
          label="Username"
          testID="tech-username-input"
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="e.g. sarah"
        />
        <Field
          label={editing ? "New password" : "Password"}
          hint={editing ? "Leave blank to keep the current password." : "Share this with the technician so they can log in."}
          testID="tech-password-input"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder={editing ? "Leave blank to keep" : "Minimum 4 characters"}
        />
      </KeyboardAwareScrollView>

      <KeyboardStickyView offset={{ closed: 0, opened: 0 }}>
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <PrimaryButton title={editing ? "Save changes" : "Create technician"} onPress={onSave} loading={saving} testID="save-technician-button" />
        </View>
      </KeyboardStickyView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  title: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface },
  close: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  footer: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});

import React, { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";

import { apiJson } from "@/src/api";
import { useToast } from "@/src/toast";
import { getCurrentLocation, openSettings } from "@/src/media";
import { Field, PrimaryButton, EmptyState } from "@/src/ui";
import { colors, spacing, font, radius, shadow } from "@/src/theme";

type Site = { id: string; name: string; latitude: number; longitude: number; radius: number };

export default function AttendanceSites() {
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();

  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [radiusM, setRadiusM] = useState("200");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [address, setAddress] = useState("");
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await apiJson<Site[]>("/sites");
      setSites(d);
    } catch (e: any) {
      toast(e.message || "Failed to load", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const capture = async () => {
    setLocating(true);
    try {
      const loc = await getCurrentLocation();
      if (loc.denied) {
        toast("Location blocked. Enable it in Settings.", "error");
        openSettings();
        return;
      }
      if (loc.canceled || loc.latitude == null) {
        toast("Location permission needed", "error");
        return;
      }
      setCoords({ lat: loc.latitude, lng: loc.longitude! });
      setAddress(loc.address || "");
      toast("Location captured", "success");
    } finally {
      setLocating(false);
    }
  };

  const save = async () => {
    if (!name.trim()) return toast("Enter a site name", "error");
    if (!coords) return toast("Capture the site location first", "error");
    setSaving(true);
    try {
      await apiJson("/sites", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          latitude: coords.lat,
          longitude: coords.lng,
          radius: parseInt(radiusM, 10) || 200,
        }),
      });
      toast("Site added", "success");
      setName("");
      setRadiusM("200");
      setCoords(null);
      setAddress("");
      load();
    } catch (e: any) {
      toast(e.message || "Failed to add site", "error");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await apiJson(`/sites/${id}`, { method: "DELETE" });
      toast("Site removed", "success");
      load();
    } catch (e: any) {
      toast(e.message || "Failed to remove", "error");
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <Text style={styles.title}>Attendance Sites</Text>
        <Pressable testID="close-button" onPress={() => router.back()} hitSlop={10} style={styles.close}>
          <Ionicons name="close" size={22} color={colors.onSurfaceTertiary} />
        </Pressable>
      </View>

      <KeyboardAwareScrollView
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}
        bottomOffset={20}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.infoBox}>
          <Ionicons name="information-circle-outline" size={18} color={colors.info} />
          <Text style={styles.infoText}>
            When sites exist, technicians can only check in within a site's radius. Leave empty to allow anywhere.
          </Text>
        </View>

        {/* Add form */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Add a site</Text>
          <Field label="Site name" testID="site-name-input" value={name} onChangeText={setName} placeholder="e.g. Main Office" />
          <Field
            label="Allowed radius (meters)"
            testID="site-radius-input"
            value={radiusM}
            onChangeText={setRadiusM}
            keyboardType="numeric"
            placeholder="200"
          />
          <Pressable testID="capture-location-button" onPress={capture} disabled={locating} style={styles.captureBtn}>
            {locating ? (
              <ActivityIndicator color={colors.brand} />
            ) : (
              <>
                <Ionicons name="locate" size={18} color={colors.brandPrimary} />
                <Text style={styles.captureText}>{coords ? "Update to current location" : "Use my current location"}</Text>
              </>
            )}
          </Pressable>
          {coords ? (
            <View style={styles.coordsBox}>
              <Ionicons name="pin" size={14} color={colors.success} />
              <Text style={styles.coordsText}>
                {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                {address ? ` · ${address}` : ""}
              </Text>
            </View>
          ) : null}
          <PrimaryButton title="Save site" onPress={save} loading={saving} testID="save-site-button" />
        </View>

        {/* List */}
        <Text style={styles.sectionTitle}>Sites ({sites.length})</Text>
        {loading ? (
          <ActivityIndicator color={colors.brand} />
        ) : sites.length === 0 ? (
          <EmptyState icon="business-outline" title="No sites yet" subtitle="Add a site to restrict where technicians can check in." />
        ) : (
          sites.map((s) => (
            <View key={s.id} style={styles.siteRow} testID={`site-row-${s.id}`}>
              <View style={styles.siteIcon}>
                <Ionicons name="business" size={20} color={colors.brandPrimary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.siteName}>{s.name}</Text>
                <Text style={styles.siteMeta}>
                  {s.radius}m radius · {s.latitude.toFixed(4)}, {s.longitude.toFixed(4)}
                </Text>
              </View>
              <Pressable testID={`delete-site-${s.id}`} onPress={() => remove(s.id)} hitSlop={8} style={styles.deleteBtn}>
                <Ionicons name="trash-outline" size={18} color={colors.error} />
              </Pressable>
            </View>
          ))
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  title: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface },
  close: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  infoBox: { flexDirection: "row", gap: spacing.sm, backgroundColor: colors.surfaceTertiary, padding: spacing.md, borderRadius: radius.md },
  infoText: { flex: 1, fontSize: font.sm, color: colors.onSurfaceTertiary, lineHeight: 18 },
  card: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, borderWidth: 1, borderColor: colors.border, ...shadow.card },
  cardTitle: { fontSize: font.lg, fontWeight: "800", color: colors.onSurface },
  captureBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, height: 48, borderRadius: radius.md, backgroundColor: colors.brandTertiary },
  captureText: { fontSize: font.base, fontWeight: "700", color: colors.brandPrimary },
  coordsBox: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.surfaceTertiary, padding: spacing.sm, borderRadius: radius.sm },
  coordsText: { flex: 1, fontSize: font.sm, color: colors.onSurfaceTertiary },
  sectionTitle: { fontSize: font.lg, fontWeight: "800", color: colors.onSurface },
  siteRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, padding: spacing.md, borderWidth: 1, borderColor: colors.border },
  siteIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" },
  siteName: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  siteMeta: { fontSize: font.sm, color: colors.onSurfaceMuted, marginTop: 2 },
  deleteBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
});

import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Platform,
} from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";

import { apiJson, uploadPhoto, fileUrl } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useToast } from "@/src/toast";
import { getCurrentLocation, takeSelfie, openSettings } from "@/src/media";
import { EmptyState } from "@/src/ui";
import { colors, spacing, font, radius, shadow } from "@/src/theme";

type Record = {
  id: string;
  date: string;
  timestamp: string;
  selfie_path: string;
  latitude?: number | null;
  longitude?: number | null;
  address?: string;
};

function timeOf(iso: string) {
  const d = new Date(iso);
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
function dayOf(dateStr: string) {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

export default function Attendance() {
  const { token } = useAuth();
  const toast = useToast();
  const insets = useSafeAreaInsets();

  const [today, setToday] = useState<{ marked: boolean; record: Record | null } | null>(null);
  const [history, setHistory] = useState<{ present_days: number; records: Record[] } | null>(null);
  const [sites, setSites] = useState<{ id: string; name: string }[]>([]);
  const [selMonth, setSelMonth] = useState(new Date().toISOString().slice(0, 7));
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [marking, setMarking] = useState(false);

  const load = useCallback(async () => {
    try {
      const [t, m, s] = await Promise.all([
        apiJson<{ marked: boolean; record: Record | null }>("/attendance/today"),
        apiJson<{ present_days: number; records: Record[] }>(`/attendance/me?month=${selMonth}`),
        apiJson<{ id: string; name: string }[]>("/sites").catch(() => []),
      ]);
      setToday(t);
      setHistory(m);
      setSites(s);
    } catch (e: any) {
      toast(e.message || "Failed to load", "error");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast, selMonth]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const mark = async () => {
    setMarking(true);
    try {
      // 1) Location (contextual permission)
      const loc = await getCurrentLocation();
      if (loc.denied) {
        toast("Location permission is blocked. Enable it in Settings.", "error");
        openSettings();
        return;
      }
      if (loc.canceled) {
        toast("Location is needed to mark attendance", "error");
        return;
      }
      // 2) Selfie
      const selfie = await takeSelfie();
      if (selfie.denied) {
        toast("Camera permission is blocked. Enable it in Settings.", "error");
        openSettings();
        return;
      }
      if (!selfie.uris.length) {
        toast("A selfie is required to mark attendance", "error");
        return;
      }
      // 3) Upload + save
      const selfiePath = await uploadPhoto(selfie.uris[0]);
      await apiJson("/attendance", {
        method: "POST",
        body: JSON.stringify({
          selfie_path: selfiePath,
          latitude: loc.latitude,
          longitude: loc.longitude,
          address: loc.address,
        }),
      });
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast("Attendance marked!", "success");
      load();
    } catch (e: any) {
      toast(e.message || "Could not mark attendance", "error");
    } finally {
      setMarking(false);
    }
  };

  const shiftMonth = (delta: number) => {
    const [y, m] = selMonth.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setSelMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };
  const monthLabelText = (() => {
    const [y, m] = selMonth.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  })();
  const isCurrent = selMonth === new Date().toISOString().slice(0, 7);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.h1}>Attendance</Text>
      </View>

      <View style={styles.monthNav}>
        <Pressable testID="tech-month-prev" onPress={() => shiftMonth(-1)} style={styles.navBtn} hitSlop={8}>
          <Ionicons name="chevron-back" size={20} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.monthText}>{monthLabelText}</Text>
        <Pressable
          testID="tech-month-next"
          onPress={() => !isCurrent && shiftMonth(1)}
          style={[styles.navBtn, isCurrent && { opacity: 0.3 }]}
          disabled={isCurrent}
          hitSlop={8}
        >
          <Ionicons name="chevron-forward" size={20} color={colors.onSurface} />
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + spacing.xl, gap: spacing.lg }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={colors.brand}
            />
          }
        >
          {sites.length > 0 ? (
            <View style={styles.sitesBanner} testID="allowed-sites-banner">
              <Ionicons name="business-outline" size={16} color={colors.brandPrimary} />
              <Text style={styles.sitesText}>
                Check-in allowed only at: {sites.map((s) => s.name).join(", ")}
              </Text>
            </View>
          ) : null}

          {!isCurrent ? null : today?.marked && today.record ? (
            <View style={styles.markedCard} testID="attendance-marked-card">
              <Image source={{ uri: fileUrl(today.record.selfie_path, token) }} style={styles.selfie} contentFit="cover" />
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.checkRow}>
                  <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                  <Text style={styles.checkText}>Marked today</Text>
                </View>
                <Text style={styles.markedTime}>{timeOf(today.record.timestamp)}</Text>
                {today.record.address ? (
                  <View style={styles.locRow}>
                    <Ionicons name="location-outline" size={13} color={colors.onSurfaceMuted} />
                    <Text style={styles.locText} numberOfLines={2}>
                      {today.record.address}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          ) : (
            <View style={styles.promptCard}>
              <View style={styles.promptIcon}>
                <Ionicons name="camera" size={28} color={colors.onBrandPrimary} />
              </View>
              <Text style={styles.promptTitle}>Mark today's attendance</Text>
              <Text style={styles.promptSub}>Take a selfie and share your location to check in.</Text>
              <Pressable
                testID="mark-attendance-button"
                onPress={mark}
                disabled={marking}
                style={({ pressed }) => [styles.markBtn, { opacity: marking ? 0.6 : pressed ? 0.9 : 1 }]}
              >
                {marking ? (
                  <ActivityIndicator color={colors.onBrandPrimary} />
                ) : (
                  <>
                    <Ionicons name="finger-print" size={20} color={colors.onBrandPrimary} />
                    <Text style={styles.markBtnText}>Check in now</Text>
                  </>
                )}
              </Pressable>
            </View>
          )}

          <View style={styles.summaryRow}>
            <Ionicons name="calendar-outline" size={18} color={colors.brand} />
            <Text style={styles.summaryText}>
              {history?.present_days ?? 0} day{(history?.present_days ?? 0) === 1 ? "" : "s"} present in {monthLabelText}
            </Text>
          </View>

          <Text style={styles.sectionTitle}>History</Text>
          {history && history.records.length === 0 ? (
            <EmptyState icon="time-outline" title="No records" subtitle="No attendance recorded for this month." />
          ) : (
            history?.records.map((r) => (
              <View key={r.id} style={styles.recordRow} testID={`attendance-record-${r.date}`}>
                <Image source={{ uri: fileUrl(r.selfie_path, token) }} style={styles.recordThumb} contentFit="cover" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.recordDate}>{dayOf(r.date)}</Text>
                  {r.address ? (
                    <Text style={styles.recordAddr} numberOfLines={1}>
                      {r.address}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.timePill}>
                  <Text style={styles.timePillText}>{timeOf(r.timestamp)}</Text>
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm },
  monthNav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  navBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  monthText: { fontSize: font.lg, fontWeight: "800", color: colors.onSurface },
  sitesBanner: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.brandTertiary, padding: spacing.md, borderRadius: radius.md },
  sitesText: { flex: 1, fontSize: font.sm, color: colors.brandPrimary, fontWeight: "600" },
  h1: { fontSize: font["2xl"], fontWeight: "800", color: colors.onSurface },
  date: { fontSize: font.base, color: colors.onSurfaceMuted, marginTop: 2 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  promptCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  promptIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  promptTitle: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface },
  promptSub: { fontSize: font.base, color: colors.onSurfaceMuted, textAlign: "center" },
  markBtn: {
    marginTop: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.brandPrimary,
    height: 52,
    borderRadius: radius.md,
    alignSelf: "stretch",
  },
  markBtnText: { color: colors.onBrandPrimary, fontSize: font.lg, fontWeight: "700" },
  markedCard: {
    flexDirection: "row",
    gap: spacing.md,
    backgroundColor: colors.brandTertiary,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.brandSecondary,
  },
  selfie: { width: 72, height: 72, borderRadius: radius.md, backgroundColor: colors.surfaceTertiary },
  checkRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  checkText: { fontSize: font.base, fontWeight: "800", color: colors.success },
  markedTime: { fontSize: font["2xl"], fontWeight: "800", color: colors.onSurface },
  locRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  locText: { flex: 1, fontSize: font.sm, color: colors.onSurfaceMuted },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceTertiary,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  summaryText: { fontSize: font.base, fontWeight: "700", color: colors.onSurfaceTertiary },
  sectionTitle: { fontSize: font.lg, fontWeight: "800", color: colors.onSurface },
  recordRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  recordThumb: { width: 48, height: 48, borderRadius: radius.sm, backgroundColor: colors.surfaceTertiary },
  recordDate: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  recordAddr: { fontSize: font.sm, color: colors.onSurfaceMuted, marginTop: 2 },
  timePill: { backgroundColor: colors.brandTertiary, paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill },
  timePillText: { fontSize: font.sm, fontWeight: "700", color: colors.brandPrimary },
});

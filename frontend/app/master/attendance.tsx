import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiJson, fileUrl } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useToast } from "@/src/toast";
import { Avatar, EmptyState } from "@/src/ui";
import { colors, spacing, font, radius, shadow } from "@/src/theme";

type Record = {
  id: string;
  date: string;
  timestamp: string;
  selfie_path: string;
  address?: string;
};
type TechAttendance = {
  technician_id: string;
  name: string;
  present_days: number;
  records: Record[];
};
type MonthData = { month: string; total_present_records: number; technicians: TechAttendance[] };

function currentMonth() {
  return new Date().toISOString().slice(0, 7);
}
function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}
function dayNum(dateStr: string) {
  return dateStr.split("-")[2];
}
function timeOf(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export default function MasterAttendance() {
  const { token } = useAuth();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState<MonthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (m: string) => {
      try {
        const d = await apiJson<MonthData>(`/attendance?month=${m}`);
        setData(d);
      } catch (e: any) {
        toast(e.message || "Failed to load", "error");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [toast]
  );

  useFocusEffect(
    useCallback(() => {
      load(month);
    }, [load, month])
  );

  const isCurrent = month === currentMonth();

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.h1}>Attendance</Text>
        <View style={styles.headerActions}>
          <Pressable
            testID="open-sites-button"
            onPress={() => router.push("/attendance-sites")}
            style={styles.headerBtn}
            hitSlop={8}
          >
            <Ionicons name="business-outline" size={20} color={colors.brandPrimary} />
          </Pressable>
          <Pressable
            testID="open-map-button"
            onPress={() => router.push(`/attendance-map?month=${month}`)}
            style={styles.headerBtn}
            hitSlop={8}
          >
            <Ionicons name="map-outline" size={20} color={colors.brandPrimary} />
          </Pressable>
          <Pressable
            testID="open-report-button"
            onPress={() => router.push(`/monthly-report?month=${month}`)}
            style={styles.headerBtn}
            hitSlop={8}
          >
            <Ionicons name="share-outline" size={20} color={colors.brandPrimary} />
          </Pressable>
        </View>
      </View>

      <View style={styles.monthNav}>
        <Pressable testID="month-prev" onPress={() => setMonth((m) => shiftMonth(m, -1))} style={styles.navBtn} hitSlop={8}>
          <Ionicons name="chevron-back" size={20} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.monthText}>{monthLabel(month)}</Text>
        <Pressable
          testID="month-next"
          onPress={() => !isCurrent && setMonth((m) => shiftMonth(m, 1))}
          style={[styles.navBtn, isCurrent && { opacity: 0.3 }]}
          hitSlop={8}
          disabled={isCurrent}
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
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + spacing.xl, gap: spacing.md }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load(month);
              }}
              tintColor={colors.brand}
            />
          }
        >
          {!data || data.technicians.length === 0 ? (
            <EmptyState icon="people-outline" title="No technicians" subtitle="Add technicians to track attendance." />
          ) : (
            data.technicians.map((t) => (
              <Pressable
                key={t.technician_id}
                style={styles.techCard}
                testID={`attendance-tech-${t.technician_id}`}
                onPress={() =>
                  router.push(`/attendance-detail?techId=${t.technician_id}&name=${encodeURIComponent(t.name)}&month=${month}`)
                }
              >
                <View style={styles.techHeader}>
                  <Avatar name={t.name} size={40} />
                  <Text style={styles.techName}>{t.name}</Text>
                  <View style={styles.daysBadge}>
                    <Text style={styles.daysValue}>{t.present_days}</Text>
                    <Text style={styles.daysLabel}>days</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceMuted} />
                </View>
                {t.records.length === 0 ? (
                  <Text style={styles.noRecords}>No attendance this month</Text>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingTop: spacing.sm }}>
                    {t.records.map((r) => (
                      <View key={r.id} style={styles.dayCard} testID={`attendance-day-${t.technician_id}-${r.date}`}>
                        <Image source={{ uri: fileUrl(r.selfie_path, token) }} style={styles.daySelfie} contentFit="cover" />
                        <Text style={styles.dayNum}>{dayNum(r.date)}</Text>
                        <Text style={styles.dayTime}>{timeOf(r.timestamp)}</Text>
                      </View>
                    ))}
                  </ScrollView>
                )}
              </Pressable>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  headerActions: { flexDirection: "row", gap: spacing.sm },
  headerBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" },
  h1: { fontSize: font["2xl"], fontWeight: "800", color: colors.onSurface },
  monthNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  navBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  monthText: { fontSize: font.lg, fontWeight: "800", color: colors.onSurface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  techCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  techHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  techName: { flex: 1, fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  daysBadge: { alignItems: "center", backgroundColor: colors.brandTertiary, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 4 },
  daysValue: { fontSize: font.xl, fontWeight: "800", color: colors.brandPrimary },
  daysLabel: { fontSize: 10, fontWeight: "700", color: colors.brandPrimary, textTransform: "uppercase" },
  noRecords: { fontSize: font.base, color: colors.onSurfaceMuted, marginTop: spacing.sm },
  dayCard: { width: 76, alignItems: "center", backgroundColor: colors.surfaceTertiary, borderRadius: radius.md, padding: spacing.sm, gap: 2 },
  daySelfie: { width: 60, height: 60, borderRadius: radius.sm, backgroundColor: colors.surface },
  dayNum: { fontSize: font.lg, fontWeight: "800", color: colors.onSurface, marginTop: 2 },
  dayTime: { fontSize: 11, color: colors.onSurfaceMuted, fontWeight: "600" },
});

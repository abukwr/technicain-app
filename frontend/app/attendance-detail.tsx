import React, { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiJson, fileUrl } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useToast } from "@/src/toast";
import { Avatar, EmptyState } from "@/src/ui";
import { colors, spacing, font, radius, shadow } from "@/src/theme";

type Rec = {
  id: string;
  date: string;
  timestamp: string;
  selfie_path: string;
  address?: string;
  site_name?: string | null;
};

const WEEK = ["S", "M", "T", "W", "T", "F", "S"];

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function label(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}
function timeOf(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
function dayLabel(date: string) {
  return new Date(date + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric" });
}

export default function AttendanceDetail() {
  const params = useLocalSearchParams<{ techId?: string; name?: string; month?: string }>();
  const router = useRouter();
  const toast = useToast();
  const { token } = useAuth();
  const insets = useSafeAreaInsets();

  const techId = params.techId as string;
  const [month, setMonth] = useState((params.month as string) || new Date().toISOString().slice(0, 7));
  const [records, setRecords] = useState<Rec[]>([]);
  const [name, setName] = useState((params.name as string) || "Technician");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await apiJson<any>(`/attendance/technician/${techId}?month=${month}`);
      setRecords(d.records || []);
      setName(d.name || name);
    } catch (e: any) {
      toast(e.message || "Failed to load", "error");
    } finally {
      setLoading(false);
    }
  }, [techId, month]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const firstWeekday = new Date(y, m - 1, 1).getDay();
  const presentDays = new Set(records.map((r) => Number(r.date.split("-")[2])));
  const isCurrent = month === new Date().toISOString().slice(0, 7);
  const cells: (number | null)[] = [
    ...Array(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable testID="back-button" onPress={() => router.back()} hitSlop={10} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>{name}</Text>
          <Text style={styles.sub}>Monthly attendance</Text>
        </View>
      </View>

      <View style={styles.monthNav}>
        <Pressable testID="detail-month-prev" onPress={() => setMonth((mm) => shiftMonth(mm, -1))} style={styles.navBtn} hitSlop={8}>
          <Ionicons name="chevron-back" size={20} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.monthText}>{label(month)}</Text>
        <Pressable
          testID="detail-month-next"
          onPress={() => !isCurrent && setMonth((mm) => shiftMonth(mm, 1))}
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
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}>
          <View style={styles.summaryRow}>
            <Ionicons name="calendar-outline" size={18} color={colors.brand} />
            <Text style={styles.summaryText}>{presentDays.size} day{presentDays.size === 1 ? "" : "s"} present</Text>
          </View>

          {/* Calendar */}
          <View style={styles.calendar} testID="attendance-calendar">
            <View style={styles.weekRow}>
              {WEEK.map((w, i) => (
                <Text key={i} style={styles.weekLabel}>{w}</Text>
              ))}
            </View>
            <View style={styles.grid}>
              {cells.map((c, i) => (
                <View key={i} style={styles.cell}>
                  {c ? (
                    <View style={[styles.dayDot, presentDays.has(c) && styles.dayPresent]}>
                      <Text style={[styles.dayText, presentDays.has(c) && styles.dayTextPresent]}>{c}</Text>
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          </View>

          {/* Records */}
          <Text style={styles.sectionTitle}>Check-ins</Text>
          {records.length === 0 ? (
            <EmptyState icon="time-outline" title="No attendance" subtitle="No check-ins recorded for this month." />
          ) : (
            records.map((r) => (
              <View key={r.id} style={styles.recRow} testID={`detail-record-${r.date}`}>
                <Image source={{ uri: fileUrl(r.selfie_path, token) }} style={styles.recThumb} contentFit="cover" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.recDate}>{dayLabel(r.date)}</Text>
                  {r.site_name ? (
                    <View style={styles.siteRow}>
                      <Ionicons name="business-outline" size={12} color={colors.brand} />
                      <Text style={styles.siteText}>{r.site_name}</Text>
                    </View>
                  ) : r.address ? (
                    <Text style={styles.recAddr} numberOfLines={1}>{r.address}</Text>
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
  header: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  title: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface },
  sub: { fontSize: font.base, color: colors.onSurfaceMuted },
  monthNav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  navBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  monthText: { fontSize: font.lg, fontWeight: "800", color: colors.onSurface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  summaryRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.surfaceTertiary, padding: spacing.md, borderRadius: radius.md },
  summaryText: { fontSize: font.base, fontWeight: "700", color: colors.onSurfaceTertiary },
  calendar: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.border, ...shadow.card },
  weekRow: { flexDirection: "row" },
  weekLabel: { flex: 1, textAlign: "center", fontSize: font.sm, fontWeight: "700", color: colors.onSurfaceMuted, marginBottom: spacing.sm },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: "center", justifyContent: "center", padding: 2 },
  dayDot: { width: "84%", aspectRatio: 1, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceTertiary },
  dayPresent: { backgroundColor: colors.brandPrimary },
  dayText: { fontSize: font.sm, fontWeight: "700", color: colors.onSurfaceMuted },
  dayTextPresent: { color: colors.onBrandPrimary },
  sectionTitle: { fontSize: font.lg, fontWeight: "800", color: colors.onSurface },
  recRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, padding: spacing.sm, borderWidth: 1, borderColor: colors.border },
  recThumb: { width: 48, height: 48, borderRadius: radius.sm, backgroundColor: colors.surfaceTertiary },
  recDate: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  recAddr: { fontSize: font.sm, color: colors.onSurfaceMuted, marginTop: 2 },
  siteRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  siteText: { fontSize: font.sm, color: colors.brand, fontWeight: "600" },
  timePill: { backgroundColor: colors.brandTertiary, paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill },
  timePillText: { fontSize: font.sm, fontWeight: "700", color: colors.brandPrimary },
});

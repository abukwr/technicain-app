import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system/legacy";

import { apiJson } from "@/src/api";
import { useToast } from "@/src/toast";
import { PrimaryButton } from "@/src/ui";
import { colors, spacing, font, radius, shadow } from "@/src/theme";

type Row = { technician_id: string; name: string; present_days: number; jobs_completed: number; collected: number };
type Report = {
  month: string;
  generated_at: string;
  totals: { present_records: number; jobs_completed: number; collected: number };
  technicians: Row[];
};

function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

function buildCsv(r: Report) {
  const lines = [
    `Attendance & Collections Report - ${monthLabel(r.month)}`,
    "",
    "Technician,Present Days,Jobs Completed,Amount Collected",
    ...r.technicians.map((t) => `${t.name.replace(/,/g, " ")},${t.present_days},${t.jobs_completed},${t.collected.toFixed(2)}`),
    "",
    `TOTAL,${r.totals.present_records},${r.totals.jobs_completed},${r.totals.collected.toFixed(2)}`,
  ];
  return lines.join("\n");
}

function buildSummary(r: Report) {
  const head = `FieldForce — ${monthLabel(r.month)}\nPresent check-ins: ${r.totals.present_records} | Jobs completed: ${r.totals.jobs_completed} | Collected: ${r.totals.collected.toFixed(2)}\n`;
  const body = r.technicians
    .map((t) => `• ${t.name}: ${t.present_days} days, ${t.jobs_completed} jobs, ${t.collected.toFixed(2)} collected`)
    .join("\n");
  return head + "\n" + body;
}

export default function MonthlyReport() {
  const { month } = useLocalSearchParams<{ month?: string }>();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();

  const activeMonth = month || new Date().toISOString().slice(0, 7);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await apiJson<Report>(`/reports/monthly?month=${activeMonth}`);
      setReport(r);
    } catch (e: any) {
      toast(e.message || "Failed to load report", "error");
    } finally {
      setLoading(false);
    }
  }, [activeMonth, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const shareCsv = async () => {
    if (!report) return;
    setSharing(true);
    try {
      const csv = buildCsv(report);
      if (Platform.OS === "web") {
        await Share.share({ message: csv });
        toast("Report ready", "success");
        return;
      }
      const uri = `${FileSystem.documentDirectory}attendance-${report.month}.csv`;
      await FileSystem.writeAsStringAsync(uri, csv);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: "text/csv", dialogTitle: "Share report" });
      } else {
        await Share.share({ message: csv });
      }
    } catch (e: any) {
      toast(e.message || "Could not share", "error");
    } finally {
      setSharing(false);
    }
  };

  const shareSummary = async () => {
    if (!report) return;
    try {
      await Share.share({ message: buildSummary(report) });
    } catch {
      // user dismissed
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <Text style={styles.title}>Monthly Report</Text>
        <Pressable testID="close-button" onPress={() => router.back()} hitSlop={10} style={styles.close}>
          <Ionicons name="close" size={22} color={colors.onSurfaceTertiary} />
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : report ? (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: 140 }}>
          <Text style={styles.monthText}>{monthLabel(report.month)}</Text>

          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{report.totals.present_records}</Text>
              <Text style={styles.statLabel}>Check-ins</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{report.totals.jobs_completed}</Text>
              <Text style={styles.statLabel}>Jobs done</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: colors.brandPrimary }]}>
              <Text style={[styles.statValue, { color: colors.onBrandPrimary }]}>{report.totals.collected.toFixed(0)}</Text>
              <Text style={[styles.statLabel, { color: "rgba(255,255,255,0.85)" }]}>Collected</Text>
            </View>
          </View>

          <View style={styles.table} testID="report-table">
            <View style={[styles.tr, styles.trHead]}>
              <Text style={[styles.th, { flex: 2 }]}>Technician</Text>
              <Text style={styles.th}>Days</Text>
              <Text style={styles.th}>Jobs</Text>
              <Text style={[styles.th, { textAlign: "right" }]}>Collected</Text>
            </View>
            {report.technicians.map((t) => (
              <View key={t.technician_id} style={styles.tr} testID={`report-row-${t.technician_id}`}>
                <Text style={[styles.td, { flex: 2, fontWeight: "700" }]} numberOfLines={1}>
                  {t.name}
                </Text>
                <Text style={styles.td}>{t.present_days}</Text>
                <Text style={styles.td}>{t.jobs_completed}</Text>
                <Text style={[styles.td, { textAlign: "right", fontWeight: "700", color: colors.success }]}>
                  {t.collected.toFixed(2)}
                </Text>
              </View>
            ))}
          </View>
        </ScrollView>
      ) : null}

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
        <Pressable testID="share-summary-button" onPress={shareSummary} style={styles.secondaryBtn}>
          <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.onSurface} />
          <Text style={styles.secondaryText}>Summary</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <PrimaryButton title="Export CSV" icon="share-outline" onPress={shareCsv} loading={sharing} testID="export-csv-button" />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  title: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface },
  close: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  monthText: { fontSize: font["2xl"], fontWeight: "800", color: colors.onSurface },
  statsRow: { flexDirection: "row", gap: spacing.md },
  statCard: { flex: 1, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, padding: spacing.md, alignItems: "center", borderWidth: 1, borderColor: colors.border },
  statValue: { fontSize: font["2xl"], fontWeight: "800", color: colors.onSurface },
  statLabel: { fontSize: font.sm, color: colors.onSurfaceMuted, fontWeight: "600", marginTop: 2 },
  table: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, overflow: "hidden" },
  tr: { flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.md, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  trHead: { backgroundColor: colors.surfaceTertiary },
  th: { flex: 1, fontSize: font.sm, fontWeight: "800", color: colors.onSurfaceMuted, textTransform: "uppercase" },
  td: { flex: 1, fontSize: font.base, color: colors.onSurface },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  secondaryBtn: { flexDirection: "row", alignItems: "center", gap: 6, height: 52, paddingHorizontal: spacing.lg, borderRadius: radius.md, backgroundColor: colors.surfaceTertiary },
  secondaryText: { fontSize: font.base, fontWeight: "700", color: colors.onSurface },
});

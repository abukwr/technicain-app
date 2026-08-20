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
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiJson } from "@/src/api";
import { useToast } from "@/src/toast";
import { Avatar, EmptyState, StatusChip } from "@/src/ui";
import { colors, spacing, font, radius, shadow } from "@/src/theme";

type FeedbackEntry = {
  assignment_id: string;
  title: string;
  assignee_name: string;
  status: string;
  notes: string;
  proof_count: number;
  has_signature: boolean;
  received_amount?: string;
  completed_at?: string | null;
  updated_at?: string | null;
};

type Digest = {
  date: string;
  totals: { total: number; pending: number; in_progress: number; completed: number };
  completed_today: number;
  awaiting_feedback: number;
  recent_feedback: FeedbackEntry[];
};

function timeAgo(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={styles.statCard}>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export default function DigestScreen() {
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();

  const [data, setData] = useState<Digest | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await apiJson<Digest>("/digest");
      setData(d);
    } catch (e: any) {
      toast(e.message || "Failed to load digest", "error");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const todayLabel = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.h1}>Daily Digest</Text>
        <Text style={styles.date}>{todayLabel}</Text>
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
          <View style={styles.highlight}>
            <View style={styles.highlightIcon}>
              <Ionicons name="checkmark-done" size={26} color={colors.onBrandPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.highlightValue}>{data?.completed_today ?? 0}</Text>
              <Text style={styles.highlightLabel}>jobs completed today</Text>
            </View>
          </View>

          <View style={styles.statsRow}>
            <StatCard label="Total" value={data?.totals.total ?? 0} color={colors.onSurface} />
            <StatCard label="In Progress" value={data?.totals.in_progress ?? 0} color={colors.warning} />
            <StatCard label="Awaiting" value={data?.awaiting_feedback ?? 0} color={colors.info} />
          </View>

          <View style={{ gap: spacing.md }}>
            <Text style={styles.sectionTitle}>Recent Feedback</Text>
            {data && data.recent_feedback.length === 0 ? (
              <EmptyState icon="chatbox-ellipses-outline" title="No feedback yet" subtitle="Technician updates will appear here." />
            ) : (
              data?.recent_feedback.map((f) => (
                <Pressable
                  key={f.assignment_id + (f.updated_at || "")}
                  testID={`digest-entry-${f.assignment_id}`}
                  onPress={() => router.push(`/assignment/${f.assignment_id}`)}
                  style={({ pressed }) => [styles.entry, pressed && { opacity: 0.85 }]}
                >
                  <View style={styles.entryTop}>
                    <Avatar name={f.assignee_name} size={36} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.entryTitle} numberOfLines={1}>
                        {f.title}
                      </Text>
                      <Text style={styles.entryMeta}>
                        {f.assignee_name} · {timeAgo(f.updated_at)}
                      </Text>
                    </View>
                    <StatusChip status={f.status} />
                  </View>
                  {f.notes ? (
                    <Text style={styles.entryNotes} numberOfLines={3}>
                      {f.notes}
                    </Text>
                  ) : null}
                  {f.proof_count > 0 || f.has_signature || f.received_amount ? (
                    <View style={styles.entryTags}>
                      {f.received_amount ? (
                        <View style={[styles.tag, { backgroundColor: colors.brandTertiary }]}>
                          <Ionicons name="cash-outline" size={13} color={colors.brandPrimary} />
                          <Text style={[styles.tagText, { color: colors.brandPrimary }]}>{f.received_amount}</Text>
                        </View>
                      ) : null}
                      {f.proof_count > 0 ? (
                        <View style={styles.tag}>
                          <Ionicons name="image-outline" size={13} color={colors.onSurfaceMuted} />
                          <Text style={styles.tagText}>{f.proof_count} photo{f.proof_count > 1 ? "s" : ""}</Text>
                        </View>
                      ) : null}
                      {f.has_signature ? (
                        <View style={styles.tag}>
                          <Ionicons name="create-outline" size={13} color={colors.onSurfaceMuted} />
                          <Text style={styles.tagText}>Signed</Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                </Pressable>
              ))
            )}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm },
  h1: { fontSize: font["2xl"], fontWeight: "800", color: colors.onSurface },
  date: { fontSize: font.base, color: colors.onSurfaceMuted, marginTop: 2 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  highlight: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.brandPrimary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    ...shadow.card,
  },
  highlightIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  highlightValue: { fontSize: 34, fontWeight: "800", color: colors.onBrandPrimary, lineHeight: 38 },
  highlightLabel: { fontSize: font.base, color: "rgba(255,255,255,0.85)", fontWeight: "600" },
  statsRow: { flexDirection: "row", gap: spacing.md },
  statCard: {
    flex: 1,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  statValue: { fontSize: font["2xl"], fontWeight: "800" },
  statLabel: { fontSize: font.sm, color: colors.onSurfaceMuted, fontWeight: "600", marginTop: 2, textAlign: "center" },
  sectionTitle: { fontSize: font.lg, fontWeight: "800", color: colors.onSurface },
  entry: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
    ...shadow.card,
  },
  entryTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  entryTitle: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  entryMeta: { fontSize: font.sm, color: colors.onSurfaceMuted, marginTop: 2 },
  entryNotes: { fontSize: font.base, color: colors.onSurfaceTertiary, lineHeight: 20 },
  entryTags: { flexDirection: "row", gap: spacing.sm, marginTop: 2 },
  tag: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.surfaceTertiary, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.sm },
  tagText: { fontSize: font.sm, color: colors.onSurfaceMuted, fontWeight: "600" },
});

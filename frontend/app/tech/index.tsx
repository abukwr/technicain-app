import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiJson } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useToast } from "@/src/toast";
import AssignmentCard, { Assignment, assignmentMatches } from "@/src/AssignmentCard";
import { Avatar, EmptyState, SearchBar } from "@/src/ui";
import { colors, spacing, font } from "@/src/theme";

export default function TechJobs() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();

  const [items, setItems] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await apiJson<Assignment[]>("/assignments");
      setItems(data);
    } catch (e: any) {
      toast(e.message || "Failed to load", "error");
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

  const sections = useMemo(() => {
    const matched = items.filter((i) => assignmentMatches(i, query));
    const active = matched.filter((i) => i.status !== "completed");
    const done = matched.filter((i) => i.status === "completed");
    const out: { title: string; data: Assignment[] }[] = [];
    if (active.length) out.push({ title: "Active", data: active });
    if (done.length) out.push({ title: "Completed", data: done });
    return out;
  }, [items, query]);

  const today = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  const onLogout = async () => {
    await logout();
    router.replace("/login");
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Avatar name={user?.name || "?"} size={46} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{user?.name}</Text>
          <Text style={styles.date}>{today}</Text>
        </View>
        <Pressable testID="tech-logout-button" onPress={onLogout} style={styles.iconBtn} hitSlop={10}>
          <Ionicons name="log-out-outline" size={22} color={colors.onSurfaceTertiary} />
        </Pressable>
      </View>

      <View style={styles.searchRow}>
        <SearchBar
          testID="tech-search-input"
          value={query}
          onChange={setQuery}
          placeholder="Search your jobs, notes..."
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(i) => i.id}
          renderItem={({ item }) => <AssignmentCard item={item} />}
          renderSectionHeader={({ section }) => <Text style={styles.sectionTitle}>{section.title}</Text>}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{
            padding: spacing.lg,
            paddingBottom: insets.bottom + spacing.xl,
            gap: spacing.md,
            flexGrow: 1,
          }}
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
          ListEmptyComponent={
            <EmptyState icon="checkmark-done-outline" title="You're all caught up" subtitle="No jobs assigned to you right now." />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  name: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface },
  date: { fontSize: font.base, color: colors.onSurfaceMuted, marginTop: 2 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  searchRow: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  sectionTitle: { fontSize: font.base, fontWeight: "800", color: colors.onSurfaceMuted, textTransform: "uppercase", letterSpacing: 0.5, marginTop: spacing.sm },
});

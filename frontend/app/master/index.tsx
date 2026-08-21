import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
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
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

import { apiJson } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useToast } from "@/src/toast";
import AssignmentCard, { Assignment, assignmentMatches } from "@/src/AssignmentCard";
import { EmptyState, SearchBar, PrimaryButton } from "@/src/ui";
import { colors, spacing, font, radius, shadow } from "@/src/theme";

const FILTERS = [
  { label: "All", value: "all" },
  { label: "Pending", value: "pending" },
  { label: "In Progress", value: "in_progress" },
  { label: "Completed", value: "completed" },
];

export default function MasterAssignments() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();

  const [items, setItems] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);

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

  const onRefresh = () => {
    setRefreshing(true);
    load();
  };

  const onLogout = async () => {
    await logout();
    router.replace("/login");
  };

  const enterSelection = (id: string) => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSelectionMode(true);
    setSelectedIds(new Set([id]));
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const exitSelection = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };

  const deleteSelected = async () => {
    setDeleting(true);
    try {
      const ids = Array.from(selectedIds);
      const res = await apiJson<{ deleted: number }>("/assignments/bulk-delete", {
        method: "POST",
        body: JSON.stringify({ ids }),
      });
      toast(`${res.deleted} assignment${res.deleted === 1 ? "" : "s"} deleted`, "success");
      setConfirmVisible(false);
      exitSelection();
      load();
    } catch (e: any) {
      toast(e.message || "Failed to delete", "error");
    } finally {
      setDeleting(false);
    }
  };

  const filtered = (filter === "all" ? items : items.filter((i) => i.status === filter)).filter((i) =>
    assignmentMatches(i, query)
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        {selectionMode ? (
          <>
            <Pressable testID="cancel-selection-button" onPress={exitSelection} style={styles.iconBtn} hitSlop={10}>
              <Ionicons name="close" size={22} color={colors.onSurfaceTertiary} />
            </Pressable>
            <Text style={styles.selCount}>{selectedIds.size} selected</Text>
            <View style={{ flex: 1 }} />
          </>
        ) : (
          <>
            <View style={{ flex: 1 }}>
              <Text style={styles.greeting}>Hi, {user?.name?.split(" ")[0]}</Text>
              <Text style={styles.title}>Assignments</Text>
            </View>
            {items.length > 0 ? (
              <Pressable
                testID="select-mode-button"
                onPress={() => setSelectionMode(true)}
                style={styles.iconBtn}
                hitSlop={10}
              >
                <Ionicons name="checkmark-done-outline" size={22} color={colors.onSurfaceTertiary} />
              </Pressable>
            ) : null}
            <Pressable testID="master-logout-button" onPress={onLogout} style={[styles.iconBtn, { marginLeft: spacing.sm }]} hitSlop={10}>
              <Ionicons name="log-out-outline" size={22} color={colors.onSurfaceTertiary} />
            </Pressable>
          </>
        )}
      </View>

      <View style={styles.searchRow}>
        <SearchBar
          testID="master-search-input"
          value={query}
          onChange={setQuery}
          placeholder="Search jobs, customer, brand, notes..."
        />
      </View>

      <View style={styles.chipsWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {FILTERS.map((f) => {
            const active = f.value === filter;
            return (
              <Pressable
                key={f.value}
                testID={`filter-chip-${f.value}`}
                onPress={() => {
                  if (Platform.OS !== "web") Haptics.selectionAsync();
                  setFilter(f.value);
                }}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>{f.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(i) => i.id}
          renderItem={({ item }) => (
            <AssignmentCard
              item={item}
              showAssignee
              selectable={selectionMode}
              selected={selectedIds.has(item.id)}
              onToggle={toggleSelect}
              onLongPress={enterSelection}
            />
          )}
          contentContainerStyle={{
            padding: spacing.lg,
            paddingBottom: insets.bottom + 120,
            gap: spacing.md,
            flexGrow: 1,
          }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}
          ListEmptyComponent={
            <EmptyState
              icon="clipboard-outline"
              title="No assignments"
              subtitle="Tap the + button to create your first assignment."
            />
          }
        />
      )}

      {!selectionMode ? (
        <Pressable
          testID="create-assignment-fab"
          onPress={() => {
            if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.push("/create-assignment");
          }}
          style={({ pressed }) => [styles.fab, { bottom: insets.bottom + spacing.lg }, pressed && { opacity: 0.9 }]}
        >
          <Ionicons name="add" size={28} color={colors.onBrandPrimary} />
        </Pressable>
      ) : (
        <View style={[styles.deleteBar, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <PrimaryButton
            title={selectedIds.size > 0 ? `Delete ${selectedIds.size}` : "Select items to delete"}
            icon="trash-outline"
            variant="danger"
            disabled={selectedIds.size === 0}
            onPress={() => setConfirmVisible(true)}
            testID="delete-selected-button"
          />
        </View>
      )}

      <Modal visible={confirmVisible} transparent animationType="fade" onRequestClose={() => setConfirmVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard} testID="delete-confirm-modal">
            <View style={styles.modalIcon}>
              <Ionicons name="trash" size={26} color={colors.error} />
            </View>
            <Text style={styles.modalTitle}>Delete {selectedIds.size} assignment{selectedIds.size === 1 ? "" : "s"}?</Text>
            <Text style={styles.modalSub}>This action cannot be undone.</Text>
            <View style={styles.modalActions}>
              <Pressable testID="cancel-delete-button" onPress={() => setConfirmVisible(false)} style={styles.modalCancel}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <View style={{ flex: 1 }}>
                <PrimaryButton title="Delete" variant="danger" loading={deleting} onPress={deleteSelected} testID="confirm-delete-button" />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  greeting: { fontSize: font.base, color: colors.onSurfaceMuted, fontWeight: "600" },
  title: { fontSize: font["2xl"], fontWeight: "800", color: colors.onSurface },
  selCount: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface, marginLeft: spacing.md },
  deleteBar: {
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
  modalOverlay: { flex: 1, backgroundColor: "rgba(28,28,30,0.5)", alignItems: "center", justifyContent: "center", padding: spacing.xl },
  modalCard: { width: "100%", maxWidth: 380, backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, padding: spacing.xl, alignItems: "center", gap: spacing.sm },
  modalIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: "#2E1A1A", alignItems: "center", justifyContent: "center", marginBottom: spacing.xs },
  modalTitle: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface, textAlign: "center" },
  modalSub: { fontSize: font.base, color: colors.onSurfaceMuted, textAlign: "center" },
  modalActions: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.md, alignSelf: "stretch" },
  modalCancel: { height: 52, paddingHorizontal: spacing.xl, borderRadius: radius.md, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  modalCancelText: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  chipsWrap: { height: 56, justifyContent: "center" },
  searchRow: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  chipsRow: { paddingHorizontal: spacing.lg, gap: spacing.sm, alignItems: "center" },
  filterChip: {
    height: 36,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    flexShrink: 0,
  },
  filterChipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  filterText: { fontSize: font.base, fontWeight: "700", color: colors.onSurfaceTertiary },
  filterTextActive: { color: colors.onBrandPrimary },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  fab: {
    position: "absolute",
    right: spacing.lg,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    ...shadow.float,
  },
});

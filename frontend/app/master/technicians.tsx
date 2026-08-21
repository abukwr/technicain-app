import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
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
import { useToast } from "@/src/toast";
import { Avatar, EmptyState, PrimaryButton } from "@/src/ui";
import { colors, spacing, font, radius, shadow } from "@/src/theme";

type Tech = {
  id: string;
  username: string;
  name: string;
  active_count: number;
};

export default function Technicians() {
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();

  const [items, setItems] = useState<Tech[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await apiJson<Tech[]>("/technicians");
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
      const res = await apiJson<{ deleted: number }>("/technicians/bulk-delete", {
        method: "POST",
        body: JSON.stringify({ ids }),
      });
      toast(`${res.deleted} technician${res.deleted === 1 ? "" : "s"} deleted`, "success");
      setConfirmVisible(false);
      exitSelection();
      load();
    } catch (e: any) {
      toast(e.message || "Failed to delete", "error");
    } finally {
      setDeleting(false);
    }
  };

  const renderItem = ({ item }: { item: Tech }) => {
    const selected = selectedIds.has(item.id);
    return (
      <Pressable
        testID={`technician-row-${item.id}`}
        onPress={() =>
          selectionMode
            ? toggleSelect(item.id)
            : router.push(`/create-technician?id=${item.id}&name=${encodeURIComponent(item.name)}&username=${encodeURIComponent(item.username)}`)
        }
        onLongPress={() => enterSelection(item.id)}
        delayLongPress={300}
        style={[styles.row, selected && styles.rowSelected]}
      >
        {selectionMode ? (
          <Ionicons
            name={selected ? "checkmark-circle" : "ellipse-outline"}
            size={24}
            color={selected ? colors.brandPrimary : colors.borderStrong}
          />
        ) : null}
        <Avatar name={item.name} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{item.name}</Text>
          <Text style={styles.username}>@{item.username}</Text>
        </View>
        <View style={styles.countBadge}>
          <Text style={styles.countText}>{item.active_count}</Text>
          <Text style={styles.countLabel}>active</Text>
        </View>
      </Pressable>
    );
  };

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
            <Text style={styles.title}>Technicians</Text>
            <View style={{ flex: 1 }} />
            {items.length > 0 ? (
              <Pressable testID="select-mode-button" onPress={() => setSelectionMode(true)} style={styles.iconBtn} hitSlop={10}>
                <Ionicons name="checkmark-done-outline" size={22} color={colors.onSurfaceTertiary} />
              </Pressable>
            ) : null}
          </>
        )}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => i.id}
          renderItem={renderItem}
          contentContainerStyle={{
            padding: spacing.lg,
            paddingBottom: insets.bottom + 120,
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
            <EmptyState
              icon="people-outline"
              title="No technicians yet"
              subtitle="Add your field team to start assigning jobs."
            />
          }
        />
      )}

      {!selectionMode ? (
        <Pressable
          testID="create-technician-fab"
          onPress={() => {
            if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.push("/create-technician");
          }}
          style={({ pressed }) => [styles.fab, { bottom: insets.bottom + spacing.lg }, pressed && { opacity: 0.9 }]}
        >
          <Ionicons name="person-add" size={24} color={colors.onBrandPrimary} />
        </Pressable>
      ) : (
        <View style={[styles.deleteBar, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <PrimaryButton
            title={selectedIds.size > 0 ? `Delete ${selectedIds.size}` : "Select technicians to delete"}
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
            <Text style={styles.modalTitle}>
              Delete {selectedIds.size} technician{selectedIds.size === 1 ? "" : "s"}?
            </Text>
            <Text style={styles.modalSub}>Their attendance records will also be removed. This cannot be undone.</Text>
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
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md },
  title: { fontSize: font["2xl"], fontWeight: "800", color: colors.onSurface },
  selCount: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface, marginLeft: spacing.md },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  rowSelected: { borderColor: colors.brandPrimary, backgroundColor: colors.brandTertiary },
  name: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  username: { fontSize: font.base, color: colors.onSurfaceMuted, marginTop: 2 },
  countBadge: { alignItems: "center", backgroundColor: colors.brandTertiary, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  countText: { fontSize: font.xl, fontWeight: "800", color: colors.brandPrimary },
  countLabel: { fontSize: 10, fontWeight: "700", color: colors.brandPrimary, textTransform: "uppercase" },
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
});

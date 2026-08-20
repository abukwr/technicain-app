import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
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
import { Avatar, EmptyState } from "@/src/ui";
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

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Technicians</Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => i.id}
          renderItem={({ item }) => (
            <View style={styles.row} testID={`technician-row-${item.id}`}>
              <Avatar name={item.name} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.username}>@{item.username}</Text>
              </View>
              <View style={styles.countBadge}>
                <Text style={styles.countText}>{item.active_count}</Text>
                <Text style={styles.countLabel}>active</Text>
              </View>
            </View>
          )}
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md },
  title: { fontSize: font["2xl"], fontWeight: "800", color: colors.onSurface },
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
});

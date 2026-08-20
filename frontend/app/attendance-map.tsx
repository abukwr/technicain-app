import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiJson } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useToast } from "@/src/toast";
import { EmptyState } from "@/src/ui";
import AttendanceMapView from "@/src/AttendanceMapView";
import { Pin, pinMonthLabel } from "@/src/attendanceTypes";
import { colors, spacing, font } from "@/src/theme";

export default function AttendanceMap() {
  const { month } = useLocalSearchParams<{ month?: string }>();
  const router = useRouter();
  const toast = useToast();
  const { token } = useAuth();
  const insets = useSafeAreaInsets();

  const activeMonth = month || new Date().toISOString().slice(0, 7);
  const [pins, setPins] = useState<Pin[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await apiJson<any>(`/attendance?month=${activeMonth}`);
      const flat: Pin[] = [];
      for (const t of data.technicians) {
        for (const r of t.records) {
          if (typeof r.latitude === "number" && typeof r.longitude === "number") {
            flat.push({
              id: r.id,
              name: t.name,
              latitude: r.latitude,
              longitude: r.longitude,
              address: r.address,
              timestamp: r.timestamp,
              selfie_path: r.selfie_path,
            });
          }
        }
      }
      setPins(flat);
    } catch (e: any) {
      toast(e.message || "Failed to load", "error");
    } finally {
      setLoading(false);
    }
  }, [activeMonth, toast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable testID="back-button" onPress={() => router.back()} hitSlop={10} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
        </Pressable>
        <View>
          <Text style={styles.title}>Attendance Map</Text>
          <Text style={styles.sub}>{pinMonthLabel(activeMonth)}</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : pins.length === 0 ? (
        <EmptyState icon="map-outline" title="No location check-ins" subtitle="Check-ins with GPS location will appear here." />
      ) : (
        <AttendanceMapView pins={pins} token={token} bottomInset={insets.bottom} />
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
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
});

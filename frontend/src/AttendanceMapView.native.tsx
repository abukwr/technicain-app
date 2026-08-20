import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import MapView, { Marker } from "react-native-maps";

import { fileUrl } from "@/src/api";
import { Pin, pinTime } from "@/src/attendanceTypes";
import { colors, spacing, font, radius, shadow } from "@/src/theme";

export default function AttendanceMapView({
  pins,
  token,
  bottomInset,
}: {
  pins: Pin[];
  token: string;
  bottomInset: number;
}) {
  const mapRef = useRef<MapView | null>(null);
  const [selected, setSelected] = useState<Pin | null>(null);

  useEffect(() => {
    if (mapRef.current && pins.length > 0) {
      const coords = pins.map((p) => ({ latitude: p.latitude, longitude: p.longitude }));
      const t = setTimeout(() => {
        mapRef.current?.fitToCoordinates(coords, {
          edgePadding: { top: 80, right: 80, bottom: 220, left: 80 },
          animated: true,
        });
      }, 500);
      return () => clearTimeout(t);
    }
  }, [pins]);

  const initialRegion = pins.length
    ? { latitude: pins[0].latitude, longitude: pins[0].longitude, latitudeDelta: 0.5, longitudeDelta: 0.5 }
    : { latitude: 20.5937, longitude: 78.9629, latitudeDelta: 20, longitudeDelta: 20 };

  return (
    <View style={{ flex: 1 }}>
      <MapView ref={mapRef} style={{ flex: 1 }} initialRegion={initialRegion}>
        {pins.map((p) => (
          <Marker
            key={p.id}
            coordinate={{ latitude: p.latitude, longitude: p.longitude }}
            title={p.name}
            description={pinTime(p.timestamp)}
            onPress={() => setSelected(p)}
          />
        ))}
      </MapView>

      {selected ? (
        <View style={[styles.detailCard, { bottom: bottomInset + spacing.lg }]} testID="map-selected-card">
          <Image source={{ uri: fileUrl(selected.selfie_path, token) }} style={styles.detailSelfie} contentFit="cover" />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.detailName}>{selected.name}</Text>
            <Text style={styles.detailMeta}>{pinTime(selected.timestamp)}</Text>
            {selected.address ? (
              <Text style={styles.detailMeta} numberOfLines={2}>
                {selected.address}
              </Text>
            ) : null}
          </View>
          <Pressable onPress={() => setSelected(null)} hitSlop={10} style={styles.closePin}>
            <Ionicons name="close" size={18} color={colors.onSurfaceMuted} />
          </Pressable>
        </View>
      ) : (
        <View style={[styles.hintPill, { bottom: bottomInset + spacing.lg }]}>
          <Ionicons name="location" size={16} color={colors.brandPrimary} />
          <Text style={styles.hintText}>
            {pins.length} check-in{pins.length === 1 ? "" : "s"} — tap a pin
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  detailCard: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.md,
    ...shadow.float,
  },
  detailSelfie: { width: 64, height: 64, borderRadius: radius.md, backgroundColor: colors.surfaceTertiary },
  detailName: { fontSize: font.lg, fontWeight: "800", color: colors.onSurface },
  detailMeta: { fontSize: font.sm, color: colors.onSurfaceMuted },
  closePin: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  hintPill: {
    position: "absolute",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    ...shadow.float,
  },
  hintText: { fontSize: font.base, fontWeight: "700", color: colors.onSurface },
});

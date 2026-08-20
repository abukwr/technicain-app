import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";

import { fileUrl } from "@/src/api";
import { Pin, pinTime } from "@/src/attendanceTypes";
import { colors, spacing, font, radius } from "@/src/theme";

export default function AttendanceMapView({
  pins,
  token,
  bottomInset,
}: {
  pins: Pin[];
  token: string;
  bottomInset: number;
}) {
  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: bottomInset + spacing.xl }}>
      <View style={styles.webNote}>
        <Ionicons name="information-circle-outline" size={18} color={colors.info} />
        <Text style={styles.webNoteText}>The interactive map opens in the mobile app. Check-in locations are listed below.</Text>
      </View>
      {pins.map((p) => (
        <View key={p.id} style={styles.webRow} testID={`map-pin-${p.id}`}>
          <Image source={{ uri: fileUrl(p.selfie_path, token) }} style={styles.webSelfie} contentFit="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.webName}>{p.name}</Text>
            <Text style={styles.webMeta}>{pinTime(p.timestamp)}</Text>
            {p.address ? (
              <Text style={styles.webMeta} numberOfLines={2}>
                {p.address}
              </Text>
            ) : null}
            <Text style={styles.webCoords}>
              {p.latitude.toFixed(5)}, {p.longitude.toFixed(5)}
            </Text>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  webNote: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.surfaceTertiary, padding: spacing.md, borderRadius: radius.md },
  webNoteText: { flex: 1, color: colors.onSurfaceTertiary, fontSize: font.sm },
  webRow: {
    flexDirection: "row",
    gap: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  webSelfie: { width: 56, height: 56, borderRadius: radius.sm, backgroundColor: colors.surfaceTertiary },
  webName: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  webMeta: { fontSize: font.sm, color: colors.onSurfaceMuted },
  webCoords: { fontSize: font.sm, color: colors.brand, fontWeight: "600", marginTop: 2 },
});

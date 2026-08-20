import React, { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";

import { fileUrl, uploadPhoto } from "@/src/api";
import { pickFromLibrary, takePhoto, openSettings } from "@/src/media";
import { useToast } from "@/src/toast";
import { colors, spacing, font, radius } from "@/src/theme";

export default function PhotoPicker({
  photos,
  onChange,
  token,
  label = "Add photos",
}: {
  photos: string[];
  onChange: (next: string[]) => void;
  token: string;
  label?: string;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const handle = async (mode: "library" | "camera") => {
    setBusy(true);
    try {
      const res = mode === "library" ? await pickFromLibrary(true) : await takePhoto();
      if (res.denied) {
        toast("Permission blocked. Enable it in Settings.", "error");
        openSettings();
        return;
      }
      if (!res.uris.length) return;
      const uploaded: string[] = [];
      for (const uri of res.uris) {
        const path = await uploadPhoto(uri);
        uploaded.push(path);
      }
      onChange([...photos, ...uploaded]);
    } catch (e: any) {
      toast(e.message || "Upload failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = (path: string) => onChange(photos.filter((p) => p !== path));

  return (
    <View style={{ gap: spacing.md }}>
      <View style={styles.grid}>
        {photos.map((p) => (
          <View key={p} style={styles.thumbWrap}>
            <Image source={{ uri: fileUrl(p, token) }} style={styles.thumb} contentFit="cover" transition={200} />
            <Pressable
              testID={`remove-photo-${p.split("/").pop()}`}
              onPress={() => remove(p)}
              style={styles.remove}
              hitSlop={8}
            >
              <Ionicons name="close" size={14} color="#FFFFFF" />
            </Pressable>
          </View>
        ))}
        <Pressable testID="add-photo-library" onPress={() => handle("library")} disabled={busy} style={styles.addBox}>
          {busy ? (
            <ActivityIndicator color={colors.brand} />
          ) : (
            <>
              <Ionicons name="images-outline" size={22} color={colors.brand} />
              <Text style={styles.addText}>Gallery</Text>
            </>
          )}
        </Pressable>
        <Pressable testID="add-photo-camera" onPress={() => handle("camera")} disabled={busy} style={styles.addBox}>
          <Ionicons name="camera-outline" size={22} color={colors.brand} />
          <Text style={styles.addText}>Camera</Text>
        </Pressable>
      </View>
    </View>
  );
}

const THUMB = 96;
const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  thumbWrap: { width: THUMB, height: THUMB, borderRadius: radius.md, overflow: "hidden" },
  thumb: { width: "100%", height: "100%", backgroundColor: colors.surfaceTertiary },
  remove: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(28,28,30,0.75)",
    alignItems: "center",
    justifyContent: "center",
  },
  addBox: {
    width: THUMB,
    height: THUMB,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    backgroundColor: colors.surfaceSecondary,
  },
  addText: { fontSize: font.sm, fontWeight: "600", color: colors.brand },
});

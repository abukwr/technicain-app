import React, { useRef, useState } from "react";
import { PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useToast } from "@/src/toast";
import { resolveSignature } from "@/src/signatureBridge";
import { PrimaryButton } from "@/src/ui";
import { colors, spacing, font, radius } from "@/src/theme";

export default function SignatureScreen() {
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();

  const [paths, setPaths] = useState<string[]>([]);
  const [current, setCurrent] = useState<string>("");
  const box = useRef({ w: 0, h: 0 });
  const currentRef = useRef<string>("");

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        currentRef.current = `M ${locationX.toFixed(1)} ${locationY.toFixed(1)}`;
        setCurrent(currentRef.current);
      },
      onPanResponderMove: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        currentRef.current += ` L ${locationX.toFixed(1)} ${locationY.toFixed(1)}`;
        setCurrent(currentRef.current);
      },
      onPanResponderRelease: () => {
        if (currentRef.current) {
          setPaths((prev) => [...prev, currentRef.current]);
          currentRef.current = "";
          setCurrent("");
        }
      },
    })
  ).current;

  const clear = () => {
    setPaths([]);
    setCurrent("");
    currentRef.current = "";
  };

  const save = () => {
    if (!paths.length) {
      toast("Please draw a signature first", "error");
      return;
    }
    const data = JSON.stringify({ w: box.current.w, h: box.current.h, paths });
    resolveSignature(data);
    router.back();
  };

  const allPaths = current ? [...paths, current] : paths;

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <Text style={styles.title}>Signature</Text>
        <Pressable testID="close-button" onPress={() => router.back()} hitSlop={10} style={styles.close}>
          <Ionicons name="close" size={22} color={colors.onSurfaceTertiary} />
        </Pressable>
      </View>

      <Text style={styles.hint}>Sign inside the box below</Text>

      <View
        style={styles.canvas}
        testID="signature-canvas"
        onLayout={(e) => {
          box.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height };
        }}
        {...panResponder.panHandlers}
      >
        <Svg width="100%" height="100%">
          {allPaths.map((d, i) => (
            <Path key={i} d={d} stroke={colors.onSurface} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          ))}
        </Svg>
        {allPaths.length === 0 ? <Text style={styles.placeholder}>✕ Sign here</Text> : null}
      </View>

      <View style={[styles.actions, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <Pressable testID="clear-signature-button" onPress={clear} style={styles.clearBtn}>
          <Ionicons name="trash-outline" size={18} color={colors.error} />
          <Text style={styles.clearText}>Clear</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <PrimaryButton title="Save signature" onPress={save} testID="save-signature-button" />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  title: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface },
  close: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  hint: { fontSize: font.base, color: colors.onSurfaceMuted, paddingHorizontal: spacing.lg, marginBottom: spacing.sm },
  canvas: {
    flex: 1,
    marginHorizontal: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  placeholder: { position: "absolute", color: colors.borderStrong, fontSize: font.xl, fontWeight: "700" },
  actions: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg },
  clearBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 52,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceTertiary,
  },
  clearText: { fontSize: font.base, fontWeight: "700", color: colors.error },
});

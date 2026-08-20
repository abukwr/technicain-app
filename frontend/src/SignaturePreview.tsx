import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { colors, radius } from "@/src/theme";

export type SignatureData = { w: number; h: number; paths: string[] };

export function parseSignature(raw?: string | null): SignatureData | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (data && Array.isArray(data.paths) && data.paths.length) return data;
  } catch {
    return null;
  }
  return null;
}

export default function SignaturePreview({ data, height = 140 }: { data: string | null; height?: number }) {
  const parsed = parseSignature(data);
  if (!parsed) return null;
  return (
    <View style={[styles.wrap, { height }]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${parsed.w} ${parsed.h}`} preserveAspectRatio="xMidYMid meet">
        {parsed.paths.map((d, i) => (
          <Path key={i} d={d} stroke={colors.onSurface} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
});

import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusChip, PriorityChip } from "@/src/ui";
import { colors, spacing, font, radius, shadow } from "@/src/theme";

export type Assignment = {
  id: string;
  title: string;
  description?: string;
  location?: string;
  priority: string;
  due_date?: string | null;
  assignee_id: string;
  assignee_name?: string;
  photos: string[];
  status: string;
  feedback?: any;
  customer_name?: string;
  customer_phone1?: string;
  customer_phone2?: string;
  brand?: string;
  model?: string;
  warranty_status?: string | null;
  service_charges?: string;
};

function formatDate(d?: string | null) {
  if (!d) return null;
  try {
    const date = new Date(d);
    if (isNaN(date.getTime())) return d;
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return d;
  }
}

export function assignmentMatches(item: Assignment, q: string): boolean {
  const query = q.trim().toLowerCase();
  if (!query) return true;
  const warrantyLabels: Record<string, string> = {
    in_warranty: "in warranty",
    amc: "amc",
    out_of_warranty: "out of warranty",
  };
  const haystack = [
    item.title,
    item.description,
    item.location,
    item.customer_name,
    item.brand,
    item.model,
    item.service_charges,
    item.assignee_name,
    item.priority,
    item.status,
    item.warranty_status ? warrantyLabels[item.warranty_status] : "",
    item.feedback?.notes,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

export default function AssignmentCard({
  item,
  showAssignee,
  selectable,
  selected,
  onToggle,
  onLongPress,
}: {
  item: Assignment;
  showAssignee?: boolean;
  selectable?: boolean;
  selected?: boolean;
  onToggle?: (id: string) => void;
  onLongPress?: (id: string) => void;
}) {
  const router = useRouter();
  const due = formatDate(item.due_date);
  return (
    <Pressable
      testID={`assignment-card-${item.id}`}
      onPress={() => (selectable ? onToggle?.(item.id) : router.push(`/assignment/${item.id}`))}
      onLongPress={() => onLongPress?.(item.id)}
      delayLongPress={300}
      style={({ pressed }) => [styles.card, selected && styles.cardSelected, pressed && { opacity: 0.85 }]}
    >
      <View style={styles.topRow}>
        <View style={styles.topLeft}>
          {selectable ? (
            <Ionicons
              name={selected ? "checkmark-circle" : "ellipse-outline"}
              size={22}
              color={selected ? colors.brandPrimary : colors.borderStrong}
            />
          ) : null}
          <PriorityChip priority={item.priority} />
        </View>
        <StatusChip status={item.status} />
      </View>
      <Text style={styles.title} numberOfLines={2}>
        {item.title}
      </Text>
      {item.customer_name ? (
        <View style={styles.metaRow}>
          <Ionicons name="person-circle-outline" size={15} color={colors.onSurfaceMuted} />
          <Text style={styles.meta} numberOfLines={1}>
            {item.customer_name}
          </Text>
        </View>
      ) : null}
      {item.location ? (
        <View style={styles.metaRow}>
          <Ionicons name="location-outline" size={15} color={colors.onSurfaceMuted} />
          <Text style={styles.meta} numberOfLines={1}>
            {item.location}
          </Text>
        </View>
      ) : null}
      <View style={styles.footer}>
        {showAssignee ? (
          <View style={styles.metaRow}>
            <Ionicons name="person-outline" size={15} color={colors.onSurfaceMuted} />
            <Text style={styles.meta}>{item.assignee_name}</Text>
          </View>
        ) : (
          <View />
        )}
        <View style={styles.footerRight}>
          {item.photos?.length ? (
            <View style={styles.metaRow}>
              <Ionicons name="image-outline" size={15} color={colors.onSurfaceMuted} />
              <Text style={styles.meta}>{item.photos.length}</Text>
            </View>
          ) : null}
          {due ? (
            <View style={styles.metaRow}>
              <Ionicons name="calendar-outline" size={15} color={colors.onSurfaceMuted} />
              <Text style={styles.meta}>{due}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
    ...shadow.card,
  },
  cardSelected: { borderColor: colors.brandPrimary, backgroundColor: colors.brandTertiary },
  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  topLeft: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  title: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface, lineHeight: 22 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  meta: { fontSize: font.base, color: colors.onSurfaceMuted, flexShrink: 1 },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  footerRight: { flexDirection: "row", alignItems: "center", gap: spacing.md },
});

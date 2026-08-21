import React, { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View, ActivityIndicator, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAwareScrollView, KeyboardStickyView } from "react-native-keyboard-controller";

import { apiJson } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useToast } from "@/src/toast";
import { Field, PrimaryButton, Segmented, Avatar } from "@/src/ui";
import PhotoPicker from "@/src/PhotoPicker";
import { colors, spacing, font, radius } from "@/src/theme";

type Tech = { id: string; name: string; username: string };

function dateFromOffset(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(9, 0, 0, 0);
  return d.toISOString();
}

const DUE_OPTIONS = [
  { label: "None", value: null as string | null },
  { label: "Today", value: dateFromOffset(0) },
  { label: "Tomorrow", value: dateFromOffset(1) },
  { label: "In 3 days", value: dateFromOffset(3) },
  { label: "In 1 week", value: dateFromOffset(7) },
];

export default function CreateAssignment() {
  const router = useRouter();
  const toast = useToast();
  const { token } = useAuth();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = !!id;

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [priority, setPriority] = useState("medium");
  const [dueLabel, setDueLabel] = useState("None");
  const [dueDate, setDueDate] = useState<string | null>(null);
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [phone1, setPhone1] = useState("");
  const [phone2, setPhone2] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [warranty, setWarranty] = useState("in_warranty");
  const [serviceCharges, setServiceCharges] = useState("");
  const [techs, setTechs] = useState<Tech[]>([]);
  const [loadingTechs, setLoadingTechs] = useState(true);
  const [saving, setSaving] = useState(false);

  useFocusEffect(
    useCallback(() => {
      apiJson<Tech[]>("/technicians")
        .then(setTechs)
        .catch((e) => toast(e.message || "Failed to load technicians", "error"))
        .finally(() => setLoadingTechs(false));
    }, [toast])
  );

  useEffect(() => {
    if (!editing) return;
    apiJson<any>(`/assignments/${id}`)
      .then((a) => {
        setTitle(a.title || "");
        setDescription(a.description || "");
        setLocation(a.location || "");
        setPriority(a.priority || "medium");
        setDueDate(a.due_date || null);
        setDueLabel(a.due_date ? "Current" : "None");
        setAssigneeId(a.assignee_id || null);
        setPhotos(a.photos || []);
        setCustomerName(a.customer_name || "");
        setPhone1(a.customer_phone1 || "");
        setPhone2(a.customer_phone2 || "");
        setBrand(a.brand || "");
        setModel(a.model || "");
        setWarranty(a.warranty_status || "in_warranty");
        setServiceCharges(a.service_charges || "");
      })
      .catch((e) => toast(e.message || "Failed to load assignment", "error"));
  }, [editing, id, toast]);

  const onSave = async () => {
    if (!title.trim()) return toast("Enter a title", "error");
    if (!assigneeId) return toast("Select a technician", "error");
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        location: location.trim(),
        priority,
        due_date: dueDate,
        assignee_id: assigneeId,
        photos,
        customer_name: customerName.trim(),
        customer_phone1: phone1.trim(),
        customer_phone2: phone2.trim(),
        brand: brand.trim(),
        model: model.trim(),
        warranty_status: warranty,
        service_charges: serviceCharges.trim(),
      };
      if (editing) {
        await apiJson(`/assignments/${id}`, { method: "PUT", body: JSON.stringify(payload) });
        toast("Assignment updated", "success");
      } else {
        await apiJson("/assignments", { method: "POST", body: JSON.stringify(payload) });
        toast("Assignment created", "success");
      }
      router.back();
    } catch (e: any) {
      toast(e.message || "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <Text style={styles.title}>{editing ? "Edit Assignment" : "New Assignment"}</Text>
        <Pressable testID="close-button" onPress={() => router.back()} hitSlop={10} style={styles.close}>
          <Ionicons name="close" size={22} color={colors.onSurfaceTertiary} />
        </Pressable>
      </View>

      <KeyboardAwareScrollView
        contentContainerStyle={{ padding: spacing.xl, gap: spacing.xl, paddingBottom: 160 }}
        bottomOffset={90}
        keyboardShouldPersistTaps="handled"
      >
        <Field label="Title" testID="assignment-title-input" value={title} onChangeText={setTitle} placeholder="e.g. Fix HVAC unit" />
        <Field
          label="Customer name"
          testID="assignment-customer-input"
          value={customerName}
          onChangeText={setCustomerName}
          placeholder="e.g. John Carter"
        />
        <View style={styles.twoCol}>
          <Field
            label="Primary phone"
            testID="assignment-phone1-input"
            value={phone1}
            onChangeText={setPhone1}
            placeholder="e.g. 98765 43210"
            keyboardType="phone-pad"
            containerStyle={{ flex: 1 }}
          />
          <Field
            label="Alternate phone"
            testID="assignment-phone2-input"
            value={phone2}
            onChangeText={setPhone2}
            placeholder="Optional"
            keyboardType="phone-pad"
            containerStyle={{ flex: 1 }}
          />
        </View>
        <Field
          label="Description"
          testID="assignment-description-input"
          value={description}
          onChangeText={setDescription}
          placeholder="What needs to be done?"
          multiline
        />
        <Field
          label="Address"
          testID="assignment-location-input"
          value={location}
          onChangeText={setLocation}
          placeholder="e.g. 24 Elm Street, Unit 3"
        />

        <View style={styles.twoCol}>
          <Field
            label="Brand"
            testID="assignment-brand-input"
            value={brand}
            onChangeText={setBrand}
            placeholder="e.g. Carrier"
            containerStyle={{ flex: 1 }}
          />
          <Field
            label="Model"
            testID="assignment-model-input"
            value={model}
            onChangeText={setModel}
            placeholder="e.g. X-200"
            containerStyle={{ flex: 1 }}
          />
        </View>

        <View style={{ gap: spacing.sm }}>
          <Text style={styles.label}>Warranty status</Text>
          <Segmented
            testID="assignment-warranty-segment"
            options={[
              { label: "In Warranty", value: "in_warranty" },
              { label: "AMC", value: "amc" },
              { label: "Out of Warranty", value: "out_of_warranty" },
            ]}
            value={warranty}
            onChange={setWarranty}
          />
        </View>

        <Field
          label="Service charges"
          testID="assignment-charges-input"
          value={serviceCharges}
          onChangeText={setServiceCharges}
          placeholder="e.g. $150"
        />

        <View style={{ gap: spacing.sm }}>
          <Text style={styles.label}>Priority</Text>
          <Segmented
            testID="assignment-priority-segment"
            options={[
              { label: "Low", value: "low" },
              { label: "Medium", value: "medium" },
              { label: "High", value: "high" },
            ]}
            value={priority}
            onChange={setPriority}
          />
        </View>

        <View style={{ gap: spacing.sm }}>
          <Text style={styles.label}>Due date</Text>
          <View style={styles.dueRow}>
            {(dueLabel === "Current" ? [{ label: "Current", value: dueDate }, ...DUE_OPTIONS] : DUE_OPTIONS).map((o) => {
              const active = o.label === dueLabel;
              return (
                <Pressable
                  key={o.label}
                  testID={`due-chip-${o.label}`}
                  onPress={() => {
                    setDueLabel(o.label);
                    setDueDate(o.value);
                  }}
                  style={[styles.dueChip, active && styles.dueChipActive]}
                >
                  <Text style={[styles.dueText, active && styles.dueTextActive]}>{o.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={{ gap: spacing.sm }}>
          <Text style={styles.label}>Assign to</Text>
          {loadingTechs ? (
            <ActivityIndicator color={colors.brand} />
          ) : techs.length === 0 ? (
            <View style={styles.emptyTech}>
              <Text style={styles.emptyTechText}>No technicians yet. Create one first.</Text>
            </View>
          ) : (
            <View style={{ gap: spacing.sm }}>
              {techs.map((t) => {
                const active = t.id === assigneeId;
                return (
                  <Pressable
                    key={t.id}
                    testID={`assignee-option-${t.id}`}
                    onPress={() => setAssigneeId(t.id)}
                    style={[styles.techRow, active && styles.techRowActive]}
                  >
                    <Avatar name={t.name} size={40} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.techName}>{t.name}</Text>
                      <Text style={styles.techUser}>@{t.username}</Text>
                    </View>
                    <Ionicons
                      name={active ? "checkmark-circle" : "ellipse-outline"}
                      size={24}
                      color={active ? colors.brandPrimary : colors.borderStrong}
                    />
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        <View style={{ gap: spacing.sm }}>
          <Text style={styles.label}>Attachments (optional)</Text>
          <PhotoPicker photos={photos} onChange={setPhotos} token={token} />
        </View>
      </KeyboardAwareScrollView>

      <KeyboardStickyView offset={{ closed: 0, opened: 0 }}>
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <PrimaryButton title={editing ? "Save changes" : "Create assignment"} onPress={onSave} loading={saving} testID="save-assignment-button" />
        </View>
      </KeyboardStickyView>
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
  label: { fontSize: font.base, fontWeight: "600", color: colors.onSurfaceTertiary },
  twoCol: { flexDirection: "row", gap: spacing.md },
  dueRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  dueChip: {
    paddingHorizontal: spacing.lg,
    height: 40,
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceTertiary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dueChipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  dueText: { fontSize: font.base, fontWeight: "700", color: colors.onSurfaceTertiary },
  dueTextActive: { color: colors.onBrandPrimary },
  techRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  techRowActive: { borderColor: colors.brandPrimary, backgroundColor: colors.brandTertiary },
  techName: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  techUser: { fontSize: font.base, color: colors.onSurfaceMuted },
  emptyTech: { padding: spacing.lg, borderRadius: radius.md, backgroundColor: colors.surfaceTertiary },
  emptyTechText: { color: colors.onSurfaceMuted, fontSize: font.base },
  footer: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});

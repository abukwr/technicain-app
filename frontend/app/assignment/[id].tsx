import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Platform,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import * as Haptics from "expo-haptics";

import { apiJson, fileUrl } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useToast } from "@/src/toast";
import { Assignment } from "@/src/AssignmentCard";
import { PrimaryButton, Segmented, Field, StatusChip, PriorityChip, Avatar } from "@/src/ui";
import PhotoPicker from "@/src/PhotoPicker";
import SignaturePreview from "@/src/SignaturePreview";
import { setSignatureHandler } from "@/src/signatureBridge";
import { colors, spacing, font, radius, shadow } from "@/src/theme";

const MAP_HERO = "https://images.pexels.com/photos/8828593/pexels-photo-8828593.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940";

function fmt(d?: string | null) {
  if (!d) return null;
  const date = new Date(d);
  if (isNaN(date.getTime())) return d;
  return date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

const WARRANTY_LABEL: Record<string, string> = {
  in_warranty: "In Warranty",
  amc: "AMC",
  out_of_warranty: "Out of Warranty",
};

function DetailRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Ionicons name={icon as any} size={17} color={colors.brand} />
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

function CallRow({ label, number }: { label: string; number: string }) {
  const call = () => {
    const cleaned = number.replace(/[^0-9+]/g, "");
    Linking.openURL(`tel:${cleaned}`).catch(() => {});
  };
  return (
    <Pressable testID={`call-${number.replace(/[^0-9]/g, "")}`} onPress={call} style={styles.callRow}>
      <View style={styles.callIcon}>
        <Ionicons name="call" size={18} color={colors.onBrandPrimary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.callLabel}>{label}</Text>
        <Text style={styles.callNumber}>{number}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.brand} />
    </Pressable>
  );
}

export default function AssignmentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { user, token } = useAuth();
  const insets = useSafeAreaInsets();
  const isMaster = user?.role === "master";

  const [item, setItem] = useState<Assignment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [status, setStatus] = useState("pending");
  const [notes, setNotes] = useState("");
  const [proofPhotos, setProofPhotos] = useState<string[]>([]);
  const [signatureData, setSignatureData] = useState<string | null>(null);
  const [receivedAmount, setReceivedAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await apiJson<Assignment>(`/assignments/${id}`);
      setItem(data);
      if (data.feedback) {
        setStatus(data.feedback.status || data.status);
        setNotes(data.feedback.notes || "");
        setProofPhotos(data.feedback.proof_photos || []);
        setSignatureData(data.feedback.signature || null);
        setReceivedAmount(data.feedback.received_amount || "");
      } else {
        setStatus(data.status);
      }
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const openSignature = () => {
    setSignatureHandler((data) => setSignatureData(data));
    router.push("/signature");
  };

  const submit = async () => {
    setSubmitting(true);
    try {
      await apiJson(`/assignments/${id}/feedback`, {
        method: "POST",
        body: JSON.stringify({
          status,
          notes: notes.trim(),
          proof_photos: proofPhotos,
          signature: signatureData,
          received_amount: receivedAmount.trim(),
        }),
      });
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast("Feedback submitted", "success");
      router.back();
    } catch (e: any) {
      toast(e.message || "Failed to submit", "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  if (error || !item) {
    return (
      <View style={styles.center}>
        <Ionicons name="alert-circle-outline" size={40} color={colors.error} />
        <Text style={styles.errText}>Failed to load assignment.</Text>
        <PrimaryButton title="Retry" onPress={load} variant="secondary" />
      </View>
    );
  }

  const fb = item.feedback;

  const Body = (
    <>
      {/* Hero */}
      <View style={styles.hero}>
        <Image source={{ uri: MAP_HERO }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
        <LinearGradient colors={["rgba(28,28,30,0.2)", "rgba(28,28,30,0.85)"]} style={StyleSheet.absoluteFill} />
        <Pressable testID="back-button" onPress={() => router.back()} style={[styles.back, { top: insets.top + spacing.sm }]} hitSlop={10}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </Pressable>
        {isMaster ? (
          <Pressable
            testID="edit-assignment-button"
            onPress={() => router.push(`/create-assignment?id=${item.id}`)}
            style={[styles.editBtn, { top: insets.top + spacing.sm }]}
            hitSlop={10}
          >
            <Ionicons name="create-outline" size={20} color="#FFFFFF" />
            <Text style={styles.editText}>Edit</Text>
          </Pressable>
        ) : null}
        <View style={styles.heroBottom}>
          <View style={styles.heroChips}>
            <PriorityChip priority={item.priority} />
            <StatusChip status={item.status} />
          </View>
          <Text style={styles.heroTitle}>{item.title}</Text>
          {item.location ? (
            <View style={styles.heroLoc}>
              <Ionicons name="location" size={15} color="#FFFFFF" />
              <Text style={styles.heroLocText} numberOfLines={2}>
                {item.location}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.section}>
        {item.description ? (
          <View style={styles.block}>
            <Text style={styles.blockLabel}>Description</Text>
            <Text style={styles.body}>{item.description}</Text>
          </View>
        ) : null}

        {(item.customer_name || item.brand || item.model || item.warranty_status || item.service_charges) ? (
          <View style={styles.detailsCard}>
            {item.customer_name ? <DetailRow icon="person-outline" label="Customer" value={item.customer_name} /> : null}
            {item.brand ? <DetailRow icon="pricetag-outline" label="Brand" value={item.brand} /> : null}
            {item.model ? <DetailRow icon="cube-outline" label="Model" value={item.model} /> : null}
            {item.warranty_status ? (
              <DetailRow icon="shield-checkmark-outline" label="Warranty" value={WARRANTY_LABEL[item.warranty_status] || item.warranty_status} />
            ) : null}
            {item.service_charges ? <DetailRow icon="cash-outline" label="Service charges" value={item.service_charges} /> : null}
          </View>
        ) : null}

        {(item.customer_phone1 || item.customer_phone2) ? (
          <View style={styles.block}>
            <Text style={styles.blockLabel}>Contact customer</Text>
            {item.customer_phone1 ? <CallRow label="Primary" number={item.customer_phone1} /> : null}
            {item.customer_phone2 ? <CallRow label="Alternate" number={item.customer_phone2} /> : null}
          </View>
        ) : null}

        {isMaster ? (
          <View style={styles.assigneeRow}>
            <Avatar name={item.assignee_name || "?"} size={40} />
            <View>
              <Text style={styles.blockLabel}>Assigned to</Text>
              <Text style={styles.assigneeName}>{item.assignee_name}</Text>
            </View>
          </View>
        ) : null}

        {item.due_date ? (
          <View style={styles.infoPill}>
            <Ionicons name="calendar-outline" size={16} color={colors.brand} />
            <Text style={styles.infoText}>Due {fmt(item.due_date)}</Text>
          </View>
        ) : null}

        {item.photos?.length ? (
          <View style={styles.block}>
            <Text style={styles.blockLabel}>Reference photos</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
              {item.photos.map((p) => (
                <Image key={p} source={{ uri: fileUrl(p, token) }} style={styles.refPhoto} contentFit="cover" transition={200} />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Feedback */}
        <View style={styles.divider} />
        <Text style={styles.feedbackTitle}>{isMaster ? "Technician Feedback" : "Submit Feedback"}</Text>

        {isMaster ? (
          fb ? (
            <View style={{ gap: spacing.lg }}>
              <View style={styles.block}>
                <Text style={styles.blockLabel}>Status</Text>
                <View style={{ flexDirection: "row" }}>
                  <StatusChip status={fb.status} />
                </View>
              </View>
              {fb.notes ? (
                <View style={styles.block}>
                  <Text style={styles.blockLabel}>Notes</Text>
                  <Text style={styles.body}>{fb.notes}</Text>
                </View>
              ) : null}
              {fb.proof_photos?.length ? (
                <View style={styles.block}>
                  <Text style={styles.blockLabel}>Proof of work</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
                    {fb.proof_photos.map((p: string) => (
                      <Image key={p} source={{ uri: fileUrl(p, token) }} style={styles.refPhoto} contentFit="cover" />
                    ))}
                  </ScrollView>
                </View>
              ) : null}
              {fb.signature ? (
                <View style={styles.block}>
                  <Text style={styles.blockLabel}>Signature</Text>
                  <SignaturePreview data={fb.signature} />
                </View>
              ) : null}
              {fb.received_amount ? (
                <View style={styles.block}>
                  <Text style={styles.blockLabel}>Amount received</Text>
                  <Text style={styles.amountText}>{fb.received_amount}</Text>
                </View>
              ) : null}
              {fb.completed_at ? (
                <View style={styles.infoPill}>
                  <Ionicons name="checkmark-done" size={16} color={colors.success} />
                  <Text style={styles.infoText}>Completed {fmt(fb.completed_at)}</Text>
                </View>
              ) : null}
            </View>
          ) : (
            <View style={styles.awaiting}>
              <Ionicons name="hourglass-outline" size={22} color={colors.onSurfaceMuted} />
              <Text style={styles.awaitingText}>Awaiting technician feedback</Text>
            </View>
          )
        ) : (
          <View style={{ gap: spacing.lg }}>
            <View style={styles.block}>
              <Text style={styles.blockLabel}>Job status</Text>
              <Segmented
                testID="feedback-status-segment"
                options={[
                  { label: "Pending", value: "pending" },
                  { label: "In Progress", value: "in_progress" },
                  { label: "Completed", value: "completed" },
                ]}
                value={status}
                onChange={setStatus}
              />
            </View>
            <Field
              label="Notes"
              testID="feedback-notes-input"
              value={notes}
              onChangeText={setNotes}
              placeholder="Add notes about the work done..."
              multiline
            />
            <Field
              label="Amount received"
              testID="feedback-amount-input"
              value={receivedAmount}
              onChangeText={setReceivedAmount}
              placeholder="e.g. 150"
              keyboardType="numeric"
            />
            <View style={styles.block}>
              <Text style={styles.blockLabel}>Proof of work</Text>
              <PhotoPicker photos={proofPhotos} onChange={setProofPhotos} token={token} />
            </View>
            <View style={styles.block}>
              <Text style={styles.blockLabel}>Signature</Text>
              {signatureData ? (
                <View>
                  <SignaturePreview data={signatureData} />
                  <Pressable testID="redo-signature-button" onPress={openSignature} style={styles.redoBtn}>
                    <Ionicons name="refresh" size={16} color={colors.brand} />
                    <Text style={styles.redoText}>Redo signature</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable testID="add-signature-button" onPress={openSignature} style={styles.sigBox}>
                  <Ionicons name="create-outline" size={22} color={colors.brand} />
                  <Text style={styles.sigText}>Tap to sign</Text>
                </Pressable>
              )}
            </View>
          </View>
        )}
      </View>
    </>
  );

  return (
    <View style={styles.container}>
      {isMaster ? (
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}>{Body}</ScrollView>
      ) : (
        <>
          <KeyboardAwareScrollView contentContainerStyle={{ paddingBottom: 130 }} bottomOffset={90} keyboardShouldPersistTaps="handled">
            {Body}
          </KeyboardAwareScrollView>
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
            <PrimaryButton title="Submit Feedback" onPress={submit} loading={submitting} testID="submit-feedback-button" />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md, backgroundColor: colors.surface, padding: spacing.xl },
  errText: { fontSize: font.lg, color: colors.onSurface, fontWeight: "600" },
  hero: { height: 260, backgroundColor: colors.surfaceTertiary },
  back: {
    position: "absolute",
    left: spacing.lg,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(28,28,30,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  editBtn: {
    position: "absolute",
    right: spacing.lg,
    height: 40,
    paddingHorizontal: spacing.md,
    borderRadius: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(28,28,30,0.45)",
  },
  editText: { color: "#FFFFFF", fontSize: font.base, fontWeight: "700" },
  heroBottom: { position: "absolute", left: 0, right: 0, bottom: 0, padding: spacing.lg, gap: spacing.sm },
  heroChips: { flexDirection: "row", gap: spacing.sm },
  heroTitle: { fontSize: font["2xl"], fontWeight: "800", color: "#FFFFFF" },
  heroLoc: { flexDirection: "row", alignItems: "center", gap: 5 },
  heroLocText: { flex: 1, color: "rgba(255,255,255,0.9)", fontSize: font.base },
  section: { padding: spacing.lg, gap: spacing.lg },
  block: { gap: spacing.sm },
  blockLabel: { fontSize: font.sm, fontWeight: "800", color: colors.onSurfaceMuted, textTransform: "uppercase", letterSpacing: 0.4 },
  body: { fontSize: font.lg, color: colors.onSurface, lineHeight: 24 },
  detailsCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  detailLabel: { fontSize: font.base, color: colors.onSurfaceMuted, fontWeight: "600", width: 120 },
  detailValue: { flex: 1, fontSize: font.base, color: colors.onSurface, fontWeight: "700", textAlign: "right" },
  callRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  callIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brandPrimary, alignItems: "center", justifyContent: "center" },
  callLabel: { fontSize: font.sm, color: colors.onSurfaceMuted, fontWeight: "600" },
  callNumber: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface, marginTop: 1 },
  assigneeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  assigneeName: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  infoPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    alignSelf: "flex-start",
    backgroundColor: colors.brandTertiary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  infoText: { fontSize: font.base, fontWeight: "700", color: colors.brandPrimary },
  refPhoto: { width: 120, height: 120, borderRadius: radius.md, backgroundColor: colors.surfaceTertiary },
  divider: { height: 1, backgroundColor: colors.divider, marginVertical: spacing.xs },
  feedbackTitle: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface },
  awaiting: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceTertiary,
    padding: spacing.lg,
    borderRadius: radius.md,
  },
  awaitingText: { fontSize: font.lg, color: colors.onSurfaceMuted, fontWeight: "600" },
  amountText: { fontSize: font["2xl"], fontWeight: "800", color: colors.success },
  signatureView: {
    height: 140,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sigBox: {
    height: 100,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.surfaceSecondary,
  },
  sigText: { fontSize: font.base, fontWeight: "600", color: colors.brand },
  redoBtn: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: spacing.sm, alignSelf: "flex-start" },
  redoText: { fontSize: font.base, fontWeight: "700", color: colors.brand },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: "rgba(249,249,248,0.96)",
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});

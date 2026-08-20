import { Linking } from "react-native";
import * as ImagePicker from "expo-image-picker";

export type PickResult = { uris: string[]; denied?: boolean };

async function ensureLibraryPermission(): Promise<"granted" | "denied" | "blocked"> {
  const current = await ImagePicker.getMediaLibraryPermissionsAsync();
  if (current.granted) return "granted";
  if (current.canAskAgain) {
    const req = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (req.granted) return "granted";
    return req.canAskAgain ? "denied" : "blocked";
  }
  return "blocked";
}

async function ensureCameraPermission(): Promise<"granted" | "denied" | "blocked"> {
  const current = await ImagePicker.getCameraPermissionsAsync();
  if (current.granted) return "granted";
  if (current.canAskAgain) {
    const req = await ImagePicker.requestCameraPermissionsAsync();
    if (req.granted) return "granted";
    return req.canAskAgain ? "denied" : "blocked";
  }
  return "blocked";
}

export async function pickFromLibrary(multiple = true): Promise<PickResult> {
  const status = await ensureLibraryPermission();
  if (status === "blocked") {
    return { uris: [], denied: true };
  }
  if (status === "denied") return { uris: [] };
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsMultipleSelection: multiple,
    quality: 0.6,
    selectionLimit: 6,
  });
  if (res.canceled) return { uris: [] };
  return { uris: res.assets.map((a) => a.uri) };
}

export async function takePhoto(): Promise<PickResult> {
  const status = await ensureCameraPermission();
  if (status === "blocked") return { uris: [], denied: true };
  if (status === "denied") return { uris: [] };
  const res = await ImagePicker.launchCameraAsync({ quality: 0.6 });
  if (res.canceled) return { uris: [] };
  return { uris: res.assets.map((a) => a.uri) };
}

export function openSettings() {
  Linking.openSettings();
}

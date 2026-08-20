import { Linking } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";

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

export async function takeSelfie(): Promise<PickResult> {
  const status = await ensureCameraPermission();
  if (status === "blocked") return { uris: [], denied: true };
  if (status === "denied") return { uris: [] };
  const res = await ImagePicker.launchCameraAsync({
    quality: 0.5,
    cameraType: ImagePicker.CameraType.front,
  });
  if (res.canceled) return { uris: [] };
  return { uris: res.assets.map((a) => a.uri) };
}

export type LocationResult = {
  latitude?: number;
  longitude?: number;
  address?: string;
  denied?: boolean;
  canceled?: boolean;
};

export async function getCurrentLocation(): Promise<LocationResult> {
  const current = await Location.getForegroundPermissionsAsync();
  let granted = current.granted;
  if (!granted) {
    if (!current.canAskAgain) return { denied: true };
    const req = await Location.requestForegroundPermissionsAsync();
    granted = req.granted;
    if (!granted) return req.canAskAgain ? { canceled: true } : { denied: true };
  }
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  let address = "";
  try {
    const geo = await Location.reverseGeocodeAsync({
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
    });
    if (geo && geo.length) {
      const g = geo[0];
      address = [g.name, g.street, g.city, g.region].filter(Boolean).join(", ");
    }
  } catch {
    // reverse geocode is best-effort
  }
  return { latitude: pos.coords.latitude, longitude: pos.coords.longitude, address };
}

export function openSettings() {
  Linking.openSettings();
}

export type Pin = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  address?: string;
  timestamp: string;
  selfie_path: string;
};

export function pinTime(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function pinMonthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

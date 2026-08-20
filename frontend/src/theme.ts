export const colors = {
  surface: "#F9F9F8",
  onSurface: "#1C1C1E",
  onSurfaceMuted: "#6E6E70",
  surfaceSecondary: "#FFFFFF",
  surfaceTertiary: "#F2F2F0",
  onSurfaceTertiary: "#3A3A3C",
  surfaceInverse: "#1C1C1E",
  onSurfaceInverse: "#FFFFFF",
  brand: "#4C6B5A",
  brandPrimary: "#3B5546",
  onBrandPrimary: "#FFFFFF",
  brandSecondary: "#D8E2DC",
  onBrandSecondary: "#2B4033",
  brandTertiary: "#EAF0EC",
  onBrandTertiary: "#3B5546",
  success: "#3E6647",
  onSuccess: "#FFFFFF",
  warning: "#B37700",
  onWarning: "#FFFFFF",
  error: "#A33B31",
  onError: "#FFFFFF",
  info: "#4A4A4A",
  border: "#E5E5E3",
  borderStrong: "#D1D1CE",
  divider: "#E5E5E3",
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  "2xl": 32,
  "3xl": 48,
};

export const radius = {
  sm: 6,
  md: 12,
  lg: 20,
  pill: 999,
};

export const font = {
  sm: 12,
  base: 14,
  lg: 16,
  xl: 20,
  "2xl": 24,
};

export const shadow = {
  card: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  float: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 6,
  },
};

export const STATUS_META: Record<string, { label: string; bg: string; fg: string; icon: string }> = {
  pending: { label: "Pending", bg: "#F2F2F0", fg: "#6E6E70", icon: "time-outline" },
  in_progress: { label: "In Progress", bg: "#FBEFD6", fg: "#8A5D00", icon: "sync-outline" },
  completed: { label: "Completed", bg: "#DCEADF", fg: "#3E6647", icon: "checkmark-circle-outline" },
};

export const PRIORITY_META: Record<string, { label: string; bg: string; fg: string }> = {
  low: { label: "Low", bg: "#EAF0EC", fg: "#3B5546" },
  medium: { label: "Medium", bg: "#FBEFD6", fg: "#8A5D00" },
  high: { label: "High", bg: "#F7DED9", fg: "#A33B31" },
};

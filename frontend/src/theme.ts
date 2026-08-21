export const colors = {
  // Charcoal dark surfaces
  surface: "#0E1116",
  onSurface: "#F2F4F7",
  onSurfaceMuted: "#8A93A2",
  surfaceSecondary: "#171B22",
  surfaceTertiary: "#212732",
  onSurfaceTertiary: "#C3C9D4",
  surfaceInverse: "#F2F4F7",
  onSurfaceInverse: "#0E1116",

  // Vibrant teal accent
  brand: "#2DD4BF",
  brandPrimary: "#2DD4BF",
  onBrandPrimary: "#03251F",
  brandSecondary: "#0E3B34",
  onBrandSecondary: "#7DE8D6",
  brandTertiary: "#13272A",
  onBrandTertiary: "#5EEAD4",

  success: "#34D399",
  onSuccess: "#03251F",
  warning: "#FBBF24",
  onWarning: "#241A03",
  error: "#EF4444",
  onError: "#FFFFFF",
  info: "#94A3B8",

  border: "#262C37",
  borderStrong: "#3A4250",
  divider: "#20262F",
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
  sm: 10,
  md: 16,
  lg: 26,
  pill: 999,
};

export const font = {
  sm: 12,
  base: 14,
  lg: 16,
  xl: 20,
  "2xl": 26,
};

export const shadow = {
  card: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 3,
  },
  float: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 8,
  },
};

export const STATUS_META: Record<string, { label: string; bg: string; fg: string; icon: string }> = {
  pending: { label: "Pending", bg: "#212732", fg: "#9AA4B2", icon: "time-outline" },
  in_progress: { label: "In Progress", bg: "#2A2410", fg: "#F5C451", icon: "sync-outline" },
  completed: { label: "Completed", bg: "#0F2A22", fg: "#34D399", icon: "checkmark-circle-outline" },
};

export const PRIORITY_META: Record<string, { label: string; bg: string; fg: string }> = {
  low: { label: "Low", bg: "#13272A", fg: "#5EEAD4" },
  medium: { label: "Medium", bg: "#2A2410", fg: "#F5C451" },
  high: { label: "High", bg: "#2E1A1A", fg: "#F87171" },
};

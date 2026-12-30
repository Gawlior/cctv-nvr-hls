export interface LegacyStats {
  totalCctv: number;
  activeCctv: number;
  inactiveCctv: number;
  groups: number;
  wifiActive: number;
  visitsToday: number;
  visits30d: number;
  visitsTotal: number;
}

export interface LegacyCctv {
  id: string;
  name: string;
  groupId: string | null;
  groupName: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  url: string | null;
  sortOrder: number;
  isActive: boolean;
  portalSlug: string | null;
}

export interface LegacyCctvInput {
  name: string;
  groupId: string | null;
  groupName?: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  isActive: boolean;
  sortOrder: number;
}

export interface GroupItem {
  id: string;
  name: string;
  sortOrder: number;
}

export interface WifiItem {
  id: string;
  name: string;
  ssid: string;
  password: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface WifiInput {
  name: string;
  ssid: string;
  password: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface SettingsData {
  nm: string;
  running_text: string;
}

export interface ProfileData {
  name: string;
  address: string;
  phone: string;
  email: string;
  logo: string;
  description: string;
  timeZone: string;
}

export interface DomainItem {
  id: string;
  cabangId: string | null;
  name: string;
  isActive: boolean;
}

export interface Device {
  serial: string;
  status: string;
  model: string;
  product: string;
  manufacturer: string;
}

export interface DeviceDetails {
  serial: string;
  model: string;
  manufacturer: string;
  androidVersion: string;
  sdkLevel: string;
  battery: string;
  resolution: string;
}

export interface AndroidFile {
  name: string;
  isDirectory: boolean;
  isLink: boolean;
  size: number;
  date: string;
  permissions: string;
}

export interface AppsList {
  user: string[];
  system: string[];
}

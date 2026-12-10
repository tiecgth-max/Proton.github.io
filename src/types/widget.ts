export type DashboardSection = 'widget' | 'api' | 'library' | 'history';

export type WidgetConfigTab = 'media' | 'layout' | 'alert' | 'api';

export type VideoFitMode = 'contain' | 'cover';

export type VideoPosition = 'center' | 'bottom' | 'top';

export type StageBackdrop = 'alpha' | 'dark' | 'chroma';

export type ConnectionState = 'idle' | 'connecting' | 'live' | 'error';

export interface StoredEffectRecord {
  id: string;
  name: string;
  size: number;
  createdAt: number;
  blob: Blob;
}

export interface WidgetSettings {
  fit: VideoFitMode;
  volume: number;
  scale: number;
  position: VideoPosition;
  loopIdle: boolean;
  showAlertBanner: boolean;
  alertTemplate: string;
  accentColor: string;
  alertDurationSec: number;
  fontSizePx: number;
}

export interface ApiSettings {
  apiKey: string;
  minAmount: number;
  intervalSec: number;
}

export interface DonationEvent {
  id: string;
  donorName: string;
  amount: number;
  message: string;
  timestamp: string;
  source: 'api' | 'simulated';
  triggered: boolean;
}

export interface LogEntry {
  id: string;
  time: string;
  message: string;
  type: 'info' | 'ok' | 'err';
}

export interface TriggerFxPayload {
  type: 'TRIGGER_FX';
  name: string;
  amount: number;
  message: string;
  settings?: Partial<WidgetSettings>;
}

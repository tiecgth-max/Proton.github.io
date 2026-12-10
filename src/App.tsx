import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  KeyRound,
  Menu,
  Play,
  RefreshCw,
  Square,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { DonationsAndLogs } from './components/DonationsAndLogs';
import { Sidebar } from './components/Sidebar';
import { SoloOverlay } from './components/SoloOverlay';
import { StagePreview } from './components/StagePreview';
import {
  ApiSettings,
  ConnectionState,
  DashboardSection,
  DonationEvent,
  LogEntry,
  StageBackdrop,
  StoredEffectRecord,
  TriggerFxPayload,
  WidgetConfigTab,
  WidgetSettings,
} from './types/widget';
import {
  deleteEffectRecord,
  formatBytes,
  listEffectRecords,
  saveEffectBlob,
} from './utils/effectDb';

const ENDPOINT_URL = 'https://api.easydonate.app/api/v1/donations';
const STORAGE_WIDGET_KEY = 'easydonate_widget_settings_v1';
const STORAGE_API_KEY = 'easydonate_api_settings_v1';
const STORAGE_FX_ID_KEY = 'easydonate_current_fx_id_v1';
const STORAGE_THEME_KEY = 'easydonate_theme_v1';

const DEFAULT_WIDGET_SETTINGS: WidgetSettings = {
  fit: 'contain',
  volume: 80,
  scale: 100,
  position: 'center',
  loopIdle: true,
  showAlertBanner: false,
  alertTemplate: '{name} โดเนต {amount} บาท',
  accentColor: '#F59E0B',
  alertDurationSec: 5,
  fontSizePx: 20,
};

const DEFAULT_API_SETTINGS: ApiSettings = {
  apiKey: '',
  minAmount: 1,
  intervalSec: 4,
};

const ACCENT_PRESETS = [
  { label: 'Amber', value: '#F59E0B' },
  { label: 'Sky', value: '#0EA5E9' },
  { label: 'Emerald', value: '#10B981' },
  { label: 'Rose', value: '#F43F5E' },
  { label: 'Violet', value: '#8B5CF6' },
];

function loadSavedJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as Partial<T>) };
  } catch {
    return fallback;
  }
}

export default function App() {
  const fxIdFromQuery = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('fx');
  }, []);

  if (fxIdFromQuery) {
    return <SoloOverlay fxId={fxIdFromQuery} />;
  }

  return <WidgetDashboard />;
}

function WidgetDashboard() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const isInitialSyncRef = useRef<boolean>(true);
  const pollingTimerRef = useRef<number | null>(null);
  const alertQueueRef = useRef<{ name: string; amount: number; message: string }[]>([]);
  const isPlayingQueueRef = useRef<boolean>(false);
  const queueTimerRef = useRef<number | null>(null);
  const blobUrlRef = useRef<string>('');

  const [isDark, setIsDark] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_THEME_KEY) === 'dark';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<DashboardSection>('widget');
  const [configTab, setConfigTab] = useState<WidgetConfigTab>('media');
  const [stageBackdrop, setStageBackdrop] = useState<StageBackdrop>('alpha');

  const [widgetSettings, setWidgetSettings] = useState<WidgetSettings>(() =>
    loadSavedJson(STORAGE_WIDGET_KEY, DEFAULT_WIDGET_SETTINGS)
  );
  const [apiSettings, setApiSettings] = useState<ApiSettings>(() =>
    loadSavedJson(STORAGE_API_KEY, DEFAULT_API_SETTINGS)
  );

  const [effects, setEffects] = useState<StoredEffectRecord[]>([]);
  const [currentFxId, setCurrentFxId] = useState<string>(() => {
    return localStorage.getItem(STORAGE_FX_ID_KEY) || '';
  });
  const [currentBlobUrl, setCurrentBlobUrl] = useState<string>('');
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [showApiKey, setShowApiKey] = useState<boolean>(false);

  const [isPolling, setIsPolling] = useState<boolean>(false);
  const [connectionState, setConnectionState] = useState<ConnectionState>('idle');
  const [connectionMessage, setConnectionMessage] = useState<string>('ยังไม่เริ่มเชื่อมต่อ API');

  const [activeAlert, setActiveAlert] = useState<{
    name: string;
    amount: number;
    message: string;
  } | null>(null);
  const [replayNonce, setReplayNonce] = useState<number>(0);

  const [donations, setDonations] = useState<DonationEvent[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([
    {
      id: 'init',
      time: new Date().toLocaleTimeString('th-TH'),
      message: 'พร้อมทำงาน — อัปโหลดไฟล์ .webm และใส่ API Key (read:donations) เพื่อเริ่มต้น',
      type: 'info',
    },
  ]);

  const appendLog = useCallback((message: string, type: 'info' | 'ok' | 'err' = 'info') => {
    const entry: LogEntry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      time: new Date().toLocaleTimeString('th-TH'),
      message,
      type,
    };
    setLogs((prev) => [entry, ...prev].slice(0, 120));
  }, []);

  // Sync theme class on document root
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem(STORAGE_THEME_KEY, isDark ? 'dark' : 'light');
  }, [isDark]);

  // Persist settings
  useEffect(() => {
    localStorage.setItem(STORAGE_WIDGET_KEY, JSON.stringify(widgetSettings));
  }, [widgetSettings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_API_KEY, JSON.stringify(apiSettings));
  }, [apiSettings]);

  useEffect(() => {
    if (currentFxId) {
      localStorage.setItem(STORAGE_FX_ID_KEY, currentFxId);
    } else {
      localStorage.removeItem(STORAGE_FX_ID_KEY);
    }
  }, [currentFxId]);

  // Setup BroadcastChannel
  useEffect(() => {
    const bc = new BroadcastChannel('easydonate_fx_channel');
    channelRef.current = bc;
    return () => {
      bc.close();
      channelRef.current = null;
    };
  }, []);

  // Load saved effects from IndexedDB
  const refreshEffects = useCallback(
    async (preferredId?: string) => {
      try {
        const list = await listEffectRecords();
        setEffects(list);
        const targetId = preferredId ?? currentFxId;
        const matched = list.find((item) => item.id === targetId) || list[0] || null;
        if (matched) {
          setCurrentFxId(matched.id);
          if (blobUrlRef.current) {
            URL.revokeObjectURL(blobUrlRef.current);
          }
          const nextUrl = URL.createObjectURL(matched.blob);
          blobUrlRef.current = nextUrl;
          setCurrentBlobUrl(nextUrl);
        } else {
          setCurrentFxId('');
          if (blobUrlRef.current) {
            URL.revokeObjectURL(blobUrlRef.current);
            blobUrlRef.current = '';
          }
          setCurrentBlobUrl('');
        }
      } catch (err) {
        appendLog(
          `ไม่สามารถโหลดไฟล์จาก IndexedDB ได้: ${err instanceof Error ? err.message : 'Unknown error'}`,
          'err'
        );
      }
    },
    [appendLog, currentFxId]
  );

  useEffect(() => {
    refreshEffects();
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }
      if (queueTimerRef.current) {
        window.clearTimeout(queueTimerRef.current);
      }
      if (pollingTimerRef.current) {
        window.clearInterval(pollingTimerRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentEffect = useMemo(
    () => effects.find((item) => item.id === currentFxId) || null,
    [effects, currentFxId]
  );

  // Build Browser Source URL
  const generatedLink = useMemo(() => {
    if (!currentFxId) return '';
    const base = window.location.href.split('?')[0];
    const params = new URLSearchParams();
    params.set('fx', currentFxId);
    params.set('fit', widgetSettings.fit);
    params.set('vol', String(widgetSettings.volume));
    if (widgetSettings.scale !== 100) params.set('scale', String(widgetSettings.scale));
    if (widgetSettings.position !== 'center') params.set('pos', widgetSettings.position);
    if (!widgetSettings.loopIdle) params.set('loop', '0');
    if (widgetSettings.showAlertBanner) {
      params.set('banner', '1');
      params.set('color', widgetSettings.accentColor);
      params.set('dur', String(widgetSettings.alertDurationSec));
      params.set('fs', String(widgetSettings.fontSizePx));
      if (widgetSettings.alertTemplate !== DEFAULT_WIDGET_SETTINGS.alertTemplate) {
        params.set('tpl', widgetSettings.alertTemplate);
      }
    }
    return `${base}?${params.toString()}`;
  }, [currentFxId, widgetSettings]);

  // Queue playback processor
  const processNextInQueue = useCallback(() => {
    if (isPlayingQueueRef.current) return;
    const next = alertQueueRef.current.shift();
    if (!next) {
      setActiveAlert(null);
      return;
    }

    isPlayingQueueRef.current = true;
    setActiveAlert(next);
    setReplayNonce((n) => n + 1);

    const payload: TriggerFxPayload = {
      type: 'TRIGGER_FX',
      name: next.name,
      amount: next.amount,
      message: next.message,
    };
    channelRef.current?.postMessage(payload);

    queueTimerRef.current = window.setTimeout(() => {
      isPlayingQueueRef.current = false;
      setActiveAlert(null);
      processNextInQueue();
    }, widgetSettings.alertDurationSec * 1000);
  }, [widgetSettings.alertDurationSec]);

  const enqueueDonationTrigger = useCallback(
    (name: string, amount: number, message: string) => {
      alertQueueRef.current.push({ name, amount, message });
      processNextInQueue();
    },
    [processNextInQueue]
  );

  // Handle file upload
  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.webm') && file.type !== 'video/webm') {
      appendLog(`ไฟล์ "${file.name}" ไม่ใช่ .webm — แนะนำให้ใช้ไฟล์ .webm เพื่อรองรับพื้นหลังโปร่งใส`, 'err');
    }
    try {
      const saved = await saveEffectBlob(file);
      await refreshEffects(saved.id);
      appendLog(`อัปโหลดและสร้างลิงก์เอฟเฟกต์สำเร็จสำหรับ "${saved.name}"`, 'ok');
    } catch (err) {
      appendLog(
        `บันทึกไฟล์ไม่สำเร็จ: ${err instanceof Error ? err.message : 'Unknown error'}`,
        'err'
      );
    }
  };

  const handleSelectEffect = (record: StoredEffectRecord) => {
    setCurrentFxId(record.id);
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(record.blob);
    blobUrlRef.current = nextUrl;
    setCurrentBlobUrl(nextUrl);
    appendLog(`สลับไปใช้เอฟเฟกต์ "${record.name}"`);
  };

  const handleDeleteEffect = async (record: StoredEffectRecord) => {
    await deleteEffectRecord(record.id);
    appendLog(`ลบเอฟเฟกต์ "${record.name}" ออกจากคลังแล้ว`);
    await refreshEffects(record.id === currentFxId ? '' : currentFxId);
  };

  const handleCopyLink = async () => {
    if (!generatedLink) return;
    try {
      await navigator.clipboard.writeText(generatedLink);
      setCopied(true);
      appendLog('คัดลอกลิงก์เอฟเฟกต์สำหรับ OBS ไปยังคลิปบอร์ดแล้ว');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      appendLog('ไม่สามารถคัดลอกลิงก์อัตโนมัติได้ กรุณาคัดลอกจากช่อง URL', 'err');
    }
  };

  // EasyDonate API polling
  const apiSettingsRef = useRef(apiSettings);
  apiSettingsRef.current = apiSettings;

  const pollEasyDonate = useCallback(async () => {
    const { apiKey, minAmount } = apiSettingsRef.current;
    const trimmedKey = apiKey.trim();

    if (!trimmedKey) {
      setConnectionState('error');
      setConnectionMessage('กรุณากรอก Bearer API Key');
      appendLog('ยังไม่ได้ใส่ API Key (read:donations)', 'err');
      return;
    }

    try {
      const response = await fetch(ENDPOINT_URL, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${trimmedKey}`,
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        setConnectionState('error');
        setConnectionMessage(`HTTP ${response.status}`);
        appendLog(
          `API ตอบกลับผิดพลาด HTTP ${response.status} — ตรวจสอบ API Key และสิทธิ์ read:donations`,
          'err'
        );
        return;
      }

      const payload = await response.json();
      const rawList = Array.isArray(payload.data)
        ? payload.data
        : payload.data?.donations || payload.data?.items || [];

      setConnectionState('live');
      setConnectionMessage(`เชื่อมต่อสำเร็จ · ซิงก์ล่าสุด ${new Date().toLocaleTimeString('th-TH')}`);

      if (isInitialSyncRef.current) {
        rawList.forEach((d: Record<string, unknown>) => {
          const id = String(d.id || d._id || `${d.created_at}_${d.amount}`);
          seenIdsRef.current.add(id);
        });
        isInitialSyncRef.current = false;
        appendLog(`ซิงก์ข้อมูลเดิมเรียบร้อย (${rawList.length} รายการ) — รอรับยอดโดเนตใหม่...`, 'ok');
        return;
      }

      const chronological = [...rawList].reverse();
      for (const d of chronological as Record<string, unknown>[]) {
        const id = String(d.id || d._id || `${d.created_at}_${d.amount}`);
        if (!seenIdsRef.current.has(id)) {
          seenIdsRef.current.add(id);
          const amount = Number(d.amount || 0);
          const donorName = String(d.donor_name || d.name || d.username || 'ผู้ไม่ประสงค์ออกนาม');
          const message = String(d.message || d.comment || '');
          const passedMin = amount >= minAmount;

          setDonations((prev) => [
            {
              id,
              donorName,
              amount,
              message,
              timestamp: new Date().toLocaleTimeString('th-TH'),
              source: 'api',
              triggered: passedMin,
            },
            ...prev,
          ]);

          if (passedMin) {
            appendLog(
              `โดเนตใหม่: ${donorName} จำนวน ${amount} บาท ${message ? `(${message})` : ''}`,
              'ok'
            );
            enqueueDonationTrigger(donorName, amount, message);
          } else {
            appendLog(`ข้ามรายการ ${donorName} (${amount} บาท) เนื่องจากน้อยกว่าขั้นต่ำ ${minAmount} บาท`);
          }
        }
      }
    } catch (err) {
      setConnectionState('error');
      setConnectionMessage('เชื่อมต่อ API ไม่สำเร็จ');
      appendLog(
        `Fetch Error: ${err instanceof Error ? err.message : 'ไม่สามารถติดต่อเซิร์ฟเวอร์ได้'}`,
        'err'
      );
    }
  }, [appendLog, enqueueDonationTrigger]);

  const stopPolling = useCallback(() => {
    if (pollingTimerRef.current) {
      window.clearInterval(pollingTimerRef.current);
      pollingTimerRef.current = null;
    }
    setIsPolling(false);
    setConnectionState('idle');
    setConnectionMessage('หยุดการเชื่อมต่อแล้ว');
    appendLog('หยุดการอ่าน EasyDonate API แล้ว');
  }, [appendLog]);

  const startPolling = useCallback(() => {
    if (pollingTimerRef.current) {
      window.clearInterval(pollingTimerRef.current);
    }
    const sec = Math.max(2, Math.min(60, Number(apiSettings.intervalSec || 4)));
    isInitialSyncRef.current = true;
    setIsPolling(true);
    setConnectionState('connecting');
    setConnectionMessage(`กำลังดึงข้อมูลทุก ${sec} วินาที`);
    appendLog(`เริ่มดึงรายการโดเนตจาก ${ENDPOINT_URL} ทุกๆ ${sec} วินาที`);

    pollEasyDonate();
    pollingTimerRef.current = window.setInterval(pollEasyDonate, sec * 1000);
  }, [apiSettings.intervalSec, appendLog, pollEasyDonate]);

  const handleSimulateDonation = (amount = 50, withLongMessage = false) => {
    const names = ['สายเปย์ตัวจริง', 'FC ช่องนี้', 'ผู้สนับสนุนใจดี', 'คุณกิตติ'];
    const donorName = names[Math.floor(Math.random() * names.length)];
    const message = withLongMessage
      ? 'สตรีมสนุกมากครับ สู้ๆ นะครับเป็นกำลังใจให้ตลอดเลย!'
      : 'จัดไป 1 ดอกครับ!';

    const eventRecord: DonationEvent = {
      id: `sim_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      donorName,
      amount,
      message,
      timestamp: new Date().toLocaleTimeString('th-TH'),
      source: 'simulated',
      triggered: true,
    };

    setDonations((prev) => [eventRecord, ...prev]);
    appendLog(`[จำลองโดเนต] ${donorName} จำนวน ${amount} บาท`, 'ok');
    enqueueDonationTrigger(donorName, amount, message);
  };

  const handleReplayEffect = () => {
    setReplayNonce((n) => n + 1);
    channelRef.current?.postMessage({
      type: 'TRIGGER_FX',
      name: 'ทดสอบเอฟเฟกต์',
      amount: 100,
      message: '',
    } satisfies TriggerFxPayload);
    appendLog('ส่งคำสั่งเล่นเอฟเฟกต์ .webm ซ้ำไปยังเวทีและหน้าต่างแยกแล้ว');
  };

  const sectionTitle =
    activeSection === 'widget'
      ? 'วิดเจ็ตเอฟเฟกต์ .webm'
      : activeSection === 'api'
        ? 'เชื่อมต่อ EasyDonate API'
        : activeSection === 'library'
          ? 'คลังไฟล์เอฟเฟกต์ .webm'
          : 'ประวัติโดเนตและบันทึก API';

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        connectionState={connectionState}
        connectionMessage={connectionMessage}
        effectCount={effects.length}
        donationCount={donations.length}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Workspace Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-sm sm:px-6 dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="เปิดเมนู"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>แดชบอร์ด</span>
                <span aria-hidden="true">/</span>
                <span>โดเนต</span>
                <span aria-hidden="true">/</span>
                <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                  {sectionTitle}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleSimulateDonation(50)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Play className="h-3.5 w-3.5 text-amber-500" />
              ทดสอบโดเนต
            </button>
            <button
              type="button"
              onClick={isPolling ? stopPolling : startPolling}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors ${
                isPolling
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-sky-600 hover:bg-sky-700'
              }`}
            >
              {isPolling ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  หยุดอ่าน API
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  เริ่มอ่าน API
                </>
              )}
            </button>
          </div>
        </header>

        {/* Main Workspace Body */}
        <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 p-4 sm:p-6">
          {/* Hidden global file input */}
          <input
            ref={fileInputRef}
            type="file"
            accept="video/webm"
            className="hidden"
            onChange={(e) => {
              handleFileUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          {/* Top OBS Browser Source URL Bar (Always prominent on Widget & Library views) */}
          {(activeSection === 'widget' || activeSection === 'library') && (
            <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h1 className="text-base font-bold text-slate-900 dark:text-white">
                    ลิงก์วิดเจ็ตสำหรับ OBS Browser Source
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    คัดลอกลิงก์นี้ไปวางใน OBS Studio (แนะนำขนาด 1920 × 1080) · พื้นหลังโปร่งใสอัตโนมัติ · ใช้งานร่วมกับหน้านี้เพื่อรับสัญญาณโดเนต
                  </p>
                </div>
              </div>

              <div className="mt-3.5 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  readOnly
                  value={generatedLink}
                  placeholder="อัปโหลดไฟล์ .webm ด้านล่างเพื่อสร้างลิงก์วิดเจ็ตแยก..."
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-sky-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-sky-400"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!generatedLink}
                    onClick={handleCopyLink}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์'}
                  </button>
                  {generatedLink ? (
                    <a
                      href={generatedLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      เปิดลิงก์แยก
                    </a>
                  ) : (
                    <span className="inline-flex cursor-not-allowed items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-xs font-semibold text-slate-400 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-600">
                      <ExternalLink className="h-3.5 w-3.5" />
                      เปิดลิงก์แยก
                    </span>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* SECTION 1: WIDGET STUDIO (EasyDonate Widget Editor Layout) */}
          {activeSection === 'widget' && (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
              {/* Left Configurator Panel (5 cols) */}
              <div className="space-y-4 xl:col-span-5">
                <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                  {/* Config Sub-Tabs */}
                  <div className="grid grid-cols-4 border-b border-slate-200 p-1.5 dark:border-slate-800">
                    {(
                      [
                        { id: 'media', label: 'ไฟล์ .webm' },
                        { id: 'layout', label: 'การแสดงผล' },
                        { id: 'alert', label: 'แจ้งเตือน' },
                        { id: 'api', label: 'API ด่วน' },
                      ] as { id: WidgetConfigTab; label: string }[]
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setConfigTab(tab.id)}
                        className={`whitespace-nowrap rounded-lg px-2 py-2 text-xs font-semibold transition-colors ${
                          configTab === tab.id
                            ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Config Tab Content */}
                  <div className="space-y-5 p-5">
                    {configTab === 'media' && (
                      <>
                        <div>
                          <label className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            อัปโหลดไฟล์เอฟเฟกต์วิดีโอ (.webm โปร่งใส)
                          </label>
                          <div
                            onClick={() => fileInputRef.current?.click()}
                            onDragOver={(e) => {
                              e.preventDefault();
                              setIsDraggingFile(true);
                            }}
                            onDragLeave={() => setIsDraggingFile(false)}
                            onDrop={(e) => {
                              e.preventDefault();
                              setIsDraggingFile(false);
                              handleFileUpload(e.dataTransfer.files?.[0]);
                            }}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                fileInputRef.current?.click();
                              }
                            }}
                            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors ${
                              isDraggingFile
                                ? 'border-sky-500 bg-sky-50 dark:bg-sky-500/10'
                                : 'border-slate-300 bg-slate-50/70 hover:border-sky-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950/50 dark:hover:border-sky-500'
                            }`}
                          >
                            <UploadCloud className="h-7 w-7 text-sky-600 dark:text-sky-400" />
                            <p className="mt-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
                              คลิกหรือลากไฟล์ .webm มาวางที่นี่
                            </p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              บันทึกในเบราว์เซอร์อัตโนมัติ (IndexedDB) ไม่ต้องอัปโหลดขึ้นเซิร์ฟเวอร์
                            </p>
                          </div>
                        </div>

                        {currentEffect && (
                          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950">
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {currentEffect.name}
                              </div>
                              <div className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                {formatBytes(currentEffect.size)} · ID: {currentEffect.id}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                            >
                              เปลี่ยนไฟล์
                            </button>
                          </div>
                        )}

                        {effects.length > 0 && (
                          <div>
                            <div className="mb-2 flex items-center justify-between">
                              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                เอฟเฟกต์ที่บันทึกไว้ ({effects.length})
                              </span>
                              <button
                                type="button"
                                onClick={() => setActiveSection('library')}
                                className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
                              >
                                จัดการทั้งหมด
                              </button>
                            </div>
                            <div className="max-h-40 space-y-1.5 overflow-y-auto">
                              {effects.map((item) => {
                                const isSelected = item.id === currentFxId;
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => handleSelectEffect(item)}
                                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                                      isSelected
                                        ? 'border-sky-500 bg-sky-50 text-sky-800 dark:border-sky-500/60 dark:bg-sky-500/15 dark:text-sky-200'
                                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                                    }`}
                                  >
                                    <span className="truncate font-medium">{item.name}</span>
                                    <span className="ml-2 shrink-0 font-mono text-[11px] tabular-nums opacity-75">
                                      {formatBytes(item.size)}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {configTab === 'layout' && (
                      <>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                              สัดส่วนภาพวิดีโอ (Fit)
                            </label>
                            <select
                              value={widgetSettings.fit}
                              onChange={(e) =>
                                setWidgetSettings((s) => ({
                                  ...s,
                                  fit: e.target.value === 'cover' ? 'cover' : 'contain',
                                }))
                              }
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            >
                              <option value="contain">พอดีจอไม่ตัดขอบ (Contain)</option>
                              <option value="cover">เต็มกรอบจอ (Cover)</option>
                            </select>
                          </div>

                          <div>
                            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                              ตำแหน่งบนหน้าจอ
                            </label>
                            <select
                              value={widgetSettings.position}
                              onChange={(e) =>
                                setWidgetSettings((s) => ({
                                  ...s,
                                  position: e.target.value as WidgetSettings['position'],
                                }))
                              }
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            >
                              <option value="center">กึ่งกลางจอ (Center)</option>
                              <option value="bottom">ชิดด้านล่าง (Bottom)</option>
                              <option value="top">ชิดด้านบน (Top)</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <div className="mb-1.5 flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              ขนาดเอฟเฟกต์ (Scale)
                            </span>
                            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {widgetSettings.scale}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={30}
                            max={100}
                            value={widgetSettings.scale}
                            onChange={(e) =>
                              setWidgetSettings((s) => ({ ...s, scale: Number(e.target.value) }))
                            }
                            className="w-full accent-sky-600"
                          />
                        </div>

                        <div>
                          <div className="mb-1.5 flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              ความดังเสียงเอฟเฟกต์
                            </span>
                            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {widgetSettings.volume}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={widgetSettings.volume}
                            onChange={(e) =>
                              setWidgetSettings((s) => ({ ...s, volume: Number(e.target.value) }))
                            }
                            className="w-full accent-sky-600"
                          />
                        </div>

                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
                          <label className="flex cursor-pointer items-start justify-between gap-3">
                            <div>
                              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                                เล่นวนต่อเนื่องเมื่อไม่มีโดเนต (Ambient Loop)
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                ปิดตัวเลือกนี้หากต้องการให้หน้า OBS ว่างเปล่าและเล่น .webm เฉพาะตอนมีโดเนตเข้า
                              </div>
                            </div>
                            <input
                              type="checkbox"
                              checked={widgetSettings.loopIdle}
                              onChange={(e) =>
                                setWidgetSettings((s) => ({ ...s, loopIdle: e.target.checked }))
                              }
                              className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-sky-600"
                            />
                          </label>
                        </div>
                      </>
                    )}

                    {configTab === 'alert' && (
                      <>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
                          <label className="flex cursor-pointer items-start justify-between gap-3">
                            <div>
                              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                                แสดงข้อความแจ้งเตือนโดเนตบนลิงก์ OBS ด้วย
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                หากปิดไว้ ลิงก์ OBS จะแสดงเฉพาะตัวเอฟเฟกต์ .webm โปร่งใสอย่างเดียว
                              </div>
                            </div>
                            <input
                              type="checkbox"
                              checked={widgetSettings.showAlertBanner}
                              onChange={(e) =>
                                setWidgetSettings((s) => ({
                                  ...s,
                                  showAlertBanner: e.target.checked,
                                }))
                              }
                              className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-sky-600"
                            />
                          </label>
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            รูปแบบข้อความแจ้งเตือน
                          </label>
                          <input
                            type="text"
                            value={widgetSettings.alertTemplate}
                            onChange={(e) =>
                              setWidgetSettings((s) => ({ ...s, alertTemplate: e.target.value }))
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            ตัวแปรที่ใช้ได้: <code>{'{name}'}</code> ชื่อผู้โดเนต ·{' '}
                            <code>{'{amount}'}</code> จำนวนเงิน
                          </p>
                        </div>

                        <div>
                          <label className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            สีไฮไลต์ข้อความแจ้งเตือน
                          </label>
                          <div className="flex flex-wrap items-center gap-2">
                            {ACCENT_PRESETS.map((preset) => (
                              <button
                                key={preset.value}
                                type="button"
                                onClick={() =>
                                  setWidgetSettings((s) => ({ ...s, accentColor: preset.value }))
                                }
                                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                                  widgetSettings.accentColor === preset.value
                                    ? 'border-slate-900 bg-slate-100 text-slate-900 dark:border-white dark:bg-slate-800 dark:text-white'
                                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                                }`}
                              >
                                <span
                                  className="h-3 w-3 rounded-full"
                                  style={{ backgroundColor: preset.value }}
                                />
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <div className="mb-1.5 flex items-center justify-between text-xs">
                              <span className="font-semibold text-slate-700 dark:text-slate-200">
                                ขนาดตัวอักษร
                              </span>
                              <span className="font-mono tabular-nums text-slate-500">
                                {widgetSettings.fontSizePx}px
                              </span>
                            </div>
                            <input
                              type="range"
                              min={14}
                              max={34}
                              value={widgetSettings.fontSizePx}
                              onChange={(e) =>
                                setWidgetSettings((s) => ({
                                  ...s,
                                  fontSizePx: Number(e.target.value),
                                }))
                              }
                              className="w-full accent-sky-600"
                            />
                          </div>

                          <div>
                            <div className="mb-1.5 flex items-center justify-between text-xs">
                              <span className="font-semibold text-slate-700 dark:text-slate-200">
                                ระยะเวลาแสดงผล
                              </span>
                              <span className="font-mono tabular-nums text-slate-500">
                                {widgetSettings.alertDurationSec} วิ
                              </span>
                            </div>
                            <input
                              type="range"
                              min={2}
                              max={15}
                              value={widgetSettings.alertDurationSec}
                              onChange={(e) =>
                                setWidgetSettings((s) => ({
                                  ...s,
                                  alertDurationSec: Number(e.target.value),
                                }))
                              }
                              className="w-full accent-sky-600"
                            />
                          </div>
                        </div>
                      </>
                    )}

                    {configTab === 'api' && (
                      <>
                        <div>
                          <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Bearer API Key (Scope: read:donations)
                          </label>
                          <div className="relative">
                            <input
                              type={showApiKey ? 'text' : 'password'}
                              value={apiSettings.apiKey}
                              onChange={(e) =>
                                setApiSettings((s) => ({ ...s, apiKey: e.target.value }))
                              }
                              placeholder="วาง EasyDonate API Key ที่นี่..."
                              className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-10 pl-3 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() => setShowApiKey((v) => !v)}
                              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                              aria-label={showApiKey ? 'ซ่อน API Key' : 'แสดง API Key'}
                            >
                              {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                              ยอดขั้นต่ำ (บาท)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={apiSettings.minAmount}
                              onChange={(e) =>
                                setApiSettings((s) => ({
                                  ...s,
                                  minAmount: Math.max(0, Number(e.target.value || 0)),
                                }))
                              }
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </div>
                          <div>
                            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                              เช็กทุกๆ (วินาที)
                            </label>
                            <input
                              type="number"
                              min={2}
                              max={60}
                              value={apiSettings.intervalSec}
                              onChange={(e) =>
                                setApiSettings((s) => ({
                                  ...s,
                                  intervalSec: Math.max(2, Math.min(60, Number(e.target.value || 4))),
                                }))
                              }
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={isPolling ? stopPolling : startPolling}
                            className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors ${
                              isPolling
                                ? 'bg-rose-600 hover:bg-rose-700'
                                : 'bg-sky-600 hover:bg-sky-700'
                            }`}
                          >
                            {isPolling ? 'หยุดอ่าน API' : 'เริ่มอ่าน API'}
                          </button>
                          <button
                            type="button"
                            onClick={pollEasyDonate}
                            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            เช็กทันที
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Live Stage & Recent Feed (7 cols) */}
              <div className="space-y-5 xl:col-span-7">
                <StagePreview
                  blobUrl={currentBlobUrl}
                  fileName={currentEffect?.name || ''}
                  settings={widgetSettings}
                  backdrop={stageBackdrop}
                  onBackdropChange={setStageBackdrop}
                  activeAlert={activeAlert}
                  replayNonce={replayNonce}
                  onSimulateDonation={handleSimulateDonation}
                  onReplayEffect={handleReplayEffect}
                  onRequestUpload={() => fileInputRef.current?.click()}
                  onToggleMute={() =>
                    setWidgetSettings((s) => ({
                      ...s,
                      volume: s.volume === 0 ? 80 : 0,
                    }))
                  }
                />

                <DonationsAndLogs
                  donations={donations}
                  logs={logs}
                  compact
                  onReplayDonation={(d) =>
                    enqueueDonationTrigger(d.donorName, d.amount, d.message)
                  }
                  onClearLogs={() => setLogs([])}
                />
              </div>
            </div>
          )}

          {/* SECTION 2: DEDICATED API CONFIGURATION */}
          {activeSection === 'api' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-6">
                <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center gap-2.5">
                    <KeyRound className="h-5 w-5 text-sky-600 dark:text-sky-400" />
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      ตั้งค่าการเชื่อมต่อ EasyDonate API
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Endpoint: <code className="font-mono text-sky-600 dark:text-sky-400">GET {ENDPOINT_URL}</code> · Scope: <code>read:donations</code>
                  </p>

                  <div className="mt-5 space-y-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Bearer API Key
                      </label>
                      <div className="relative">
                        <input
                          type={showApiKey ? 'text' : 'password'}
                          value={apiSettings.apiKey}
                          onChange={(e) =>
                            setApiSettings((s) => ({ ...s, apiKey: e.target.value }))
                          }
                          placeholder="วาง API Key จากหน้า Dashboard ของ EasyDonate..."
                          className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pr-10 pl-3.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => setShowApiKey((v) => !v)}
                          className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                          ยอดขั้นต่ำที่ให้เล่นเอฟเฟกต์ (บาท)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={apiSettings.minAmount}
                          onChange={(e) =>
                            setApiSettings((s) => ({
                              ...s,
                              minAmount: Math.max(0, Number(e.target.value || 0)),
                            }))
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                          รอบเช็ก API ทุกๆ (วินาที)
                        </label>
                        <input
                          type="number"
                          min={2}
                          max={60}
                          value={apiSettings.intervalSec}
                          onChange={(e) =>
                            setApiSettings((s) => ({
                              ...s,
                              intervalSec: Math.max(2, Math.min(60, Number(e.target.value || 4))),
                            }))
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={isPolling ? stopPolling : startPolling}
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-4 py-2.5 text-xs font-semibold text-white transition-colors ${
                          isPolling
                            ? 'bg-rose-600 hover:bg-rose-700'
                            : 'bg-sky-600 hover:bg-sky-700'
                        }`}
                      >
                        {isPolling ? 'หยุดอ่าน API' : 'เริ่มอ่าน API อัตโนมัติ'}
                      </button>
                      <button
                        type="button"
                        onClick={pollEasyDonate}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        ดึงข้อมูลทันที
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <DonationsAndLogs
                  donations={donations}
                  logs={logs}
                  onReplayDonation={(d) =>
                    enqueueDonationTrigger(d.donorName, d.amount, d.message)
                  }
                  onClearLogs={() => setLogs([])}
                />
              </div>
            </div>
          )}

          {/* SECTION 3: .WEBM EFFECT LIBRARY */}
          {activeSection === 'library' && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    คลังไฟล์เอฟเฟกต์ .webm ในเครื่อง ({effects.length} ไฟล์)
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    คลิกเลือกไฟล์เพื่อใช้งานบนเวทีพรีวิว หรือคัดลอกลิงก์ไปใช้ใน OBS Studio
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700"
                >
                  <UploadCloud className="h-4 w-4" />
                  เพิ่มไฟล์ .webm ใหม่
                </button>
              </div>

              {effects.length === 0 ? (
                <div className="py-12 text-center">
                  <Film className="mx-auto h-10 w-10 text-slate-400" />
                  <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
                    ยังไม่มีไฟล์ .webm ในคลัง
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    อัปโหลดไฟล์วิดีโอ .webm โปร่งใสเพื่อเริ่มสร้างลิงก์เอฟเฟกต์ของคุณ
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-4 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                  >
                    อัปโหลดไฟล์แรก
                  </button>
                </div>
              ) : (
                <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
                  {effects.map((item) => {
                    const isActive = item.id === currentFxId;
                    return (
                      <div
                        key={item.id}
                        className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {item.name}
                            </span>
                            {isActive && (
                              <span className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                                · กำลังใช้งาน
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                            {formatBytes(item.size)} · ID: {item.id} · เพิ่มเมื่อ{' '}
                            {new Date(item.createdAt).toLocaleString('th-TH')}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectEffect(item);
                              setActiveSection('widget');
                            }}
                            className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            {isActive ? 'ปรับแต่งวิดเจ็ต' : 'เลือกใช้งาน'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteEffect(item)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-rose-600 transition-colors hover:bg-rose-50 dark:border-slate-700 dark:text-rose-400 dark:hover:bg-rose-950/50"
                            title="ลบไฟล์นี้"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* SECTION 4: FULL DONATION HISTORY & LOGS */}
          {activeSection === 'history' && (
            <DonationsAndLogs
              donations={donations}
              logs={logs}
              onReplayDonation={(d) =>
                enqueueDonationTrigger(d.donorName, d.amount, d.message)
              }
              onClearLogs={() => setLogs([])}
            />
          )}
        </main>
      </div>
    </div>
  );
}

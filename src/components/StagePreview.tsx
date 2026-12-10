import { useEffect, useRef } from 'react';
import { Play, RotateCcw, Sparkles, UploadCloud, Volume2, VolumeX } from 'lucide-react';
import { StageBackdrop, WidgetSettings } from '../types/widget';

interface ActiveAlert {
  name: string;
  amount: number;
  message: string;
}

interface StagePreviewProps {
  blobUrl: string;
  fileName: string;
  settings: WidgetSettings;
  backdrop: StageBackdrop;
  onBackdropChange: (backdrop: StageBackdrop) => void;
  activeAlert: ActiveAlert | null;
  replayNonce: number;
  onSimulateDonation: (amount: number, withLongMessage?: boolean) => void;
  onReplayEffect: () => void;
  onRequestUpload: () => void;
  onToggleMute: () => void;
}

function formatAlertText(template: string, name: string, amount: number): string {
  return template
    .replace(/\{name\}/g, name)
    .replace(/\{amount\}/g, amount.toLocaleString('th-TH'));
}

export function StagePreview({
  blobUrl,
  fileName,
  settings,
  backdrop,
  onBackdropChange,
  activeAlert,
  replayNonce,
  onSimulateDonation,
  onReplayEffect,
  onRequestUpload,
  onToggleMute,
}: StagePreviewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.volume = Math.min(1, Math.max(0, settings.volume / 100));
  }, [settings.volume]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !blobUrl) return;
    vid.loop = settings.loopIdle && !activeAlert;
    if (activeAlert || replayNonce > 0) {
      vid.loop = false;
      vid.currentTime = 0;
      vid.play().catch(() => {
        vid.muted = true;
        vid.play().catch(() => {});
      });
    } else if (settings.loopIdle) {
      vid.play().catch(() => {
        vid.muted = true;
        vid.play().catch(() => {});
      });
    }
  }, [blobUrl, settings.loopIdle, activeAlert, replayNonce]);

  const backdropClass =
    backdrop === 'alpha'
      ? 'alpha-checkerboard'
      : backdrop === 'chroma'
        ? 'bg-[#00b140]'
        : 'bg-slate-950';

  const alignmentClass =
    settings.position === 'top'
      ? 'items-start pt-4'
      : settings.position === 'bottom'
        ? 'items-end pb-4'
        : 'items-center';

  const isVideoVisible = Boolean(blobUrl) && (settings.loopIdle || Boolean(activeAlert) || replayNonce > 0);

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Stage Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            ตัวอย่างหน้าจอแสดงผลจริง (Live Stage)
          </h2>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {fileName ? `ไฟล์ใช้งาน: ${fileName}` : 'ยังไม่ได้เลือกไฟล์เอฟเฟกต์ .webm'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onBackdropChange('alpha')}
              className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                backdrop === 'alpha'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              พื้นหลังโปร่งใส
            </button>
            <button
              type="button"
              onClick={() => onBackdropChange('dark')}
              className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                backdrop === 'dark'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              ฉากสตรีมมืด
            </button>
            <button
              type="button"
              onClick={() => onBackdropChange('chroma')}
              className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                backdrop === 'chroma'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Chroma Green
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            title={settings.volume === 0 ? 'เปิดเสียงพรีวิว' : 'ปิดเสียงพรีวิว'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            {settings.volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* 16:9 Stage Viewport */}
      <div className="p-4">
        <div
          className={`relative flex aspect-video w-full justify-center overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 ${backdropClass} ${alignmentClass}`}
        >
          {blobUrl ? (
            <video
              ref={videoRef}
              src={blobUrl}
              playsInline
              onEnded={() => {
                if (settings.loopIdle && !activeAlert && videoRef.current) {
                  videoRef.current.loop = true;
                  videoRef.current.play().catch(() => {});
                }
              }}
              className={`transition-opacity duration-200 ${
                isVideoVisible ? 'opacity-100' : 'opacity-25'
              }`}
              style={{
                width: `${settings.scale}%`,
                height: `${settings.scale}%`,
                objectFit: settings.fit,
              }}
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-3 px-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-300 bg-white/90 text-slate-700 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-200">
                <UploadCloud className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  ยังไม่มีไฟล์เอฟเฟกต์ .webm บนเวทีพรีวิว
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  อัปโหลดไฟล์วิดีโอ .webm ที่มีพื้นหลังโปร่งใส เพื่อดูตัวอย่างและสร้างลิงก์สำหรับ OBS
                </p>
              </div>
              <button
                type="button"
                onClick={onRequestUpload}
                className="mt-1 whitespace-nowrap shrink-0 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700"
              >
                เลือกไฟล์ .webm จากเครื่อง
              </button>
            </div>
          )}

          {/* One-Shot Stand-by Notice */}
          {blobUrl && !settings.loopIdle && !activeAlert && replayNonce === 0 && (
            <div className="pointer-events-none absolute top-3 right-3 rounded-md bg-slate-950/75 px-2.5 py-1 text-xs font-medium text-slate-200 backdrop-blur-xs">
              โหมดรอรับโดเนต (ซ่อนจนกว่าจะมีโดเนตเข้า)
            </div>
          )}

          {/* Live Alert Banner Preview */}
          {activeAlert && (settings.showAlertBanner || true) && (
            <div
              className={`pointer-events-none absolute bottom-5 left-1/2 z-10 max-w-[90%] -translate-x-1/2 rounded-xl bg-slate-950/90 px-5 py-3 text-center text-white shadow-xl backdrop-blur-md transition-all duration-200 ${
                settings.showAlertBanner ? 'opacity-100' : 'opacity-85'
              }`}
              style={{ border: `2px solid ${settings.accentColor}` }}
            >
              <div
                className="font-bold tracking-tight"
                style={{
                  fontSize: `${Math.max(14, Math.min(28, settings.fontSizePx))}px`,
                  color: settings.accentColor,
                }}
              >
                {formatAlertText(settings.alertTemplate, activeAlert.name, activeAlert.amount)}
              </div>
              {activeAlert.message && (
                <div className="mt-0.5 text-xs font-medium text-slate-100 sm:text-sm">
                  {activeAlert.message}
                </div>
              )}
              {!settings.showAlertBanner && (
                <div className="mt-1 text-[11px] text-slate-400">
                  (ตัวอย่างบนแดชบอร์ดเท่านั้น — ลิงก์ OBS จะแสดงเฉพาะ .webm)
                </div>
              )}
            </div>
          )}
        </div>

        {/* Quick Test Action Bar */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onReplayEffect}
              disabled={!blobUrl}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              เล่นเอฟเฟกต์ซ้ำ
            </button>
            <button
              type="button"
              onClick={() => onSimulateDonation(20)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400"
            >
              <Play className="h-3.5 w-3.5" />
              จำลองโดเนต 20฿
            </button>
            <button
              type="button"
              onClick={() => onSimulateDonation(100, true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700"
            >
              <Sparkles className="h-3.5 w-3.5" />
              จำลองโดเนต 100฿
            </button>
          </div>

          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            สัดส่วน {settings.scale}% · เสียง {settings.volume}% · แสดงผล {settings.alertDurationSec} วินาที
          </span>
        </div>
      </div>
    </div>
  );
}

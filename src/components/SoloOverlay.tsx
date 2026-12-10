import { useEffect, useRef, useState } from 'react';
import { getEffectRecord } from '../utils/effectDb';
import { TriggerFxPayload, VideoFitMode, VideoPosition } from '../types/widget';

interface SoloOverlayProps {
  fxId: string;
}

function formatAlertText(template: string, name: string, amount: number): string {
  return template
    .replace(/\{name\}/g, name)
    .replace(/\{amount\}/g, amount.toLocaleString('th-TH'));
}

export function SoloOverlay({ fxId }: SoloOverlayProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const [blobUrl, setBlobUrl] = useState<string>('');
  const [isVisible, setIsVisible] = useState<boolean>(true);
  const [bannerData, setBannerData] = useState<{
    name: string;
    amount: number;
    message: string;
  } | null>(null);

  const search = new URLSearchParams(window.location.search);
  const fit: VideoFitMode = search.get('fit') === 'cover' ? 'cover' : 'contain';
  const vol = Math.min(1, Math.max(0, Number(search.get('vol') ?? 80) / 100));
  const scale = Math.min(100, Math.max(30, Number(search.get('scale') ?? 100)));
  const posParam = search.get('pos');
  const position: VideoPosition =
    posParam === 'top' || posParam === 'bottom' ? posParam : 'center';
  const loopIdle = search.get('loop') !== '0';
  const showBanner = search.get('banner') === '1';
  const accentColor = search.get('color') || '#F59E0B';
  const durationSec = Math.min(20, Math.max(2, Number(search.get('dur') ?? 5)));
  const fontSize = Math.min(36, Math.max(14, Number(search.get('fs') ?? 20)));
  const template = search.get('tpl') || '{name} โดเนต {amount} บาท';

  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.background;
    const prevBodyBg = document.body.style.background;
    const prevBodyOverflow = document.body.style.overflow;

    document.documentElement.classList.remove('dark');
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    document.body.style.overflow = 'hidden';
    document.body.style.margin = '0';

    return () => {
      document.documentElement.style.background = prevHtmlBg;
      document.body.style.background = prevBodyBg;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, []);

  useEffect(() => {
    let activeUrl = '';
    let cancelled = false;

    getEffectRecord(fxId).then((record) => {
      if (cancelled || !record?.blob) return;
      activeUrl = URL.createObjectURL(record.blob);
      setBlobUrl(activeUrl);
      setIsVisible(loopIdle);
    });

    return () => {
      cancelled = true;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [fxId, loopIdle]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !blobUrl) return;
    video.volume = vol;
    if (loopIdle) {
      video.loop = true;
      video.play().catch(() => {
        video.muted = true;
        video.play().catch(() => {});
      });
    }
  }, [blobUrl, vol, loopIdle]);

  useEffect(() => {
    const bc = new BroadcastChannel('easydonate_fx_channel');

    bc.onmessage = (ev: MessageEvent<TriggerFxPayload>) => {
      if (!ev.data || ev.data.type !== 'TRIGGER_FX') return;

      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
      }

      setIsVisible(true);
      if (showBanner) {
        setBannerData({
          name: ev.data.name,
          amount: ev.data.amount,
          message: ev.data.message,
        });
      }

      const vid = videoRef.current;
      if (vid) {
        vid.loop = false;
        vid.volume = vol;
        vid.currentTime = 0;
        vid.play().catch(() => {
          vid.muted = true;
          vid.play().catch(() => {});
        });
      }

      hideTimerRef.current = window.setTimeout(() => {
        setBannerData(null);
        if (!loopIdle) {
          setIsVisible(false);
          if (videoRef.current) {
            videoRef.current.pause();
          }
        } else if (videoRef.current) {
          videoRef.current.loop = true;
          videoRef.current.play().catch(() => {});
        }
      }, durationSec * 1000);
    };

    return () => {
      bc.close();
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, [durationSec, loopIdle, showBanner, vol]);

  const alignmentClass =
    position === 'top'
      ? 'items-start pt-6'
      : position === 'bottom'
        ? 'items-end pb-6'
        : 'items-center';

  if (!blobUrl) {
    return <div className="h-screen w-screen bg-transparent" />;
  }

  return (
    <div
      className={`relative flex h-screen w-screen justify-center overflow-hidden bg-transparent ${alignmentClass}`}
    >
      <video
        ref={videoRef}
        src={blobUrl}
        playsInline
        onEnded={() => {
          if (!loopIdle && !bannerData) {
            setIsVisible(false);
          }
        }}
        className={`transition-opacity duration-200 ${isVisible ? 'opacity-100' : 'opacity-0'}`}
        style={{
          width: `${scale}%`,
          height: `${scale}%`,
          objectFit: fit,
        }}
      />

      {showBanner && bannerData && (
        <div
          className="pointer-events-none absolute bottom-10 left-1/2 z-20 max-w-[90vw] -translate-x-1/2 rounded-xl bg-slate-950/90 px-6 py-3.5 text-center text-white shadow-2xl backdrop-blur-md transition-all duration-200"
          style={{ border: `2px solid ${accentColor}` }}
        >
          <div
            className="font-bold tracking-tight"
            style={{ fontSize: `${fontSize}px`, color: accentColor }}
          >
            {formatAlertText(template, bannerData.name, bannerData.amount)}
          </div>
          {bannerData.message && (
            <div className="mt-1 text-base font-medium text-slate-100">
              {bannerData.message}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

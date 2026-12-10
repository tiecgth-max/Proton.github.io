import {
  Activity,
  Film,
  History,
  KeyRound,
  Moon,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { ConnectionState, DashboardSection } from '../types/widget';

interface SidebarProps {
  activeSection: DashboardSection;
  onSelectSection: (section: DashboardSection) => void;
  connectionState: ConnectionState;
  connectionMessage: string;
  effectCount: number;
  donationCount: number;
  isDark: boolean;
  onToggleTheme: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: {
  id: DashboardSection;
  label: string;
  description: string;
  icon: typeof SlidersHorizontal;
}[] = [
  {
    id: 'widget',
    label: 'ตั้งค่าวิดเจ็ต',
    description: 'ลิงก์ OBS และพรีวิว .webm',
    icon: SlidersHorizontal,
  },
  {
    id: 'api',
    label: 'เชื่อมต่อ API',
    description: 'EasyDonate read:donations',
    icon: KeyRound,
  },
  {
    id: 'library',
    label: 'คลังเอฟเฟกต์',
    description: 'ไฟล์ .webm ในเบราว์เซอร์',
    icon: Film,
  },
  {
    id: 'history',
    label: 'ประวัติและบันทึก',
    description: 'รายการโดเนต & API Logs',
    icon: History,
  },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  connectionState,
  connectionMessage,
  effectCount,
  donationCount,
  isDark,
  onToggleTheme,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const statusColorClass =
    connectionState === 'live'
      ? 'text-emerald-600 dark:text-emerald-400'
      : connectionState === 'error'
        ? 'text-rose-600 dark:text-rose-400'
        : connectionState === 'connecting'
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-slate-500 dark:text-slate-400';

  const dotColorClass =
    connectionState === 'live'
      ? 'bg-emerald-500'
      : connectionState === 'error'
        ? 'bg-rose-500'
        : connectionState === 'connecting'
          ? 'bg-amber-500'
          : 'bg-slate-400 dark:bg-slate-600';

  const content = (
    <div className="flex h-full flex-col justify-between bg-white px-4 py-5 dark:bg-slate-900">
      <div>
        {/* Brand Wordmark */}
        <div className="flex items-center justify-between px-2 pb-5">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white">
            EasyDonate <span className="text-sky-600 dark:text-sky-400">Studio</span>
          </span>
          <button
            type="button"
            onClick={onCloseMobile}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label="ปิดเมนู"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1" aria-label="เมนูหลัก">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            const countText =
              item.id === 'library'
                ? effectCount
                : item.id === 'history'
                  ? donationCount
                  : null;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectSection(item.id);
                  onCloseMobile();
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                  isActive
                    ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{item.label}</div>
                    <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {item.description}
                    </div>
                  </div>
                </div>
                {countText !== null && (
                  <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {countText}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Connection Summary & Theme Toggle */}
      <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-slate-500" />
              สถานะ API
            </span>
            <span className={`inline-flex items-center gap-1.5 font-medium ${statusColorClass}`}>
              <span className={`h-2 w-2 rounded-full ${dotColorClass}`} />
              {connectionState === 'live'
                ? 'ออนไลน์'
                : connectionState === 'error'
                  ? 'ผิดพลาด'
                  : connectionState === 'connecting'
                    ? 'กำลังเชื่อมต่อ'
                    : 'ออฟไลน์'}
            </span>
          </div>
          <p className="mt-1.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
            {connectionMessage}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            {isDark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-slate-600" />}
            {isDark ? 'โหมดสว่าง (Light)' : 'โหมดมืด (Dark Studio)'}
          </span>
          <span className="text-[11px] text-slate-400">สลับธีม</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 lg:block dark:border-slate-800">
        {content}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-64 border-r border-slate-200 dark:border-slate-800">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}

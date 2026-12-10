import { useState } from 'react';
import { Play, Search, Trash2 } from 'lucide-react';
import { DonationEvent, LogEntry } from '../types/widget';

interface DonationsAndLogsProps {
  donations: DonationEvent[];
  logs: LogEntry[];
  onReplayDonation: (donation: DonationEvent) => void;
  onClearLogs: () => void;
  compact?: boolean;
}

export function DonationsAndLogs({
  donations,
  logs,
  onReplayDonation,
  onClearLogs,
  compact = false,
}: DonationsAndLogsProps) {
  const [activeTab, setActiveTab] = useState<'donations' | 'logs'>('donations');
  const [query, setQuery] = useState('');

  const filteredDonations = donations.filter((item) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      item.donorName.toLowerCase().includes(q) ||
      item.message.toLowerCase().includes(q)
    );
  });

  return (
    <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('donations')}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'donations'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            รายการโดเนต ({donations.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'logs'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            บันทึก API ({logs.length})
          </button>
        </div>

        {activeTab === 'donations' ? (
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหาชื่อผู้โดเนต..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={onClearLogs}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
            ล้างบันทึก
          </button>
        )}
      </div>

      {activeTab === 'donations' ? (
        <div className={`overflow-y-auto ${compact ? 'max-h-60' : 'max-h-[460px]'}`}>
          {filteredDonations.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                ยังไม่มีรายการโดเนตใหม่
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                กดปุ่ม "จำลองโดเนต" หรือเริ่มอ่าน API เพื่อรับรายการโดเนตจาก EasyDonate
              </p>
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                  <th className="px-4 py-2.5 font-medium">เวลา</th>
                  <th className="px-4 py-2.5 font-medium">ผู้สนับสนุน</th>
                  <th className="px-4 py-2.5 font-medium">ข้อความ</th>
                  <th className="px-4 py-2.5 text-right font-medium">ยอดโดเนต</th>
                  <th className="px-4 py-2.5 text-right font-medium">เล่นซ้ำ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredDonations.map((item) => (
                  <tr
                    key={item.id}
                    className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {item.timestamp}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                      <div>{item.donorName}</div>
                      <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        {item.source === 'simulated' ? 'จำลอง' : 'EasyDonate API'} ·{' '}
                        {item.triggered ? 'แสดงเอฟเฟกต์แล้ว' : 'ต่ำกว่ายอดขั้นต่ำ'}
                      </div>
                    </td>
                    <td className="max-w-[200px] truncate px-4 py-2.5 text-slate-600 dark:text-slate-300">
                      {item.message || '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                      ฿{item.amount.toLocaleString('th-TH')}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => onReplayDonation(item)}
                        title="เล่นเอฟเฟกต์ซ้ำสำหรับรายการนี้"
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Play className="h-3 w-3" />
                        เล่น
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div
          className={`space-y-1.5 overflow-y-auto bg-slate-950 p-4 font-mono text-xs ${
            compact ? 'max-h-60' : 'max-h-[460px]'
          }`}
        >
          {logs.length === 0 ? (
            <div className="py-6 text-center text-slate-500">ไม่มีบันทึกการทำงาน</div>
          ) : (
            logs.map((entry) => (
              <div
                key={entry.id}
                className={`break-words leading-relaxed tabular-nums ${
                  entry.type === 'ok'
                    ? 'text-emerald-400'
                    : entry.type === 'err'
                      ? 'text-rose-400'
                      : 'text-slate-300'
                }`}
              >
                <span className="text-slate-500">[{entry.time}]</span> {entry.message}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

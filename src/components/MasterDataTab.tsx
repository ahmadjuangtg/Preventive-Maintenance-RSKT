import {
  AlertTriangle,
  Bot,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Database,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  BotIntegrationSettings,
  ChecklistReport,
  MasterDataEntry,
  PhotoAttachment,
  TelegramReviewItem,
} from '../types/checklist';
import { formatTimeNow } from '../utils/dateUtils';
import { compressImage } from '../utils/imageUtils';

type MasterSubTab = 'master' | 'review' | 'bot';

interface MasterDataTabProps {
  report: ChecklistReport;
  masterData: MasterDataEntry[];
  reviewQueue: TelegramReviewItem[];
  botSettings: BotIntegrationSettings;
  isSyncing?: boolean;
  onRefreshFromServer: () => void;
  onSaveMasterData: (next: MasterDataEntry[]) => Promise<void>;
  onAssignReviewToTarget: (
    reviewItem: TelegramReviewItem,
    targetValue: string
  ) => Promise<void>;
  onDiscardReviewItem: (id: string) => Promise<void>;
  onSaveBotSettings: (payload: {
    telegramBotToken: string;
    geminiApiKey: string;
    activateWebhook?: boolean;
  }) => Promise<void>;
  onPreviewPhoto: (photo: PhotoAttachment, title: string) => void;
}

interface TargetOption {
  targetValue: string;
  label: string;
  breadcrumb: string;
}

function buildTargetList(report: ChecklistReport): TargetOption[] {
  const list: TargetOption[] = [];
  for (const sec of report.sections) {
    const secName = `${sec.code} ${sec.title}`;
    if (sec.isStandalone) {
      const it = sec.items[0];
      if (it) {
        list.push({
          targetValue: `item:${sec.id}:${it.id}`,
          label: secName,
          breadcrumb: secName,
        });
      }
      continue;
    }
    for (const it of sec.items) {
      list.push({
        targetValue: `item:${sec.id}:${it.id}`,
        label: `${it.code ? `${it.code} ` : ''}${it.label}`,
        breadcrumb: secName,
      });
    }
    for (const sg of sec.subGroups) {
      const sgName = `${secName} › ${sg.code} ${sg.title}`;
      for (const it of sg.items) {
        list.push({
          targetValue: `item:${sec.id}:${it.id}:${sg.id}`,
          label: `${it.code ? `${it.code} ` : ''}${it.label}`,
          breadcrumb: sgName,
        });
      }
    }
  }
  return list;
}

function formatTargetDisplay(t: TargetOption): string {
  return t.breadcrumb === t.label ? t.label : `${t.breadcrumb} › ${t.label}`;
}

interface SearchableTargetSelectProps {
  targets: TargetOption[];
  value: string;
  onChange: (targetValue: string) => void;
}

function SearchableTargetSelect({
  targets,
  value,
  onChange,
}: SearchableTargetSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(
    () =>
      targets.find((t) => t.targetValue === value) ?? targets[0] ?? null,
    [targets, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return targets;
    return targets.filter(
      (t) =>
        t.label.toLowerCase().includes(q) ||
        t.breadcrumb.toLowerCase().includes(q)
    );
  }, [query, targets]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 10);
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [open]);

  const handleSelect = (targetValue: string) => {
    onChange(targetValue);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={containerRef} className="relative min-w-0 flex-1">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-slate-50 px-3 py-2 text-left text-xs font-semibold text-slate-800 transition outline-none ${
          open
            ? 'border-[#134b8a] bg-white ring-2 ring-[#134b8a]/15'
            : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        <span className="truncate">
          {selectedOption
            ? formatTargetDisplay(selectedOption)
            : 'Pilih item checklist...'}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute top-full right-0 left-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="border-b border-slate-100 bg-slate-50/90 p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setOpen(false);
                  } else if (e.key === 'Enter' && filtered[0]) {
                    e.preventDefault();
                    handleSelect(filtered[0].targetValue);
                  }
                }}
                placeholder="Ketik untuk cari checklist (misal: onkologi, THT, LIS)..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-7 pl-8 text-xs text-slate-800 outline-none focus:border-[#134b8a]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  aria-label="Bersihkan pencarian"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-500">
                Tidak ada item checklist yang cocok dengan &ldquo;{query}&rdquo;
              </p>
            ) : (
              filtered.map((t) => {
                const isSelected =
                  t.targetValue === selectedOption?.targetValue;
                const showBreadcrumb = t.breadcrumb !== t.label;
                return (
                  <button
                    key={t.targetValue}
                    type="button"
                    onClick={() => handleSelect(t.targetValue)}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition ${
                      isSelected
                        ? 'bg-sky-50 font-bold text-[#134b8a]'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      {showBreadcrumb && (
                        <span className="block truncate text-[10px] font-semibold text-slate-400 uppercase">
                          {t.breadcrumb}
                        </span>
                      )}
                      <span className="block truncate">{t.label}</span>
                    </div>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#134b8a]" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function MasterDataTab({
  report,
  masterData,
  reviewQueue,
  botSettings,
  isSyncing = false,
  onRefreshFromServer,
  onSaveMasterData,
  onAssignReviewToTarget,
  onDiscardReviewItem,
  onSaveBotSettings,
  onPreviewPhoto,
}: MasterDataTabProps) {
  const [subTab, setSubTab] = useState<MasterSubTab>(() =>
    reviewQueue.length > 0 ? 'review' : 'master'
  );
  const [search, setSearch] = useState('');
  const [onlyWithPhotos, setOnlyWithPhotos] = useState(false);
  const [isSavingMaster, setIsSavingMaster] = useState(false);
  const [isSavingBot, setIsSavingBot] = useState(false);

  const [tokenInput, setTokenInput] = useState(
    () => botSettings.telegramBotToken || ''
  );
  const [geminiInput, setGeminiInput] = useState(
    () => botSettings.geminiApiKey || ''
  );

  const [reviewTargets, setReviewTargets] = useState<Record<string, string>>(
    {}
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadTarget, setUploadTarget] = useState<TargetOption | null>(null);

  const targets = useMemo(() => buildTargetList(report), [report]);

  const masterMap = useMemo(() => {
    const map = new Map<string, MasterDataEntry>();
    for (const entry of masterData) {
      map.set(entry.targetValue, entry);
    }
    return map;
  }, [masterData]);

  const filteredTargets = useMemo(() => {
    const q = search.trim().toLowerCase();
    const targetIds = new Set(targets.map((t) => t.targetValue));
    const extraMasterTargets: TargetOption[] = masterData
      .filter((m) => m.photos.length > 0 && !targetIds.has(m.targetValue))
      .map((m) => ({
        targetValue: m.targetValue,
        label: m.label,
        breadcrumb: m.breadcrumb,
      }));

    const combined = onlyWithPhotos ? [...targets, ...extraMasterTargets] : targets;

    return combined.filter((t) => {
      const entry = masterMap.get(t.targetValue);
      if (onlyWithPhotos && (!entry || entry.photos.length === 0)) {
        return false;
      }
      if (!q) return true;
      return (
        t.label.toLowerCase().includes(q) ||
        t.breadcrumb.toLowerCase().includes(q) ||
        (entry?.keywords ?? '').toLowerCase().includes(q)
      );
    });
  }, [masterData, masterMap, onlyWithPhotos, search, targets]);

  const configuredCount = useMemo(
    () => masterData.filter((m) => m.photos.length > 0).length,
    [masterData]
  );

  const handleUploadMasterPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0 || !uploadTarget) return;
    const existing = masterMap.get(uploadTarget.targetValue);
    const currentPhotos = existing?.photos ?? [];
    const remainingSlots = Math.max(0, 4 - currentPhotos.length);
    if (remainingSlots === 0) return;

    const selected = Array.from(files).slice(0, remainingSlots);
    const added: PhotoAttachment[] = [];
    for (const file of selected) {
      const dataUrl = await compressImage(file, 512, 0.7);
      added.push({
        id: `ref-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        dataUrl,
        caption: uploadTarget.label,
        timestamp: formatTimeNow(),
      });
    }

    const updatedEntry: MasterDataEntry = {
      targetValue: uploadTarget.targetValue,
      label: uploadTarget.label,
      breadcrumb: uploadTarget.breadcrumb,
      photos: [...currentPhotos, ...added].slice(0, 4),
      keywords: existing?.keywords ?? '',
      updatedAt: new Date().toISOString(),
    };

    const nextList = [
      ...masterData.filter((m) => m.targetValue !== uploadTarget.targetValue),
      updatedEntry,
    ];
    setIsSavingMaster(true);
    try {
      await onSaveMasterData(nextList);
    } finally {
      setIsSavingMaster(false);
      setUploadTarget(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveMasterPhoto = async (
    targetValue: string,
    photoId: string
  ) => {
    const existing = masterMap.get(targetValue);
    if (!existing) return;
    const remainingPhotos = existing.photos.filter((p) => p.id !== photoId);
    const nextList =
      remainingPhotos.length === 0 && !existing.keywords?.trim()
        ? masterData.filter((m) => m.targetValue !== targetValue)
        : masterData.map((m) =>
            m.targetValue === targetValue
              ? {
                  ...m,
                  photos: remainingPhotos,
                  updatedAt: new Date().toISOString(),
                }
              : m
          );
    setIsSavingMaster(true);
    try {
      await onSaveMasterData(nextList);
    } finally {
      setIsSavingMaster(false);
    }
  };

  const handleUpdateKeywords = async (
    target: TargetOption,
    keywords: string
  ) => {
    const existing = masterMap.get(target.targetValue);
    const updatedEntry: MasterDataEntry = {
      targetValue: target.targetValue,
      label: target.label,
      breadcrumb: target.breadcrumb,
      photos: existing?.photos ?? [],
      keywords,
      updatedAt: new Date().toISOString(),
    };
    const nextList = [
      ...masterData.filter((m) => m.targetValue !== target.targetValue),
      updatedEntry,
    ];
    await onSaveMasterData(nextList);
  };

  return (
    <div className="space-y-3 pb-24">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => void handleUploadMasterPhotos(e.target.files)}
      />

      {/* Sub-navigation */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs">
        <button
          type="button"
          onClick={() => setSubTab('master')}
          className={`flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold transition ${
            subTab === 'master'
              ? 'bg-[#134b8a] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Database className="h-3.5 w-3.5" />
          <span>Master ({configuredCount})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('review')}
          className={`relative flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold transition ${
            subTab === 'review'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          <span>Review ({reviewQueue.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('bot')}
          className={`flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold transition ${
            subTab === 'bot'
              ? 'bg-[#134b8a] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Bot className="h-3.5 w-3.5" />
          <span>Bot & AI</span>
        </button>
      </div>

      {/* Sub-tab 1: Master Data Reference Photos */}
      {subTab === 'master' && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Master Data Foto Referensi
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Upload 1–4 foto contoh per item (misal IRJ Lt.1, Display
                  Loket). AI Vision akan mencocokkan foto dari Telegram dengan
                  referensi ini.
                </p>
              </div>
              <button
                type="button"
                disabled={isSyncing}
                onClick={onRefreshFromServer}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-[#134b8a] hover:bg-sky-100 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                />
                <span>Sync</span>
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <div className="relative min-w-[180px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari item (IRJ Lt.1, Display, Aplicares...)"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-800 outline-none focus:border-[#134b8a] focus:bg-white"
                />
              </div>

              <button
                type="button"
                onClick={() => setOnlyWithPhotos((v) => !v)}
                className={`rounded-xl px-2.5 py-1.5 text-xs font-bold transition ${
                  onlyWithPhotos
                    ? 'bg-emerald-600 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                Sudah Ada Foto ({configuredCount})
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {filteredTargets.map((target) => {
              const entry = masterMap.get(target.targetValue);
              const refPhotos = entry?.photos ?? [];
              return (
                <div
                  key={target.targetValue}
                  className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[10px] font-bold tracking-wide text-[#134b8a] uppercase">
                        {target.breadcrumb}
                      </p>
                      <h3 className="text-sm font-bold text-slate-900">
                        {target.label}
                      </h3>
                    </div>

                    {refPhotos.length < 4 && (
                      <button
                        type="button"
                        disabled={isSavingMaster}
                        onClick={() => {
                          setUploadTarget(target);
                          fileInputRef.current?.click();
                        }}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#134b8a] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#0e3a6e] active:scale-95 disabled:opacity-50"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>+ Foto ({refPhotos.length}/4)</span>
                      </button>
                    )}
                  </div>

                  {refPhotos.length > 0 && (
                    <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {refPhotos.map((photo) => (
                        <div
                          key={photo.id}
                          className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-900"
                        >
                          <img
                            src={photo.dataUrl}
                            alt={target.label}
                            onClick={() =>
                              onPreviewPhoto(photo, `Master: ${target.label}`)
                            }
                            className="h-28 w-full cursor-pointer object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              void handleRemoveMasterPhoto(
                                target.targetValue,
                                photo.id
                              )
                            }
                            className="absolute top-1.5 right-1.5 rounded-full bg-red-600/90 p-1 text-white shadow-xs hover:bg-red-700"
                            aria-label="Hapus foto referensi"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <input
                    type="text"
                    defaultValue={entry?.keywords ?? ''}
                    onBlur={(e) => {
                      const val = e.target.value.trim();
                      if (val !== (entry?.keywords ?? '')) {
                        void handleUpdateKeywords(target, val);
                      }
                    }}
                    placeholder="Ciri/kata kunci opsional untuk AI (misal: TV ruang tunggu IRJ Lt 1)..."
                    className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-[#134b8a] focus:bg-white"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-tab 2: Telegram Review Queue */}
      {subTab === 'review' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 p-3.5">
            <div>
              <h2 className="text-sm font-bold text-amber-950">
                Antrean Foto Perlu Review ({reviewQueue.length})
              </h2>
              <p className="mt-0.5 text-xs text-amber-800">
                Foto dari Telegram yang tidak cocok dengan Master Data masuk ke
                sini untuk Anda pilih item checklist-nya secara manual.
              </p>
            </div>
            <button
              type="button"
              disabled={isSyncing}
              onClick={onRefreshFromServer}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
              />
              <span>Refresh</span>
            </button>
          </div>

          {reviewQueue.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
              <p className="mt-2 text-sm font-bold text-slate-800">
                Tidak ada foto yang menunggu review
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Semua foto dari Telegram sudah cocok dengan Master Data atau
                sudah dimasukkan ke checklist.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {reviewQueue.map((item) => {
                const selectedTarget =
                  targets.find(
                    (t) => t.targetValue === reviewTargets[item.id]
                  )?.targetValue ??
                  targets[0]?.targetValue ??
                  '';
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
                  >
                    <div className="flex gap-3">
                      <img
                        src={item.dataUrl}
                        alt="Foto Review Telegram"
                        onClick={() =>
                          onPreviewPhoto(
                            {
                              id: item.id,
                              dataUrl: item.dataUrl,
                              caption: item.caption,
                              timestamp: item.timestamp,
                            },
                            `Review Telegram (${item.telegramUser || 'User'})`
                          )
                        }
                        className="h-24 w-24 shrink-0 cursor-pointer rounded-xl border border-slate-200 bg-slate-900 object-cover"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 uppercase">
                            Perlu Review
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {item.timestamp} • {item.telegramUser || 'Telegram'}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-800">
                          {item.caption || 'Tanpa caption'}
                        </p>
                        <p className="text-[11px] text-red-600">
                          Alasan AI: {item.reason}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <SearchableTargetSelect
                        targets={targets}
                        value={selectedTarget}
                        onChange={(nextVal) =>
                          setReviewTargets((prev) => ({
                            ...prev,
                            [item.id]: nextVal,
                          }))
                        }
                      />

                      <div className="flex shrink-0 gap-1.5">
                        <button
                          type="button"
                          disabled={!selectedTarget}
                          onClick={() =>
                            void onAssignReviewToTarget(item, selectedTarget)
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 active:scale-95 disabled:opacity-50"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>Masukkan</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDiscardReviewItem(item.id)}
                          className="inline-flex items-center justify-center rounded-xl border border-red-200 bg-red-50 px-2.5 py-2 text-red-600 hover:bg-red-100"
                          aria-label="Hapus foto review"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 3: Telegram Bot & Gemini AI Vision Settings */}
      {subTab === 'bot' && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Pengaturan Telegram Bot & Gemini AI Vision
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Hubungkan bot dari <code>@BotFather</code> dan API Key Gemini
              (Google AI Studio) agar foto yang dikirim ke Telegram otomatis
              dibaca & dicocokkan dengan Master Data.
            </p>

            <div className="mt-3 space-y-3">
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-700">
                  Telegram Bot Token (dari @BotFather)
                </span>
                <input
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="1234567890:AAH..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-800 outline-none focus:border-[#134b8a] focus:bg-white"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-700">
                  Gemini API Key (Google AI Studio)
                </span>
                <input
                  type="password"
                  value={geminiInput}
                  onChange={(e) => setGeminiInput(e.target.value)}
                  placeholder="AIzaSy..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-800 outline-none focus:border-[#134b8a] focus:bg-white"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                <span className="font-semibold text-slate-700">
                  Status Webhook:
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    botSettings.webhookActive
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {botSettings.webhookActive ? 'Aktif Terhubung' : 'Belum Aktif'}
                </span>
              </div>

              <button
                type="button"
                disabled={isSavingBot}
                onClick={async () => {
                  setIsSavingBot(true);
                  try {
                    await onSaveBotSettings({
                      telegramBotToken: tokenInput.trim(),
                      geminiApiKey: geminiInput.trim(),
                      activateWebhook: true,
                    });
                  } finally {
                    setIsSavingBot(false);
                  }
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#134b8a] to-[#1e78e8] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:brightness-110 active:scale-95 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>
                  {isSavingBot
                    ? 'Menyimpan & Mengaktifkan...'
                    : 'Simpan & Aktifkan Webhook Telegram'}
                </span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-sky-200 bg-sky-50/80 p-3.5 text-xs text-slate-700">
            <p className="font-bold text-[#134b8a]">Cara Kerja Otomatis:</p>
            <ol className="mt-1.5 list-inside list-decimal space-y-1">
              <li>
                Isi 1–2 foto referensi di tab <strong>Master</strong> (misal IRJ
                Lt.1, Display Loket).
              </li>
              <li>
                Masukkan Token BotFather & Gemini API Key di atas lalu klik{' '}
                <strong>Simpan & Aktifkan Webhook</strong>.
              </li>
              <li>
                Kirim foto ke Bot Telegram Anda. Jika cocok, foto langsung masuk
                ke checklist; jika tidak cocok, masuk ke tab{' '}
                <strong>Review</strong>.
              </li>
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}

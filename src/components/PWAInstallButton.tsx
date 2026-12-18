import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, ExternalLink, Laptop, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWA';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'header';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'sidebar' }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  // Suppress button when already running as an installed standalone PWA
  if (isInstalled) return null;

  const appUrl = typeof window !== 'undefined' ? window.location.origin + '/' : '/';

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard fallback ignored if restricted
    }
  };

  const buttonClass =
    variant === 'header'
      ? 'inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-emerald-700 hover:text-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : 'flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-600 transition-colors whitespace-nowrap cursor-pointer';

  const guideModal =
    showGuide && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-dialog-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowGuide(false);
            }}
          >
            <div className="flex w-full max-w-md max-h-[90vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xl">
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 shrink-0">
                <div>
                  <h3 id="pwa-install-dialog-title" className="text-base font-bold text-slate-900">
                    Pasang e-Rapor MTs ke Perangkat
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Berjalan sebagai aplikasi offline (PWA) di Laptop Windows/Mac, Android, dan iOS.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Tutup panduan pasang aplikasi"
                  onClick={() => setShowGuide(false)}
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer shrink-0"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
                {isInIframe && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2">
                    <p className="font-semibold">
                      Pratinjau tidak mendukung instalasi langsung
                    </p>
                    <p className="leading-relaxed text-amber-900">
                      Browser memblokir tombol Install otomatis di dalam bingkai pratinjau. Untuk
                      hasil permanen 1-klik, <strong>Publish / Deploy</strong> aplikasi terlebih
                      dahulu lalu buka tautan aplikasinya di tab Chrome/Edge penuh, atau coba buka
                      tautan saat ini di tab baru:
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <a
                        href={appUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-900 whitespace-nowrap"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        Buka di Tab Baru
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopyUrl()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-950 hover:bg-amber-100/60 whitespace-nowrap cursor-pointer"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                            Tautan Disalin
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            Salin Tautan
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-3 text-xs text-slate-700">
                  {!isIOS && !isAndroid && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5">
                      <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                        <Laptop className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                        Laptop / PC (Google Chrome atau Microsoft Edge)
                      </p>
                      <ol className="list-decimal pl-4 space-y-1 leading-relaxed text-slate-600">
                        <li>
                          Buka alamat aplikasi yang sudah di-<strong>Publish</strong> pada tab Chrome/Edge penuh.
                        </li>
                        <li>
                          Klik tombol <strong>Pasang ke Perangkat</strong> atau ikon{' '}
                          <strong>Install</strong> di ujung kanan bilah alamat.
                        </li>
                        <li>
                          Atau klik menu <strong>⋮</strong> →{' '}
                          <strong>Simpan dan bagikan (Cast, save, and share)</strong> →{' '}
                          <strong>Pasang halaman sebagai aplikasi</strong>.
                        </li>
                      </ol>
                    </div>
                  )}

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5">
                    <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                      <Smartphone className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                      {isIOS
                        ? 'iPhone / iPad (Safari)'
                        : isAndroid
                          ? 'HP Android (Google Chrome)'
                          : 'HP Android & iPhone / iPad'}
                    </p>
                    {isIOS ? (
                      <ol className="list-decimal pl-4 space-y-1 leading-relaxed text-slate-600">
                        <li>
                          Ketuk ikon <strong>Bagikan (Share)</strong> di bilah bawah Safari.
                        </li>
                        <li>
                          Pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong> →{' '}
                          <strong>Tambah</strong>.
                        </li>
                      </ol>
                    ) : (
                      <ol className="list-decimal pl-4 space-y-1 leading-relaxed text-slate-600">
                        <li>
                          <strong>Android (Chrome):</strong> Ketuk menu <strong>⋮</strong> di kanan
                          atas → pilih <strong>Instal aplikasi</strong> /{' '}
                          <strong>Tambahkan ke layar utama</strong>.
                        </li>
                        <li>
                          <strong>iPhone/iPad (Safari):</strong> Ketuk{' '}
                          <strong>Bagikan (Share)</strong> →{' '}
                          <strong>Tambahkan ke Layar Utama</strong>.
                        </li>
                      </ol>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button type="button" onClick={() => void handleClick()} className={buttonClass}>
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{variant === 'header' ? 'Pasang Aplikasi' : 'Pasang ke Perangkat'}</span>
      </button>
      {guideModal}
    </>
  );
};

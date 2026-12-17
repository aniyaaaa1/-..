import { Download, Maximize2, QrCode, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { WeatherTheme } from '../types';

const QR_IMAGE_SRC = '/assets/aistudio/M4TKIa_c7bbe125.png';

interface QrCodeCardProps {
  theme: WeatherTheme;
}

export function QrCodeCard({ theme }: QrCodeCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [imgError, setImgError] = useState(false);
  const mutedText = theme.isDark ? 'text-slate-300' : 'text-slate-600';
  const borderClass = theme.isDark ? 'border-slate-700/70' : 'border-slate-200/80';

  useEffect(() => {
    if (!expanded) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [expanded]);

  return (
    <>
      <section
        aria-label="페이지 QR 코드"
        className={`rounded-2xl p-4 flex flex-col gap-3 ${theme.panelBgClass} ${theme.panelBorderClass}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <QrCode className={`w-4 h-4 ${theme.accentTextClass}`} aria-hidden="true" />
              <h2 className="text-sm font-semibold tracking-tight">QR 코드</h2>
            </div>
            <p className={`text-xs mt-0.5 ${mutedText}`}>
              스마트폰 카메라로 스캔해 바로 접속하세요
            </p>
          </div>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            aria-label="QR 코드 크게 보기"
            title="QR 코드 크게 보기"
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${borderClass} ${theme.subtleSurfaceClass}`}
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setExpanded(true)}
          className={`group rounded-xl p-3 border transition-colors flex flex-col items-center justify-center cursor-pointer ${borderClass} ${
            theme.isDark
              ? 'bg-slate-800/55 hover:bg-slate-800/85'
              : 'bg-white/75 hover:bg-white'
          }`}
          aria-label="QR 코드 확대해서 보기"
        >
          <div className="w-44 h-44 sm:w-48 sm:h-48 rounded-xl bg-white p-2.5 shadow-sm border border-slate-200/80 flex items-center justify-center overflow-hidden">
            {!imgError ? (
              <img
                src={QR_IMAGE_SRC}
                alt="Weather & Music 접속 QR 코드"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-slate-500 text-xs gap-1.5">
                <QrCode className="w-8 h-8 opacity-60" aria-hidden="true" />
                <span>QR 코드 이미지</span>
              </div>
            )}
          </div>
          <span className={`text-[11px] mt-2.5 ${mutedText}`}>
            클릭하면 크게 스캔할 수 있습니다
          </span>
        </button>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className={`text-[11px] truncate ${mutedText}`}>
            모바일 · 태블릿 간편 연결
          </span>
          <a
            href={QR_IMAGE_SRC}
            download="weather-music-qr.png"
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 border transition-colors whitespace-nowrap shrink-0 ${borderClass} ${theme.subtleSurfaceClass}`}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            이미지 저장
          </a>
        </div>
      </section>

      {expanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="QR 코드 크게 보기"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
          onClick={() => setExpanded(false)}
        >
          <div
            className={`w-full max-w-sm rounded-2xl p-5 shadow-2xl border flex flex-col items-center gap-4 ${
              theme.isDark
                ? 'bg-slate-900 border-slate-700 text-slate-100'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`w-full flex items-center justify-between pb-3 border-b ${borderClass}`}>
              <div className="flex items-center gap-2">
                <QrCode className={`w-4 h-4 ${theme.accentTextClass}`} aria-hidden="true" />
                <h2 className="text-sm font-semibold tracking-tight">Weather &amp; Music QR 코드</h2>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="QR 코드 창 닫기"
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  theme.isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="w-64 h-64 sm:w-72 sm:h-72 rounded-2xl bg-white p-4 border border-slate-200 flex items-center justify-center">
              {!imgError ? (
                <img
                  src={QR_IMAGE_SRC}
                  alt="Weather & Music 접속 QR 코드 확대 보기"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-slate-500 text-xs gap-2">
                  <QrCode className="w-10 h-10 opacity-60" aria-hidden="true" />
                  <span>QR 코드 이미지를 불러오지 못했습니다</span>
                </div>
              )}
            </div>

            <p className={`text-xs text-center leading-relaxed ${mutedText}`}>
              카메라 앱으로 위 QR 코드를 비추면 바로 연결됩니다.
            </p>

            <div className="w-full flex items-center justify-end gap-2">
              <a
                href={QR_IMAGE_SRC}
                download="weather-music-qr.png"
                className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${theme.accentBgClass}`}
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                QR 이미지 저장
              </a>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${borderClass} ${theme.subtleSurfaceClass}`}
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

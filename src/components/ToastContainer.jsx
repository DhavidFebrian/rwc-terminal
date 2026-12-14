import React from 'react';
import { CheckCircle2, AlertCircle, Info, X, FolderOpen } from 'lucide-react';

export default function ToastContainer({ toasts, onDismiss }) {
  return (
    <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((t) => {
        const isSuccess = t.type === 'success';
        const isError = t.type === 'error';
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-xl border backdrop-blur-xl shadow-2xl transition-all ${
              isSuccess
                ? 'bg-[#121917]/95 border-emerald-500/30 text-emerald-100'
                : isError
                ? 'bg-[#1B1215]/95 border-rose-500/30 text-rose-100'
                : 'bg-[#141824]/95 border-amber-400/30 text-zinc-100'
            }`}
          >
            {isSuccess ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : isError ? (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            )}

            <div className="flex-1 min-w-0">
              {t.title && <div className="text-xs font-semibold">{t.title}</div>}
              <div className="text-xs text-zinc-300 mt-0.5 break-words">{t.message}</div>
              {t.openPath && (
                <button
                  onClick={() => window.rwcApi?.openPath(t.openPath)}
                  className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-medium text-white transition-colors"
                >
                  <FolderOpen className="w-3 h-3 text-amber-400" />
                  <span>Buka Folder / File</span>
                </button>
              )}
            </div>

            <button
              onClick={() => onDismiss(t.id)}
              className="text-zinc-500 hover:text-white p-0.5 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

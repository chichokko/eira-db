import React from 'react';
import { AlertCircle, AlertTriangle, ArrowUpRight, CheckCircle2, X } from 'lucide-react';
import type { DiagnosticItem } from '../types/dbml';

interface DiagnosticsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  diagnostics: DiagnosticItem[];
  onJumpToLine: (line: number) => void;
  variant: 'sheet' | 'tray';
}

export const DiagnosticsDrawer: React.FC<DiagnosticsDrawerProps> = ({
  isOpen,
  onClose,
  diagnostics,
  onJumpToLine,
  variant,
}) => {
  if (!isOpen) return null;

  const sorted = [...diagnostics].sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'error' ? -1 : 1;
    return a.line - b.line;
  });

  const errorCount = sorted.filter((d) => d.severity === 'error').length;
  const warningCount = sorted.filter((d) => d.severity === 'warning').length;

  const content = (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#E2E8F0] shrink-0">
        <div className="min-w-0">
          <h2 className="font-display text-[14px] font-semibold text-[#0F172A] truncate">
            Asistente de sintaxis DBML
          </h2>
          <p className="text-[12px] text-[#475569] font-mono-tabular">
            {errorCount === 0 && warningCount === 0
              ? 'Sin problemas detectados'
              : `${errorCount} ${errorCount === 1 ? 'error' : 'errores'} · ${warningCount} ${warningCount === 1 ? 'aviso' : 'avisos'}`}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar asistente de sintaxis"
          className="min-w-[40px] min-h-[40px] lg:min-w-[32px] lg:min-h-[32px] flex items-center justify-center rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto slim-scroll divide-y divide-[#F1F5F9]">
        {sorted.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 px-6 text-center">
            <CheckCircle2 className="w-8 h-8 text-[#15803D] mb-2.5" />
            <p className="text-[14px] font-medium text-[#0F172A]">Tu código DBML está limpio</p>
            <p className="text-[13px] text-[#475569] mt-1 max-w-xs">
              Todas las tablas, claves, relaciones y enums fueron interpretados sin errores.
            </p>
          </div>
        ) : (
          sorted.map((item) => {
            const isError = item.severity === 'error';
            return (
              <div key={item.id} className="px-4 py-3.5 bg-[#FFFFFF]">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {isError ? (
                      <AlertCircle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-[13.5px] font-semibold text-[#0F172A]">
                          {item.title}
                        </span>
                        <span className="text-[11.5px] font-mono-tabular text-[#64748B]">
                          Línea {item.line} · Col {item.column}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-[#475569] mt-1 leading-relaxed">
                        {item.explanation}
                      </p>
                      <p className="text-[12.5px] text-[#0F172A] mt-1.5 leading-relaxed">
                        <span className="font-medium text-[#1D4ED8]">Sugerencia: </span>
                        {item.suggestion}
                      </p>
                      {item.example && (
                        <pre className="mt-2 px-2.5 py-2 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[11.5px] text-[#0F172A] overflow-x-auto">
                          {item.example}
                        </pre>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onJumpToLine(item.line);
                      if (variant === 'sheet') onClose();
                    }}
                    className="min-h-[36px] px-2.5 flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-[#FFFFFF] hover:border-[#1D4ED8]/40 hover:text-[#1D4ED8] hover:bg-[#EFF6FF] text-[12px] font-medium text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Ir a línea</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  if (variant === 'tray') {
    return (
      <div className="border-t border-[#E2E8F0] bg-[#FFFFFF] max-h-[260px] flex flex-col shrink-0 animate-fade-in">
        {content}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div
        className="absolute inset-0 bg-[#0F172A]/40 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Asistente de errores de sintaxis DBML"
        className="relative z-10 w-full max-w-lg max-h-[78dvh] bg-[#FFFFFF] rounded-t-2xl border-t border-[#E2E8F0] shadow-xl flex flex-col pb-safe animate-sheet-up overflow-hidden"
      >
        <div className="w-10 h-1 rounded-full bg-[#CBD5E1] mx-auto mt-2.5 mb-0.5 shrink-0" />
        {content}
      </div>
    </div>
  );
};

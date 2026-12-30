import React, { useMemo, useState } from 'react';
import { Code2, Database, Search, X } from 'lucide-react';
import { copyTextToClipboard } from '../lib/svgExport';
import type { ParsedRecordCell, ParsedRecordSet } from '../types/dbml';

interface RecordsModalProps {
  isOpen: boolean;
  onClose: () => void;
  records: ParsedRecordSet[];
  initialTableKey?: string | null;
  onJumpToCode: (line: number) => void;
  onNotify: (msg: string) => void;
}

function formatCellValue(cell: ParsedRecordCell): string {
  if (cell.value === null) return 'null';
  if (typeof cell.value === 'boolean') return cell.value ? 'true' : 'false';
  return String(cell.value);
}

export const RecordsModal: React.FC<RecordsModalProps> = ({
  isOpen,
  onClose,
  records,
  initialTableKey,
  onJumpToCode,
  onNotify,
}) => {
  const [selectedId, setSelectedId] = useState<string>('');
  const [query, setQuery] = useState('');

  const activeSet = useMemo(() => {
    if (records.length === 0) return null;
    if (selectedId) {
      const found = records.find((r) => r.id === selectedId);
      if (found) return found;
    }
    if (initialTableKey) {
      const byTable = records.find((r) => r.tableKey === initialTableKey);
      if (byTable) return byTable;
    }
    return records[0];
  }, [records, selectedId, initialTableKey]);

  const filteredRows = useMemo(() => {
    if (!activeSet) return [];
    const q = query.trim().toLowerCase();
    if (!q) return activeSet.rows;
    return activeSet.rows.filter((row) =>
      row.some((cell) => formatCellValue(cell).toLowerCase().includes(q)),
    );
  }, [activeSet, query]);

  if (!isOpen) return null;

  const totalRows = records.reduce((acc, r) => acc + r.rows.length, 0);

  const handleCopyCell = async (cell: ParsedRecordCell) => {
    const text = formatCellValue(cell);
    if (text === 'null') return;
    const ok = await copyTextToClipboard(text);
    if (ok) {
      onNotify(`Valor copiado: ${text.length > 28 ? `${text.slice(0, 28)}…` : text}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end lg:items-center justify-center">
      <div
        className="absolute inset-0 bg-[#0F172A]/40 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Visor de datos (Records)"
        className="relative z-10 w-full max-w-4xl max-h-[86dvh] bg-[#FFFFFF] rounded-t-2xl lg:rounded-2xl border border-[#E2E8F0] shadow-xl flex flex-col pb-safe animate-sheet-up lg:animate-fade-in overflow-hidden"
      >
        <div className="lg:hidden w-10 h-1 rounded-full bg-[#CBD5E1] mx-auto mt-2.5 mb-0.5 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#E2E8F0] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Database className="w-4 h-4 text-[#1D4ED8] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-[15.5px] font-bold text-[#0F172A] truncate">
                Datos de ejemplo (Records)
              </h2>
              <p className="text-[12px] text-[#64748B] font-mono-tabular">
                {records.length} {records.length === 1 ? 'tabla' : 'tablas'} · {totalRows}{' '}
                {totalRows === 1 ? 'registro' : 'registros'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar visor de datos"
            className="min-w-[38px] min-h-[38px] lg:min-w-[32px] lg:min-h-[32px] flex items-center justify-center rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {records.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
            <Database className="w-8 h-8 text-[#94A3B8] mb-2.5" />
            <p className="text-[14px] font-medium text-[#0F172A]">
              No hay bloques Records en este esquema
            </p>
            <p className="text-[13px] text-[#475569] mt-1 max-w-sm">
              Usa el botón <span className="font-mono font-medium">Records</span> del editor DBML para definir filas de ejemplo como en dbdiagram.
            </p>
          </div>
        ) : (
          <>
            {/* Table switcher + Search */}
            <div className="px-5 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {records.map((rec) => {
                  const isActive = activeSet?.id === rec.id;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(rec.id);
                        setQuery('');
                      }}
                      className={`min-h-[36px] lg:min-h-[32px] px-3 rounded-lg border text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                        isActive
                          ? 'bg-[#FFFFFF] border-[#1D4ED8] text-[#1D4ED8] shadow-xs'
                          : 'bg-transparent border-[#E2E8F0] text-[#475569] hover:text-[#0F172A] hover:bg-[#FFFFFF]'
                      }`}
                    >
                      <span>{rec.tableName}</span>
                      <span className="font-mono-tabular text-[11px] opacity-75">
                        {rec.rows.length}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="relative sm:w-56 shrink-0">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filtrar filas…"
                  className="w-full min-h-[36px] lg:min-h-[32px] pl-8 pr-3 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            {/* Scrollable Data Grid */}
            {activeSet && (
              <div className="flex-1 overflow-auto slim-scroll">
                <table className="w-full border-collapse text-left">
                  <thead className="sticky top-0 z-10 bg-[#F1F5F9] border-b border-[#E2E8F0]">
                    <tr>
                      <th className="py-2 px-3 text-[11px] font-mono-tabular font-medium text-[#64748B] w-10 text-right border-r border-[#E2E8F0]">
                        #
                      </th>
                      {activeSet.columns.map((col) => (
                        <th
                          key={col}
                          className="py-2 px-3 text-[12px] font-mono font-semibold text-[#0F172A] whitespace-nowrap border-r border-[#E2E8F0] last:border-r-0"
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] bg-[#FFFFFF]">
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={activeSet.columns.length + 1}
                          className="py-8 px-4 text-center text-[13px] text-[#64748B]"
                        >
                          No hay registros que coincidan con “{query}”.
                        </td>
                      </tr>
                    ) : (
                      filteredRows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-[#F8FAFC] transition-colors">
                          <td className="py-2 px-3 text-[11px] font-mono-tabular text-[#94A3B8] text-right border-r border-[#F1F5F9]">
                            {rIdx + 1}
                          </td>
                          {activeSet.columns.map((col, cIdx) => {
                            const cell = row[cIdx] ?? { value: null, type: 'null' };
                            const text = formatCellValue(cell);
                            const isNull = cell.value === null;
                            const isBool = typeof cell.value === 'boolean';
                            const isNum = typeof cell.value === 'number';
                            return (
                              <td
                                key={col}
                                onClick={() => handleCopyCell(cell)}
                                title={isNull ? 'Valor nulo' : `Clic para copiar: ${text}`}
                                className={`py-2 px-3 text-[12px] font-mono whitespace-nowrap max-w-[260px] truncate border-r border-[#F1F5F9] last:border-r-0 ${
                                  isNull
                                    ? 'text-[#94A3B8] italic'
                                    : isBool
                                      ? cell.value
                                        ? 'text-[#15803D] cursor-pointer'
                                        : 'text-[#B91C1C] cursor-pointer'
                                      : isNum
                                        ? 'text-[#7C3AED] font-mono-tabular cursor-pointer'
                                        : 'text-[#0F172A] cursor-pointer hover:text-[#1D4ED8]'
                                }`}
                              >
                                {text}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Footer */}
            {activeSet && (
              <div className="px-5 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-3 shrink-0">
                <span className="text-[11.5px] text-[#64748B] truncate">
                  Toca cualquier celda para copiar su valor
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onJumpToCode(activeSet.line ?? 1);
                    onClose();
                  }}
                  className="min-h-[38px] lg:min-h-[34px] px-3.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12.5px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span>Ir a Records</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

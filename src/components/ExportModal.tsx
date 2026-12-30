import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileCode2,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import { exportToSql } from '../lib/dbmlEngine';
import { resolvePositions } from '../lib/layout';
import {
  copyTextToClipboard,
  downloadPngDiagram,
  downloadSvgDiagram,
  downloadTextFile,
  sanitizeFilename,
} from '../lib/svgExport';
import type { NodePosition, ParsedSchema, SqlDialect } from '../types/dbml';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  code: string;
  schema: ParsedSchema | null;
  savedPositions: Record<string, NodePosition>;
  hasErrors: boolean;
  onNotify: (message: string) => void;
}

type ExportTab = 'sql' | 'image' | 'dbml';

const DIALECTS: { id: SqlDialect; label: string }[] = [
  { id: 'postgres', label: 'PostgreSQL' },
  { id: 'mysql', label: 'MySQL' },
  { id: 'mssql', label: 'SQL Server' },
  { id: 'oracle', label: 'Oracle' },
];

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  title,
  code,
  schema,
  savedPositions,
  hasErrors,
  onNotify,
}) => {
  const [tab, setTab] = useState<ExportTab>('sql');
  const [dialect, setDialect] = useState<SqlDialect>('postgres');
  const [includeGrid, setIncludeGrid] = useState(true);
  const [includeBg, setIncludeBg] = useState(true);
  const [copied, setCopied] = useState(false);
  const [busyPng, setBusyPng] = useState(false);

  const sqlOutput = useMemo(() => {
    if (!isOpen || tab !== 'sql' || hasErrors || !code.trim()) {
      return { sql: '', error: undefined };
    }
    return exportToSql(code, dialect);
  }, [isOpen, tab, code, dialect, hasErrors]);

  if (!isOpen) return null;

  const hasTables = Boolean(schema && schema.tables.length > 0);
  const resolvedPos = schema ? resolvePositions(schema, savedPositions) : {};

  const handleCopySql = async () => {
    if (!sqlOutput.sql) return;
    const ok = await copyTextToClipboard(sqlOutput.sql);
    if (ok) {
      setCopied(true);
      onNotify('Código SQL copiado al portapapeles');
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownloadSql = () => {
    if (!sqlOutput.sql) return;
    downloadTextFile(sqlOutput.sql, `${sanitizeFilename(title)}-${dialect}.sql`, 'text/sql;charset=utf-8');
    onNotify(`Archivo ${dialect.toUpperCase()} descargado`);
  };

  const handleDownloadSvg = () => {
    if (!schema || !hasTables) return;
    downloadSvgDiagram(schema, resolvedPos, title, {
      includeGrid,
      includeBackground: includeBg,
    });
    onNotify('Diagrama SVG descargado');
  };

  const handleDownloadPng = async () => {
    if (!schema || !hasTables) return;
    setBusyPng(true);
    try {
      await downloadPngDiagram(schema, resolvedPos, title, {
        includeGrid,
        includeBackground: includeBg,
        scale: 2,
      });
      onNotify('Imagen PNG (2x) descargada');
    } catch {
      onNotify('No se pudo generar la imagen PNG');
    } finally {
      setBusyPng(false);
    }
  };

  const handleDownloadDbml = () => {
    downloadTextFile(code, `${sanitizeFilename(title)}.dbml`, 'text/plain;charset=utf-8');
    onNotify('Archivo DBML descargado');
  };

  const handleCopyDbml = async () => {
    const ok = await copyTextToClipboard(code);
    if (ok) {
      setCopied(true);
      onNotify('Código DBML copiado al portapapeles');
      window.setTimeout(() => setCopied(false), 1800);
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
        aria-label="Exportar esquema"
        className="relative z-10 w-full max-w-xl max-h-[85dvh] bg-[#FFFFFF] rounded-t-2xl lg:rounded-2xl border border-[#E2E8F0] shadow-xl flex flex-col pb-safe animate-sheet-up lg:animate-fade-in overflow-hidden"
      >
        {/* Mobile grab handle */}
        <div className="lg:hidden w-10 h-1 rounded-full bg-[#CBD5E1] mx-auto mt-2.5 mb-0.5 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#E2E8F0] shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-[16px] font-bold text-[#0F172A] truncate">
              Exportar esquema
            </h2>
            <p className="text-[12px] text-[#64748B] truncate">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar exportación"
            className="min-w-[38px] min-h-[38px] lg:min-w-[32px] lg:min-h-[32px] flex items-center justify-center rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Format Tabs */}
        <div className="px-5 pt-3.5 pb-2 shrink-0">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#F1F5F9]">
            <button
              type="button"
              onClick={() => setTab('sql')}
              className={`min-h-[36px] rounded-md text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'sql'
                  ? 'bg-[#FFFFFF] text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              SQL DDL
            </button>
            <button
              type="button"
              onClick={() => setTab('image')}
              className={`min-h-[36px] rounded-md text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'image'
                  ? 'bg-[#FFFFFF] text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              SVG / PNG
            </button>
            <button
              type="button"
              onClick={() => setTab('dbml')}
              className={`min-h-[36px] rounded-md text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'dbml'
                  ? 'bg-[#FFFFFF] text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Fuente DBML
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto slim-scroll px-5 py-3 space-y-4">
          {tab === 'sql' && (
            <>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {DIALECTS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDialect(d.id)}
                    className={`min-h-[34px] px-3 rounded-md text-[12.5px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      dialect === d.id
                        ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>

              {hasErrors ? (
                <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p className="text-[13px] leading-relaxed">
                    Corrige los errores de sintaxis en el editor DBML para generar un script SQL válido.
                  </p>
                </div>
              ) : sqlOutput.error ? (
                <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p className="text-[13px] leading-relaxed">{sqlOutput.error}</p>
                </div>
              ) : (
                <pre className="max-h-[280px] overflow-auto slim-scroll p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[12px] leading-relaxed text-[#0F172A]">
                  {sqlOutput.sql || '-- Sin tablas para exportar'}
                </pre>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleCopySql}
                  disabled={!sqlOutput.sql}
                  className="min-h-[42px] px-4 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] hover:bg-[#F8FAFC] disabled:opacity-45 text-[13px] font-medium text-[#0F172A] flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  {copied ? <Check className="w-4 h-4 text-[#15803D]" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Copiado' : 'Copiar SQL'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSql}
                  disabled={!sqlOutput.sql}
                  className="min-h-[42px] px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-45 text-[13px] font-medium text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <Download className="w-4 h-4" />
                  <span>Descargar .sql</span>
                </button>
              </div>
            </>
          )}

          {tab === 'image' && (
            <>
              <div className="space-y-3 py-1">
                <label className="flex items-center justify-between gap-3 py-2 border-b border-[#F1F5F9] cursor-pointer">
                  <div>
                    <div className="text-[13.5px] font-medium text-[#0F172A]">
                      Incluir fondo papel técnico
                    </div>
                    <div className="text-[12px] text-[#64748B]">
                      Desactiva para exportar con fondo transparente
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={includeBg}
                    onChange={(e) => setIncludeBg(e.target.checked)}
                    className="w-4 h-4 accent-[#1D4ED8] cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 py-2 border-b border-[#F1F5F9] cursor-pointer">
                  <div>
                    <div className="text-[13.5px] font-medium text-[#0F172A]">
                      Mostrar cuadrícula de puntos
                    </div>
                    <div className="text-[12px] text-[#64748B]">
                      Conserva el tramado del plano en el archivo final
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={includeGrid}
                    onChange={(e) => setIncludeGrid(e.target.checked)}
                    className="w-4 h-4 accent-[#1D4ED8] cursor-pointer"
                  />
                </label>
              </div>

              {!hasTables && (
                <p className="text-[13px] text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3.5 py-2.5">
                  Agrega al menos una tabla en tu esquema antes de exportar una imagen.
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleDownloadSvg}
                  disabled={!hasTables}
                  className="min-h-[44px] px-4 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] hover:bg-[#F8FAFC] disabled:opacity-45 text-[13px] font-medium text-[#0F172A] flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <FileCode2 className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Descargar SVG vectorial</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  disabled={!hasTables || busyPng}
                  className="min-h-[44px] px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-45 text-[13px] font-medium text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>{busyPng ? 'Generando PNG…' : 'Descargar PNG (2x)'}</span>
                </button>
              </div>
            </>
          )}

          {tab === 'dbml' && (
            <>
              <pre className="max-h-[280px] overflow-auto slim-scroll p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[12px] leading-relaxed text-[#0F172A]">
                {code || '// Archivo vacío'}
              </pre>
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleCopyDbml}
                  className="min-h-[42px] px-4 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] hover:bg-[#F8FAFC] text-[13px] font-medium text-[#0F172A] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-[#15803D]" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Copiado' : 'Copiar DBML'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadDbml}
                  className="min-h-[42px] px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-[13px] font-medium text-white flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Descargar .dbml</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

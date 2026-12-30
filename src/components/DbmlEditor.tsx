import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronUp } from 'lucide-react';
import { DBML_SNIPPETS, type DbmlSnippet } from '../data/templates';
import { TOKEN_CLASS_MAP, tokenizeDbmlLine } from '../lib/highlight';
import type { DiagnosticItem, ParsedSchema } from '../types/dbml';

interface DbmlEditorProps {
  code: string;
  onChange: (nextCode: string) => void;
  diagnostics: DiagnosticItem[];
  hasErrors: boolean;
  schema: ParsedSchema | null;
  jumpRequest: { line: number; token: number } | null;
  onOpenDiagnostics: () => void;
  diagnosticsOpen: boolean;
}

const LINE_HEIGHT = 22;
const EDITOR_PAD_Y = 14;
const EDITOR_PAD_X = 14;

export const DbmlEditor: React.FC<DbmlEditorProps> = ({
  code,
  onChange,
  diagnostics,
  hasErrors,
  schema,
  jumpRequest,
  onOpenDiagnostics,
  diagnosticsOpen,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const highlightRef = useRef<HTMLDivElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const [activeLine, setActiveLine] = useState<number>(1);
  const [flashLine, setFlashLine] = useState<number | null>(null);

  const lines = useMemo(() => code.split('\n'), [code]);

  const errorLines = useMemo(() => {
    const map = new Map<number, 'error' | 'warning'>();
    for (const d of diagnostics) {
      const prev = map.get(d.line);
      if (d.severity === 'error' || !prev) {
        map.set(d.line, d.severity);
      }
    }
    return map;
  }, [diagnostics]);

  const errorCount = useMemo(
    () => diagnostics.filter((d) => d.severity === 'error').length,
    [diagnostics],
  );
  const warningCount = useMemo(
    () => diagnostics.filter((d) => d.severity === 'warning').length,
    [diagnostics],
  );

  const syncScroll = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = ta.scrollTop;
      highlightRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  }, []);

  const updateActiveLine = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    const pos = ta.selectionStart ?? 0;
    const lineNum = ta.value.slice(0, pos).split('\n').length;
    setActiveLine(lineNum);
  }, []);

  // Handle jump-to-line requests from DiagnosticsDrawer or TableDetailSheet
  useEffect(() => {
    if (!jumpRequest || !textareaRef.current) return;
    const ta = textareaRef.current;
    const targetLine = Math.max(1, Math.min(jumpRequest.line, lines.length));

    let charStart = 0;
    for (let i = 0; i < targetLine - 1; i++) {
      charStart += (lines[i]?.length ?? 0) + 1;
    }
    const charEnd = charStart + (lines[targetLine - 1]?.length ?? 0);

    ta.focus({ preventScroll: true });
    ta.setSelectionRange(charStart, charEnd);
    const targetScrollTop = Math.max(0, (targetLine - 4) * LINE_HEIGHT);
    ta.scrollTop = targetScrollTop;
    syncScroll();
    setActiveLine(targetLine);
    setFlashLine(targetLine);

    const timer = window.setTimeout(() => setFlashLine(null), 1500);
    return () => window.clearTimeout(timer);
  }, [jumpRequest, lines, syncScroll]);

  const handleInsertSnippet = (snippet: DbmlSnippet) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart ?? code.length;
    const end = ta.selectionEnd ?? code.length;
    const next = code.slice(0, start) + snippet.insert + code.slice(end);
    onChange(next);

    const nextCursor =
      snippet.cursorOffset !== undefined
        ? start + snippet.insert.length + snippet.cursorOffset
        : start + snippet.insert.length;

    window.requestAnimationFrame(() => {
      if (!textareaRef.current) return;
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(nextCursor, nextCursor);
      updateActiveLine();
      syncScroll();
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const next = code.slice(0, start) + '  ' + code.slice(end);
      onChange(next);
      window.requestAnimationFrame(() => {
        ta.setSelectionRange(start + 2, start + 2);
      });
    }
  };

  const tableCount = schema?.tables.length ?? 0;
  const relCount = schema?.relations.length ?? 0;

  return (
    <div className="flex flex-col h-full w-full bg-[#FFFFFF] overflow-hidden select-text">
      {/* Quick DBML Snippet Toolbar (ergonomic touch helper) */}
      <div
        className="flex items-center gap-1.5 px-3 py-1.5 border-b border-[#E2E8F0] bg-[#F8FAFC] overflow-x-auto no-scrollbar shrink-0"
        role="toolbar"
        aria-label="Atajos rápidos de sintaxis DBML"
      >
        {DBML_SNIPPETS.map((snippet) => (
          <button
            key={snippet.label}
            type="button"
            onClick={() => handleInsertSnippet(snippet)}
            className="min-h-[34px] lg:min-h-[30px] px-2.5 rounded-md border border-[#E2E8F0] bg-[#FFFFFF] text-[#0F172A] hover:border-[#1D4ED8]/40 hover:text-[#1D4ED8] hover:bg-[#EFF6FF] active:scale-[0.97] transition-all font-mono text-[12px] font-medium whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/40"
          >
            {snippet.label}
          </button>
        ))}
      </div>

      {/* Main Code Area */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden bg-[#FFFFFF]">
        {/* Line Numbers Gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-11 sm:w-12 shrink-0 overflow-hidden border-r border-[#F1F5F9] bg-[#F8FAFC]/70 text-right select-none font-mono-tabular text-[12px]"
          style={{ paddingTop: EDITOR_PAD_Y, paddingBottom: 80 }}
        >
          {lines.map((_, idx) => {
            const lineNum = idx + 1;
            const severity = errorLines.get(lineNum);
            const isActive = lineNum === activeLine;
            return (
              <div
                key={lineNum}
                onClick={severity ? onOpenDiagnostics : undefined}
                className={`pr-2.5 flex items-center justify-end ${
                  severity === 'error'
                    ? 'text-[#B91C1C] bg-[#FEF2F2] font-semibold cursor-pointer'
                    : severity === 'warning'
                      ? 'text-[#B45309] bg-[#FFFBEB] font-semibold cursor-pointer'
                      : isActive
                        ? 'text-[#0F172A] font-medium'
                        : 'text-[#94A3B8]'
                }`}
                style={{ height: LINE_HEIGHT }}
              >
                {lineNum}
              </div>
            );
          })}
        </div>

        {/* Overlay Container: Highlight Layer + Transparent Textarea */}
        <div className="relative flex-1 min-w-0 h-full overflow-hidden">
          <div
            ref={highlightRef}
            aria-hidden="true"
            className="absolute inset-0 overflow-hidden pointer-events-none font-mono text-[13.5px]"
            style={{
              paddingTop: EDITOR_PAD_Y,
              paddingBottom: 80,
              paddingLeft: EDITOR_PAD_X,
              paddingRight: EDITOR_PAD_X,
              lineHeight: `${LINE_HEIGHT}px`,
              whiteSpace: 'pre',
            }}
          >
            {lines.map((lineText, idx) => {
              const lineNum = idx + 1;
              const severity = errorLines.get(lineNum);
              const isFlashing = flashLine === lineNum;
              const tokens = tokenizeDbmlLine(lineText);

              return (
                <div
                  key={lineNum}
                  className={`relative -mx-[14px] px-[14px] min-w-full ${
                    isFlashing
                      ? 'bg-[#DBEAFE]/70 transition-colors duration-300'
                      : severity === 'error'
                        ? 'bg-[#FEF2F2]/80'
                        : severity === 'warning'
                          ? 'bg-[#FFFBEB]/65'
                          : lineNum === activeLine
                            ? 'bg-[#F8FAFC]'
                            : ''
                  }`}
                  style={{ height: LINE_HEIGHT }}
                >
                  {tokens.map((tok, tIdx) => (
                    <span key={tIdx} className={TOKEN_CLASS_MAP[tok.kind]}>
                      {tok.text}
                    </span>
                  ))}
                  {lineText.length === 0 ? ' ' : null}
                </div>
              );
            })}
          </div>

          <textarea
            ref={textareaRef}
            value={code}
            onChange={(e) => {
              onChange(e.target.value);
              updateActiveLine();
            }}
            onScroll={syncScroll}
            onClick={updateActiveLine}
            onKeyUp={updateActiveLine}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            aria-label="Editor de código DBML"
            placeholder="// Escribe aquí tu esquema en DBML..."
            className="relative z-10 w-full h-full resize-none bg-transparent text-transparent caret-[#1D4ED8] focus:outline-none overflow-auto slim-scroll font-mono text-[13.5px] selection:bg-[#1D4ED8]/20"
            style={{
              paddingTop: EDITOR_PAD_Y,
              paddingBottom: 80,
              paddingLeft: EDITOR_PAD_X,
              paddingRight: EDITOR_PAD_X,
              lineHeight: `${LINE_HEIGHT}px`,
              whiteSpace: 'pre',
              overflowWrap: 'normal',
            }}
          />
        </div>
      </div>

      {/* Compact Diagnostic Summary Strip (Single-line, accessible icon + text) */}
      <button
        type="button"
        onClick={onOpenDiagnostics}
        className={`flex items-center justify-between gap-2 px-3.5 min-h-[42px] lg:min-h-[36px] border-t text-left text-[12.5px] transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D4ED8] ${
          hasErrors
            ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C] hover:bg-[#FEE2E2]'
            : warningCount > 0
              ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309] hover:bg-[#FEF3C7]'
              : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#15803D] hover:bg-[#F1F5F9]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 truncate">
          {hasErrors ? (
            <>
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="font-medium truncate">
                {errorCount} {errorCount === 1 ? 'error de sintaxis' : 'errores de sintaxis'}
                {warningCount > 0 ? ` · ${warningCount} ${warningCount === 1 ? 'aviso' : 'avisos'}` : ''}
              </span>
            </>
          ) : warningCount > 0 ? (
            <>
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="font-medium truncate">
                Esquema válido · {warningCount} {warningCount === 1 ? 'aviso' : 'avisos'}
              </span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="font-medium text-[#0F172A] truncate">Esquema válido</span>
              <span className="text-[#64748B] font-mono-tabular whitespace-nowrap shrink-0">
                · {tableCount} {tableCount === 1 ? 'tabla' : 'tablas'} · {relCount} rel.
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap shrink-0">
          <span className="font-mono-tabular text-[#64748B] hidden sm:inline">
            Ln {activeLine}
          </span>
          <ChevronUp
            className={`w-4 h-4 transition-transform duration-200 ${diagnosticsOpen ? 'rotate-180' : ''}`}
          />
        </div>
      </button>
    </div>
  );
};

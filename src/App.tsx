import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Code2,
  Download,
  FolderKanban,
  Network,
  PanelLeft,
} from 'lucide-react';
import { DbmlEditor } from './components/DbmlEditor';
import { DiagnosticsDrawer } from './components/DiagnosticsDrawer';
import { EiraLogo } from './components/EiraLogo';
import { ErCanvas } from './components/ErCanvas';
import { ExportModal } from './components/ExportModal';
import { ProjectsView } from './components/ProjectsView';
import { RecordsModal } from './components/RecordsModal';
import { TableDetailSheet } from './components/TableDetailSheet';
import { parseDbml } from './lib/dbmlEngine';
import {
  createId,
  loadActiveProjectId,
  loadProjects,
  saveActiveProjectId,
  saveProjects,
} from './lib/storage';
import type {
  DbmlTemplate,
  DiagnosticItem,
  DiagramProject,
  MobileTab,
  NodePosition,
  ParsedSchema,
} from './types/dbml';

const EMPTY_SCHEMA: ParsedSchema = {
  tables: [],
  enums: [],
  relations: [],
  groups: [],
  records: [],
};

export default function App() {
  const [projects, setProjects] = useState<DiagramProject[]>(() => loadProjects());
  const [activeProjectId, setActiveProjectId] = useState<string>(() =>
    loadActiveProjectId(projects),
  );

  // Sync active project once from actual loaded state
  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId],
  );

  const [codeDraft, setCodeDraft] = useState<string>(() => activeProject?.code ?? '');
  const [lastValidSchema, setLastValidSchema] = useState<ParsedSchema>(() => {
    const initial = parseDbml(activeProject?.code ?? '');
    return initial.schema ?? EMPTY_SCHEMA;
  });
  const [diagnostics, setDiagnostics] = useState<DiagnosticItem[]>(() => {
    const initial = parseDbml(activeProject?.code ?? '');
    return initial.diagnostics;
  });
  const [hasErrors, setHasErrors] = useState<boolean>(() => {
    const initial = parseDbml(activeProject?.code ?? '');
    return initial.hasErrors;
  });

  // Navigation & overlay state
  const [mobileTab, setMobileTab] = useState<MobileTab>('diagram');
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [recordsInitialTable, setRecordsInitialTable] = useState<string | null>(null);
  const [selectedTableKey, setSelectedTableKey] = useState<string | null>(null);
  const [jumpRequest, setJumpRequest] = useState<{ line: number; token: number } | null>(null);
  const [fitToken, setFitToken] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // Desktop split-pane width (%)
  const [splitPercent, setSplitPercent] = useState(40);
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const isResizingRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const lastActiveIdRef = useRef<string>(activeProject?.id ?? '');

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  // Switch codeDraft when user picks another project
  useEffect(() => {
    if (!activeProject || activeProject.id === lastActiveIdRef.current) return;
    lastActiveIdRef.current = activeProject.id;
    setCodeDraft(activeProject.code);
    const parsed = parseDbml(activeProject.code);
    if (parsed.schema) {
      setLastValidSchema(parsed.schema);
    } else {
      setLastValidSchema(EMPTY_SCHEMA);
    }
    setDiagnostics(parsed.diagnostics);
    setHasErrors(parsed.hasErrors);
    setSelectedTableKey(null);
    setFitToken((t) => t + 1);
  }, [activeProject]);

  // Persist activeProjectId
  useEffect(() => {
    if (activeProject?.id) {
      saveActiveProjectId(activeProject.id);
    }
  }, [activeProject?.id]);

  // Persist projects list whenever updated
  useEffect(() => {
    saveProjects(projects);
  }, [projects]);

  // Debounced DBML parsing + saving draft back to active project
  useEffect(() => {
    const parseTimer = window.setTimeout(() => {
      const result = parseDbml(codeDraft);
      setDiagnostics(result.diagnostics);
      setHasErrors(result.hasErrors);
      if (result.schema) {
        setLastValidSchema(result.schema);
      }
    }, 150);

    const saveTimer = window.setTimeout(() => {
      if (!activeProject || activeProject.code === codeDraft) return;
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProject.id
            ? { ...p, code: codeDraft, updatedAt: new Date().toISOString() }
            : p,
        ),
      );
    }, 300);

    return () => {
      window.clearTimeout(parseTimer);
      window.clearTimeout(saveTimer);
    };
  }, [codeDraft, activeProject]);

  // Desktop split-pane resizing
  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      if (!isResizingRef.current || !splitContainerRef.current) return;
      const rect = splitContainerRef.current.getBoundingClientRect();
      const sidebarWidth = desktopSidebarOpen ? 268 : 0;
      const usableW = rect.width - sidebarWidth;
      if (usableW < 300) return;
      const relX = e.clientX - rect.left - sidebarWidth;
      const nextPct = Math.max(26, Math.min(62, (relX / usableW) * 100));
      setSplitPercent(nextPct);
    };
    const handleUp = () => {
      isResizingRef.current = false;
      document.body.style.cursor = '';
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [desktopSidebarOpen]);

  const handleSelectProject = (id: string) => {
    setActiveProjectId(id);
    setMobileTab('diagram');
    setDesktopSidebarOpen(false);
  };

  const handleCreateFromTemplate = (template: DbmlTemplate) => {
    const now = new Date().toISOString();
    const nextProject: DiagramProject = {
      id: createId(),
      title: template.title,
      code: template.code,
      createdAt: now,
      updatedAt: now,
      positions: {},
    };
    setProjects((prev) => [nextProject, ...prev]);
    setActiveProjectId(nextProject.id);
    setMobileTab('diagram');
    setDesktopSidebarOpen(false);
    showToast(`Proyecto "${template.title}" creado`);
  };

  const handleRenameProject = (id: string, title: string) => {
    setProjects((prev) =>
      prev.map((p) => (p.id === id ? { ...p, title, updatedAt: new Date().toISOString() } : p)),
    );
    showToast('Nombre actualizado');
  };

  const handleDuplicateProject = (id: string) => {
    const source = projects.find((p) => p.id === id);
    if (!source) return;
    const now = new Date().toISOString();
    const copy: DiagramProject = {
      ...source,
      id: createId(),
      title: `${source.title} (copia)`,
      createdAt: now,
      updatedAt: now,
      positions: { ...source.positions },
    };
    setProjects((prev) => [copy, ...prev]);
    setActiveProjectId(copy.id);
    showToast('Proyecto duplicado');
  };

  const handleDeleteProject = (id: string) => {
    setProjects((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((p) => p.id !== id);
      if (activeProjectId === id && next[0]) {
        setActiveProjectId(next[0].id);
      }
      return next;
    });
    showToast('Proyecto eliminado');
  };

  const handleImportDbmlFile = (title: string, code: string) => {
    const now = new Date().toISOString();
    const imported: DiagramProject = {
      id: createId(),
      title,
      code,
      createdAt: now,
      updatedAt: now,
      positions: {},
    };
    setProjects((prev) => [imported, ...prev]);
    setActiveProjectId(imported.id);
    setMobileTab('diagram');
    setDesktopSidebarOpen(false);
    showToast(`Archivo "${title}" importado`);
  };

  const handleUpdatePosition = useCallback(
    (tableKey: string, pos: NodePosition) => {
      if (!activeProject) return;
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProject.id
            ? {
                ...p,
                positions: { ...p.positions, [tableKey]: pos },
              }
            : p,
        ),
      );
    },
    [activeProject],
  );

  const handleAutoLayout = useCallback(() => {
    if (!activeProject) return;
    setProjects((prev) =>
      prev.map((p) => (p.id === activeProject.id ? { ...p, positions: {} } : p)),
    );
    setFitToken((t) => t + 1);
    showToast('Tablas reorganizadas');
  }, [activeProject, showToast]);

  const handleJumpToLine = useCallback((line: number) => {
    setMobileTab('editor');
    setJumpRequest({ line, token: Date.now() });
  }, []);

  const selectedTable = useMemo(
    () => lastValidSchema.tables.find((t) => t.key === selectedTableKey) ?? null,
    [lastValidSchema, selectedTableKey],
  );

  const errorCount = useMemo(
    () => diagnostics.filter((d) => d.severity === 'error').length,
    [diagnostics],
  );

  return (
    <div className="flex flex-col h-[100dvh] w-full bg-[#F8FAFC] text-[#0F172A] overflow-hidden">
      {/* Compact Top App Bar (52px mobile / 56px desktop — keeps fixed chrome < 15% on mobile) */}
      <header className="h-[52px] lg:h-[56px] px-3.5 lg:px-5 bg-[#FFFFFF] border-b border-[#E2E8F0] flex items-center justify-between gap-4 shrink-0 z-30">
        {/* Zone 1: Brand wordmark + desktop sidebar toggle */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setDesktopSidebarOpen((v) => !v)}
            aria-label="Mostrar u ocultar proyectos"
            title="Proyectos locales"
            className="hidden lg:flex w-8 h-8 items-center justify-center rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer shrink-0"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
            <EiraLogo size={26} />
            <span className="font-display text-[17px] font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0">
              Eira
            </span>
          </div>
        </div>

        {/* Zone 2: Active schema context (clean unboxed metadata) */}
        <div className="flex items-center gap-2 min-w-0 text-[13px]">
          <span className="font-medium text-[#0F172A] truncate">
            {activeProject?.title ?? 'Sin proyecto'}
          </span>
          <span className="hidden md:inline text-[#64748B] font-mono-tabular whitespace-nowrap shrink-0">
            · {lastValidSchema.tables.length} tablas · {lastValidSchema.relations.length} rel.
          </span>
        </div>

        {/* Zone 3: Single primary action */}
        <button
          type="button"
          onClick={() => setExportOpen(true)}
          className="min-h-[38px] lg:min-h-[36px] px-3.5 lg:px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] active:scale-[0.98] text-white text-[13px] font-medium flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Exportar</span>
        </button>
      </header>

      {/* Main Workspace */}
      <main
        ref={splitContainerRef}
        className="relative flex flex-1 min-h-0 overflow-hidden"
      >
        {/* Desktop Collapsible Projects Sidebar */}
        {desktopSidebarOpen && (
          <aside className="hidden lg:flex flex-col w-[268px] shrink-0 border-r border-[#E2E8F0] bg-[#FFFFFF] z-20 animate-fade-in">
            <ProjectsView
              projects={projects}
              activeProjectId={activeProject?.id ?? ''}
              onSelectProject={handleSelectProject}
              onCreateFromTemplate={handleCreateFromTemplate}
              onRenameProject={handleRenameProject}
              onDuplicateProject={handleDuplicateProject}
              onDeleteProject={handleDeleteProject}
              onImportDbmlFile={handleImportDbmlFile}
              compactSidebar
            />
          </aside>
        )}

        {/* Editor Column (Mobile tab "editor" OR Desktop left split-pane) */}
        <section
          className={`${
            mobileTab === 'editor' ? 'flex' : 'hidden'
          } lg:flex flex-col h-full min-h-0 min-w-0 shrink-0 w-full lg:w-[var(--split-w)] border-r border-[#E2E8F0] bg-[#FFFFFF]`}
          style={{ ['--split-w' as string]: `${splitPercent}%` }}
        >
          <DbmlEditor
            code={codeDraft}
            onChange={setCodeDraft}
            diagnostics={diagnostics}
            hasErrors={hasErrors}
            schema={lastValidSchema}
            jumpRequest={jumpRequest}
            onOpenDiagnostics={() => setDiagnosticsOpen((v) => !v)}
            diagnosticsOpen={diagnosticsOpen}
          />

          {/* Desktop collapsible diagnostics tray */}
          <div className="hidden lg:block">
            <DiagnosticsDrawer
              isOpen={diagnosticsOpen}
              onClose={() => setDiagnosticsOpen(false)}
              diagnostics={diagnostics}
              onJumpToLine={handleJumpToLine}
              variant="tray"
            />
          </div>
        </section>

        {/* Desktop Resizable Splitter */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Redimensionar editor y diagrama"
          onPointerDown={() => {
            isResizingRef.current = true;
            document.body.style.cursor = 'col-resize';
          }}
          className="hidden lg:flex w-1.5 -ml-[3px] z-20 cursor-col-resize items-center justify-center group hover:bg-[#1D4ED8]/15 transition-colors shrink-0"
        >
          <div className="w-[1px] h-10 bg-[#CBD5E1] group-hover:bg-[#1D4ED8] transition-colors" />
        </div>

        {/* Diagram Canvas Column (Mobile tab "diagram" OR Desktop right split-pane) */}
        <section
          className={`${
            mobileTab === 'diagram' ? 'flex' : 'hidden'
          } lg:flex relative flex-1 h-full min-h-0 min-w-0 overflow-hidden`}
        >
          <ErCanvas
            schema={lastValidSchema}
            savedPositions={activeProject?.positions ?? {}}
            onUpdatePosition={handleUpdatePosition}
            onAutoLayout={handleAutoLayout}
            selectedTableKey={selectedTableKey}
            onSelectTable={setSelectedTableKey}
            isStale={hasErrors}
            errorCount={errorCount}
            onOpenDiagnostics={() => {
              setMobileTab('editor');
              setDiagnosticsOpen(true);
            }}
            onOpenRecords={() => {
              setRecordsInitialTable(null);
              setRecordsOpen(true);
            }}
            fitToken={fitToken}
          />

          <TableDetailSheet
            table={selectedTable}
            schema={lastValidSchema}
            onClose={() => setSelectedTableKey(null)}
            onJumpToCode={handleJumpToLine}
            onSelectTable={setSelectedTableKey}
            onOpenFullRecords={(tableKey) => {
              setRecordsInitialTable(tableKey);
              setRecordsOpen(true);
            }}
          />
        </section>

        {/* Mobile Projects Tab View */}
        {mobileTab === 'projects' && (
          <section className="lg:hidden flex flex-col w-full h-full min-h-0 overflow-hidden">
            <ProjectsView
              projects={projects}
              activeProjectId={activeProject?.id ?? ''}
              onSelectProject={handleSelectProject}
              onCreateFromTemplate={handleCreateFromTemplate}
              onRenameProject={handleRenameProject}
              onDuplicateProject={handleDuplicateProject}
              onDeleteProject={handleDeleteProject}
              onImportDbmlFile={handleImportDbmlFile}
            />
          </section>
        )}
      </main>

      {/* Mobile Bottom Navigation Dock (56px — natural thumb zone) */}
      <nav
        aria-label="Navegación principal"
        className="lg:hidden h-[56px] pb-safe bg-[#FFFFFF] border-t border-[#E2E8F0] grid grid-cols-3 items-stretch shrink-0 z-30"
      >
        <button
          type="button"
          onClick={() => setMobileTab('editor')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors cursor-pointer relative ${
            mobileTab === 'editor' ? 'text-[#1D4ED8]' : 'text-[#64748B] hover:text-[#0F172A]'
          }`}
        >
          <div className="relative flex items-center justify-center">
            <Code2 className="w-[20px] h-[20px]" />
            {hasErrors && (
              <AlertCircle
                aria-label="Hay errores de sintaxis"
                className="w-3.5 h-3.5 text-[#B91C1C] bg-[#FFFFFF] rounded-full absolute -top-1.5 -right-2.5"
              />
            )}
          </div>
          <span className="text-[11px] font-medium leading-none">Código</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileTab('diagram');
            setFitToken((t) => t + 1);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors cursor-pointer ${
            mobileTab === 'diagram' ? 'text-[#1D4ED8]' : 'text-[#64748B] hover:text-[#0F172A]'
          }`}
        >
          <Network className="w-[20px] h-[20px]" />
          <span className="text-[11px] font-medium leading-none">Diagrama</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('projects')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors cursor-pointer ${
            mobileTab === 'projects' ? 'text-[#1D4ED8]' : 'text-[#64748B] hover:text-[#0F172A]'
          }`}
        >
          <FolderKanban className="w-[20px] h-[20px]" />
          <span className="text-[11px] font-medium leading-none">Proyectos</span>
        </button>
      </nav>

      {/* Mobile Diagnostics Bottom Sheet */}
      <div className="lg:hidden">
        <DiagnosticsDrawer
          isOpen={diagnosticsOpen}
          onClose={() => setDiagnosticsOpen(false)}
          diagnostics={diagnostics}
          onJumpToLine={handleJumpToLine}
          variant="sheet"
        />
      </div>

      {/* Export Modal / Bottom Sheet */}
      <ExportModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        title={activeProject?.title ?? 'esquema-er'}
        code={codeDraft}
        schema={lastValidSchema}
        savedPositions={activeProject?.positions ?? {}}
        hasErrors={hasErrors}
        onNotify={showToast}
      />

      {/* Records Data Viewer Modal / Bottom Sheet */}
      <RecordsModal
        isOpen={recordsOpen}
        onClose={() => setRecordsOpen(false)}
        records={lastValidSchema.records}
        initialTableKey={recordsInitialTable}
        onJumpToCode={handleJumpToLine}
        onNotify={showToast}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[70px] lg:bottom-5 left-1/2 -translate-x-1/2 lg:left-auto lg:translate-x-0 lg:right-5 z-[60] px-4 py-2.5 rounded-lg bg-[#0F172A] text-white text-[13px] font-medium shadow-lg whitespace-nowrap animate-fade-in"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

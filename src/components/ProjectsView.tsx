import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  FilePlus2,
  Pencil,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DBML_TEMPLATES } from '../data/templates';
import { formatRelativeDate } from '../lib/storage';
import type { DbmlTemplate, DiagramProject } from '../types/dbml';

interface ProjectsViewProps {
  projects: DiagramProject[];
  activeProjectId: string;
  onSelectProject: (id: string) => void;
  onCreateFromTemplate: (template: DbmlTemplate) => void;
  onRenameProject: (id: string, title: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onImportDbmlFile: (title: string, code: string) => void;
  compactSidebar?: boolean;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  activeProjectId,
  onSelectProject,
  onCreateFromTemplate,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onImportDbmlFile,
  compactSidebar = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);

  const startRename = (proj: DiagramProject) => {
    setEditingId(proj.id);
    setEditingTitle(proj.title);
    setConfirmDeleteId(null);
  };

  const commitRename = () => {
    if (editingId && editingTitle.trim()) {
      onRenameProject(editingId, editingTitle.trim());
    }
    setEditingId(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const title = file.name.replace(/\.(dbml|txt)$/i, '') || 'Esquema importado';
      onImportDbmlFile(title, content);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF] overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-[#E2E8F0] shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[15px] font-bold text-[#0F172A]">
              Proyectos locales
            </h2>
            <p className="text-[12px] text-[#64748B] font-mono-tabular">
              {projects.length} {projects.length === 1 ? 'esquema guardado' : 'esquemas guardados'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Importar archivo .dbml"
              aria-label="Importar archivo DBML"
              className="min-w-[38px] min-h-[38px] lg:min-w-[32px] lg:min-h-[32px] flex items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowTemplates((v) => !v)}
              className="min-h-[38px] lg:min-h-[32px] px-3 flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>Nuevo</span>
            </button>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".dbml,.txt"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto slim-scroll">
        {/* New From Template Picker */}
        {showTemplates && (
          <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-2 animate-fade-in">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[#475569]">
                Elige una plantilla
              </span>
              <button
                type="button"
                onClick={() => setShowTemplates(false)}
                aria-label="Cerrar plantillas"
                className="p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className={compactSidebar ? 'space-y-2' : 'grid grid-cols-1 sm:grid-cols-3 gap-2'}>
              {DBML_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onCreateFromTemplate(tpl);
                    setShowTemplates(false);
                  }}
                  className="w-full p-3 rounded-lg bg-[#FFFFFF] border border-[#E2E8F0] hover:border-[#1D4ED8]/50 hover:bg-[#EFF6FF]/40 text-left transition-colors cursor-pointer"
                >
                  <div className="text-[13px] font-semibold text-[#0F172A]">{tpl.title}</div>
                  <p className="text-[11.5px] text-[#475569] mt-0.5 line-clamp-2">
                    {tpl.description}
                  </p>
                  <div className="text-[11px] text-[#64748B] font-mono-tabular mt-1.5">
                    {tpl.stats}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Saved Projects List */}
        <div className="divide-y divide-[#F1F5F9]">
          {projects.map((proj) => {
            const isActive = proj.id === activeProjectId;
            const isEditing = editingId === proj.id;
            const isConfirmingDelete = confirmDeleteId === proj.id;
            const lineCount = proj.code.split('\n').length;

            return (
              <div
                key={proj.id}
                className={`px-4 py-3 transition-colors ${
                  isActive ? 'bg-[#EFF6FF]/60' : 'hover:bg-[#F8FAFC]'
                }`}
              >
                {isEditing ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename();
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      autoFocus
                      className="flex-1 min-w-0 min-h-[38px] px-2.5 rounded-md border border-[#1D4ED8] bg-[#FFFFFF] text-[13.5px] text-[#0F172A] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={commitRename}
                      aria-label="Guardar nombre"
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-md bg-[#1D4ED8] text-white cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      aria-label="Cancelar renombrado"
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-md border border-[#E2E8F0] text-[#475569] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectProject(proj.id)}
                      className="flex-1 min-w-0 text-left cursor-pointer py-0.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`text-[14px] font-semibold truncate ${
                            isActive ? 'text-[#1D4ED8]' : 'text-[#0F172A]'
                          }`}
                        >
                          {proj.title}
                        </span>
                      </div>
                      <div className="text-[11.5px] text-[#64748B] font-mono-tabular mt-0.5">
                        {formatRelativeDate(proj.updatedAt)} · {lineCount} líneas
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => startRename(proj)}
                        title="Renombrar proyecto"
                        aria-label={`Renombrar ${proj.title}`}
                        className="min-w-[36px] min-h-[36px] lg:min-w-[30px] lg:min-h-[30px] flex items-center justify-center rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#E2E8F0]/60 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicateProject(proj.id)}
                        title="Duplicar proyecto"
                        aria-label={`Duplicar ${proj.title}`}
                        className="min-w-[36px] min-h-[36px] lg:min-w-[30px] lg:min-h-[30px] flex items-center justify-center rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#E2E8F0]/60 transition-colors cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {projects.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeleteId(isConfirmingDelete ? null : proj.id)
                          }
                          title="Eliminar proyecto"
                          aria-label={`Eliminar ${proj.title}`}
                          className={`min-w-[36px] min-h-[36px] lg:min-w-[30px] lg:min-h-[30px] flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                            isConfirmingDelete
                              ? 'text-[#B91C1C] bg-[#FEF2F2]'
                              : 'text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2]'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {isConfirmingDelete && (
                  <div className="mt-2.5 pt-2.5 border-t border-[#E2E8F0] flex items-center justify-between gap-2 animate-fade-in">
                    <span className="text-[12px] text-[#B91C1C] font-medium">
                      ¿Eliminar este esquema?
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[32px] px-2.5 rounded-md border border-[#E2E8F0] bg-[#FFFFFF] text-[12px] text-[#475569] font-medium cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteProject(proj.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[32px] px-2.5 rounded-md bg-[#B91C1C] text-[12px] text-white font-medium cursor-pointer"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Always-accessible Templates section on mobile */}
        {!compactSidebar && !showTemplates && (
          <div className="px-4 py-5 border-t border-[#E2E8F0] mt-2">
            <h3 className="text-[12px] font-semibold text-[#64748B] mb-2.5">
              Plantillas listas para empezar
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {DBML_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onCreateFromTemplate(tpl)}
                  className="p-3.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]/60 hover:bg-[#FFFFFF] hover:border-[#1D4ED8]/40 text-left transition-colors cursor-pointer"
                >
                  <div className="text-[13.5px] font-semibold text-[#0F172A]">{tpl.title}</div>
                  <p className="text-[12px] text-[#475569] mt-1 leading-relaxed">
                    {tpl.description}
                  </p>
                  <div className="text-[11px] font-mono-tabular text-[#64748B] mt-2">
                    {tpl.stats}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

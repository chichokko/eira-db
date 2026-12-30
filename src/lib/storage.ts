import type { DiagramProject } from '../types/dbml';
import { ACADEMIC_DBML, DEFAULT_ECOMMERCE_DBML } from '../data/templates';

const PROJECTS_KEY = 'esquemadb_projects_v1';
const ACTIVE_PROJECT_KEY = 'esquemadb_active_project_v1';

export function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function getInitialProjects(): DiagramProject[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'proj-ecommerce',
      title: 'Tienda en línea',
      code: DEFAULT_ECOMMERCE_DBML,
      createdAt: now,
      updatedAt: now,
      positions: {},
    },
    {
      id: 'proj-academic',
      title: 'Gestión académica',
      code: ACADEMIC_DBML,
      createdAt: now,
      updatedAt: now,
      positions: {},
    },
  ];
}

export function loadProjects(): DiagramProject[] {
  try {
    const raw = window.localStorage.getItem(PROJECTS_KEY);
    if (!raw) {
      const defaults = getInitialProjects();
      saveProjects(defaults);
      return defaults;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const defaults = getInitialProjects();
      saveProjects(defaults);
      return defaults;
    }
    return parsed;
  } catch {
    return getInitialProjects();
  }
}

export function saveProjects(projects: DiagramProject[]): void {
  try {
    window.localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  } catch {
    // Ignore storage quota or privacy-mode errors safely
  }
}

export function loadActiveProjectId(projects: DiagramProject[]): string {
  try {
    const id = window.localStorage.getItem(ACTIVE_PROJECT_KEY);
    if (id && projects.some((p) => p.id === id)) {
      return id;
    }
  } catch {
    // Fallback below
  }
  return projects[0]?.id ?? '';
}

export function saveActiveProjectId(id: string): void {
  try {
    window.localStorage.setItem(ACTIVE_PROJECT_KEY, id);
  } catch {
    // Ignore safely
  }
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Reciente';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Ahora';
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Hace ${diffHr} h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'Ayer';
  if (diffDay < 7) return `Hace ${diffDay} d`;
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

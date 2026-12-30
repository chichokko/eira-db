import type { NodePosition, ParsedSchema, RelationSymbol } from '../types/dbml';
import {
  TABLE_HEADER_HEIGHT,
  TABLE_ROW_HEIGHT,
  TABLE_WIDTH,
  computeRelationGeometry,
  getSchemaBounds,
  getTableHeight,
} from './layout';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 1)}…`;
}

function crowsFootSvg(x: number, y: number, dir: 1 | -1, rel: RelationSymbol, color: string): string {
  const isOptional = rel === '0..1' || rel === '0..*';
  const isMany = rel === '*' || rel === '0..*' || rel === '1..*';
  const parts: string[] = [];

  if (isMany) {
    const forkEnd = x + 12 * dir;
    parts.push(`<line x1="${x}" y1="${y - 6}" x2="${forkEnd}" y2="${y}" />`);
    parts.push(`<line x1="${x}" y1="${y + 6}" x2="${forkEnd}" y2="${y}" />`);
    parts.push(`<line x1="${x}" y1="${y}" x2="${forkEnd}" y2="${y}" />`);
    if (isOptional) {
      const cx = x + 16 * dir;
      parts.push(`<circle cx="${cx}" cy="${y}" r="3.5" fill="#F8FAFC" stroke="${color}" stroke-width="1.5" />`);
    } else {
      parts.push(`<line x1="${forkEnd}" y1="${y - 6}" x2="${forkEnd}" y2="${y + 6}" />`);
    }
  } else if (isOptional) {
    const tick1 = x + 7 * dir;
    const cx = x + 14 * dir;
    parts.push(`<line x1="${x}" y1="${y}" x2="${x + 10.5 * dir}" y2="${y}" />`);
    parts.push(`<line x1="${tick1}" y1="${y - 6}" x2="${tick1}" y2="${y + 6}" />`);
    parts.push(`<circle cx="${cx}" cy="${y}" r="3.5" fill="#F8FAFC" stroke="${color}" stroke-width="1.5" />`);
  } else {
    const tick1 = x + 6 * dir;
    const tick2 = x + 11 * dir;
    parts.push(`<line x1="${x}" y1="${y}" x2="${tick2 + 3 * dir}" y2="${y}" />`);
    parts.push(`<line x1="${tick1}" y1="${y - 6}" x2="${tick1}" y2="${y + 6}" />`);
    parts.push(`<line x1="${tick2}" y1="${y - 6}" x2="${tick2}" y2="${y + 6}" />`);
  }

  return `<g stroke="${color}" stroke-width="1.6" fill="none" stroke-linecap="round">${parts.join('')}</g>`;
}

export interface DiagramExportOptions {
  includeGrid: boolean;
  includeBackground: boolean;
  padding?: number;
}

export function generateDiagramSvg(
  schema: ParsedSchema,
  positions: Record<string, NodePosition>,
  options: DiagramExportOptions,
): string {
  const bounds = getSchemaBounds(schema, positions, options.padding ?? 52);
  const w = Math.ceil(bounds.width);
  const h = Math.ceil(bounds.height);
  const ox = -bounds.minX;
  const oy = -bounds.minY;

  const tableMap = new Map(schema.tables.map((t) => [t.key, t]));

  const defs = options.includeGrid
    ? `<defs>
        <pattern id="bp-dot-grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1" fill="#CBD5E1" fill-opacity="0.7" />
        </pattern>
      </defs>`
    : '';

  const bgRect = options.includeBackground
    ? `<rect width="${w}" height="${h}" fill="#F8FAFC" />${options.includeGrid ? `<rect width="${w}" height="${h}" fill="url(#bp-dot-grid)" />` : ''}`
    : '';

  const relSvgParts: string[] = [];
  schema.relations.forEach((rel, index) => {
    const src = tableMap.get(rel.source.tableKey);
    const tgt = tableMap.get(rel.target.tableKey);
    if (!src || !tgt) return;
    const srcPos = positions[src.key] ?? { x: 0, y: 0 };
    const tgtPos = positions[tgt.key] ?? { x: 0, y: 0 };
    const geo = computeRelationGeometry(rel, src, tgt, srcPos, tgtPos, index);

    relSvgParts.push(
      `<g>
        <path d="${geo.pathD}" fill="none" stroke="#64748B" stroke-width="1.6" />
        ${crowsFootSvg(geo.startX, geo.startY, geo.startDir, rel.source.relation, '#475569')}
        ${crowsFootSvg(geo.endX, geo.endY, geo.endDir, rel.target.relation, '#475569')}
        <rect x="${geo.midX - 18}" y="${geo.midY - 9}" width="36" height="18" rx="4" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1" />
        <text x="${geo.midX}" y="${geo.midY + 3.5}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.5" font-weight="500" fill="#334155">${escapeXml(rel.cardinalityLabel)}</text>
      </g>`,
    );
  });

  const tableSvgParts: string[] = [];
  for (const tbl of schema.tables) {
    const pos = positions[tbl.key] ?? { x: 0, y: 0 };
    const th = getTableHeight(tbl);
    const headerFill = tbl.headerColor || '#F1F5F9';
    const isCustomHeader = Boolean(tbl.headerColor);
    const headerTextFill = isCustomHeader ? '#FFFFFF' : '#0F172A';

    const rows = tbl.columns
      .map((col, idx) => {
        const ry = TABLE_HEADER_HEIGHT + idx * TABLE_ROW_HEIGHT;
        const textY = ry + 19;
        const badges: string[] = [];
        if (col.pk) badges.push('PK');
        if (col.isFk) badges.push('FK');
        if (col.unique && !col.pk) badges.push('UQ');

        const badgeStr = badges.join(' ');
        const nameX = 12 + (badgeStr ? badgeStr.length * 6.5 + 8 : 0);
        const typeStr = truncateText(col.type, 15);
        const maxNameChars = badgeStr ? 14 : 18;
        const colName = truncateText(col.name, maxNameChars);

        return `<g>
          ${idx > 0 ? `<line x1="0" y1="${ry}" x2="${TABLE_WIDTH}" y2="${ry}" stroke="#F1F5F9" stroke-width="1" />` : ''}
          ${badgeStr ? `<text x="12" y="${textY}" font-family="IBM Plex Mono, monospace" font-size="9.5" font-weight="600" fill="${col.pk ? '#1D4ED8' : col.isFk ? '#0F766E' : '#B45309'}">${escapeXml(badgeStr)}</text>` : ''}
          <text x="${nameX}" y="${textY}" font-family="DM Sans, system-ui, sans-serif" font-size="12" font-weight="${col.pk ? '600' : '400'}" fill="#0F172A">${escapeXml(colName)}</text>
          <text x="${TABLE_WIDTH - 12}" y="${textY}" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="10.5" fill="${col.isEnumType ? '#7C3AED' : '#64748B'}">${escapeXml(typeStr)}</text>
        </g>`;
      })
      .join('');

    tableSvgParts.push(
      `<g transform="translate(${pos.x}, ${pos.y})">
        <rect width="${TABLE_WIDTH}" height="${th}" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" />
        <clipPath id="clip-${escapeXml(tbl.key.replace(/[^a-zA-Z0-9]/g, '_'))}">
          <rect width="${TABLE_WIDTH}" height="${th}" rx="8" />
        </clipPath>
        <g clip-path="url(#clip-${escapeXml(tbl.key.replace(/[^a-zA-Z0-9]/g, '_'))})">
          <rect width="${TABLE_WIDTH}" height="${TABLE_HEADER_HEIGHT}" fill="${escapeXml(headerFill)}" />
          <line x1="0" y1="${TABLE_HEADER_HEIGHT}" x2="${TABLE_WIDTH}" y2="${TABLE_HEADER_HEIGHT}" stroke="#E2E8F0" stroke-width="1" />
          <text x="12" y="26" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="13" font-weight="700" fill="${headerTextFill}">${escapeXml(truncateText(tbl.name, 26))}</text>
          ${rows}
        </g>
      </g>`,
    );
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  ${defs}
  ${bgRect}
  <g transform="translate(${ox}, ${oy})">
    ${relSvgParts.join('\n')}
    ${tableSvgParts.join('\n')}
  </g>
</svg>`;
}

export function sanitizeFilename(title: string): string {
  const clean = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return clean || 'esquema-er';
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadTextFile(content: string, filename: string, mimeType = 'text/plain;charset=utf-8'): void {
  downloadBlob(new Blob([content], { type: mimeType }), filename);
}

export function downloadSvgDiagram(
  schema: ParsedSchema,
  positions: Record<string, NodePosition>,
  title: string,
  options: DiagramExportOptions,
): void {
  const svg = generateDiagramSvg(schema, positions, options);
  downloadTextFile(svg, `${sanitizeFilename(title)}.svg`, 'image/svg+xml;charset=utf-8');
}

export function downloadPngDiagram(
  schema: ParsedSchema,
  positions: Record<string, NodePosition>,
  title: string,
  options: DiagramExportOptions & { scale?: number },
): Promise<void> {
  return new Promise((resolve, reject) => {
    const svgString = generateDiagramSvg(schema, positions, options);
    const bounds = getSchemaBounds(schema, positions, options.padding ?? 52);
    const scale = options.scale ?? 2;
    const width = Math.ceil(bounds.width);
    const height = Math.ceil(bounds.height);

    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = width * scale;
        canvas.height = height * scale;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('No se pudo inicializar el lienzo para exportar PNG.'));
          return;
        }
        ctx.scale(scale, scale);
        if (options.includeBackground) {
          ctx.fillStyle = '#F8FAFC';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(url);

        canvas.toBlob(
          (pngBlob) => {
            if (!pngBlob) {
              reject(new Error('No se pudo generar el archivo PNG.'));
              return;
            }
            downloadBlob(pngBlob, `${sanitizeFilename(title)}.png`);
            resolve();
          },
          'image/png',
          1,
        );
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No se pudo renderizar el diagrama SVG a imagen PNG.'));
    };

    img.src = url;
  });
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy copy
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.focus();
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

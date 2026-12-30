import type { NodePosition, ParsedRelation, ParsedSchema, ParsedTable } from '../types/dbml';

export const TABLE_WIDTH = 248;
export const TABLE_HEADER_HEIGHT = 42;
export const TABLE_ROW_HEIGHT = 30;
export const TABLE_FOOTER_PAD = 6;
export const LAYOUT_GAP_X = 72;
export const LAYOUT_GAP_Y = 48;
export const LAYOUT_ORIGIN_X = 64;
export const LAYOUT_ORIGIN_Y = 64;

export function getTableHeight(table: ParsedTable): number {
  const rowCount = Math.max(1, table.columns.length);
  return TABLE_HEADER_HEIGHT + rowCount * TABLE_ROW_HEIGHT + TABLE_FOOTER_PAD;
}

export function getColumnCenterY(table: ParsedTable, fieldName: string | undefined, tableY: number): number {
  if (!fieldName || table.columns.length === 0) {
    return tableY + TABLE_HEADER_HEIGHT + TABLE_ROW_HEIGHT / 2;
  }
  const idx = table.columns.findIndex((c) => c.name === fieldName);
  if (idx === -1) {
    return tableY + TABLE_HEADER_HEIGHT + TABLE_ROW_HEIGHT / 2;
  }
  return tableY + TABLE_HEADER_HEIGHT + idx * TABLE_ROW_HEIGHT + TABLE_ROW_HEIGHT / 2;
}

/**
 * Generates a balanced blueprint layout putting referenced parent tables first
 * and arranging tables into readable horizontal columns without overlaps.
 */
export function computeAutoLayout(schema: ParsedSchema): Record<string, NodePosition> {
  const positions: Record<string, NodePosition> = {};
  const tables = schema.tables;
  if (tables.length === 0) return positions;

  // Compute in-degree (tables referenced by others) and out-degree (tables referencing others)
  const inCount = new Map<string, number>();
  const outCount = new Map<string, number>();
  const neighbors = new Map<string, Set<string>>();

  for (const t of tables) {
    inCount.set(t.key, 0);
    outCount.set(t.key, 0);
    neighbors.set(t.key, new Set());
  }

  for (const r of schema.relations) {
    if (r.source.tableKey === r.target.tableKey) continue;
    neighbors.get(r.source.tableKey)?.add(r.target.tableKey);
    neighbors.get(r.target.tableKey)?.add(r.source.tableKey);

    const srcMany = r.source.relation === '*' || r.source.relation === '0..*' || r.source.relation === '1..*';
    const tgtMany = r.target.relation === '*' || r.target.relation === '0..*' || r.target.relation === '1..*';
    if (srcMany && !tgtMany) {
      outCount.set(r.source.tableKey, (outCount.get(r.source.tableKey) ?? 0) + 1);
      inCount.set(r.target.tableKey, (inCount.get(r.target.tableKey) ?? 0) + 1);
    } else if (!srcMany && tgtMany) {
      inCount.set(r.source.tableKey, (inCount.get(r.source.tableKey) ?? 0) + 1);
      outCount.set(r.target.tableKey, (outCount.get(r.target.tableKey) ?? 0) + 1);
    } else {
      inCount.set(r.target.tableKey, (inCount.get(r.target.tableKey) ?? 0) + 1);
      outCount.set(r.source.tableKey, (outCount.get(r.source.tableKey) ?? 0) + 1);
    }
  }

  // BFS-inspired rank ordering: parent tables on column 0, referencing tables next
  const sorted = [...tables].sort((a, b) => {
    const scoreA = (inCount.get(a.key) ?? 0) * 2 - (outCount.get(a.key) ?? 0);
    const scoreB = (inCount.get(b.key) ?? 0) * 2 - (outCount.get(b.key) ?? 0);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return (neighbors.get(b.key)?.size ?? 0) - (neighbors.get(a.key)?.size ?? 0);
  });

  const colCount =
    tables.length <= 2
      ? tables.length
      : tables.length <= 4
        ? 2
        : tables.length <= 9
          ? 3
          : Math.min(4, Math.ceil(Math.sqrt(tables.length)));

  const columns: ParsedTable[][] = Array.from({ length: colCount }, () => []);
  const colHeights: number[] = Array(colCount).fill(0);

  // Place tables into the shortest column, keeping a balanced silhouette
  for (const tbl of sorted) {
    let bestCol = 0;
    for (let c = 1; c < colCount; c++) {
      if (colHeights[c] < colHeights[bestCol]) {
        bestCol = c;
      }
    }
    columns[bestCol].push(tbl);
    colHeights[bestCol] += getTableHeight(tbl) + LAYOUT_GAP_Y;
  }

  // Assign coordinates
  for (let c = 0; c < colCount; c++) {
    let y = LAYOUT_ORIGIN_Y;
    const x = LAYOUT_ORIGIN_X + c * (TABLE_WIDTH + LAYOUT_GAP_X);
    for (const tbl of columns[c]) {
      positions[tbl.key] = { x, y };
      y += getTableHeight(tbl) + LAYOUT_GAP_Y;
    }
  }

  return positions;
}

export function resolvePositions(
  schema: ParsedSchema,
  savedPositions: Record<string, NodePosition>,
): Record<string, NodePosition> {
  const auto = computeAutoLayout(schema);
  const merged: Record<string, NodePosition> = {};
  for (const t of schema.tables) {
    const saved = savedPositions[t.key];
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      merged[t.key] = saved;
    } else {
      merged[t.key] = auto[t.key] ?? { x: LAYOUT_ORIGIN_X, y: LAYOUT_ORIGIN_Y };
    }
  }
  return merged;
}

export interface RelationGeometry {
  pathD: string;
  startX: number;
  startY: number;
  startDir: 1 | -1; // +1 right, -1 left
  endX: number;
  endY: number;
  endDir: 1 | -1;
  midX: number;
  midY: number;
}

export function computeRelationGeometry(
  rel: ParsedRelation,
  sourceTable: ParsedTable,
  targetTable: ParsedTable,
  sourcePos: NodePosition,
  targetPos: NodePosition,
  edgeIndex = 0,
): RelationGeometry {
  const srcFieldY = getColumnCenterY(sourceTable, rel.source.fieldNames[0], sourcePos.y);
  const tgtFieldY = getColumnCenterY(targetTable, rel.target.fieldNames[0], targetPos.y);

  // Self-referencing relationship loop on the right side
  if (sourceTable.key === targetTable.key) {
    const x = sourcePos.x + TABLE_WIDTH;
    const y1 = srcFieldY;
    const y2 = Math.abs(tgtFieldY - srcFieldY) < 12 ? srcFieldY + 26 : tgtFieldY;
    const loopW = 54 + edgeIndex * 18;
    return {
      pathD: `M ${x} ${y1} C ${x + loopW} ${y1}, ${x + loopW} ${y2}, ${x} ${y2}`,
      startX: x,
      startY: y1,
      startDir: 1,
      endX: x,
      endY: y2,
      endDir: 1,
      midX: x + loopW * 0.78,
      midY: (y1 + y2) / 2,
    };
  }

  const srcLeft = sourcePos.x;
  const srcRight = sourcePos.x + TABLE_WIDTH;
  const tgtLeft = targetPos.x;
  const tgtRight = targetPos.x + TABLE_WIDTH;

  let startX: number;
  let endX: number;
  let startDir: 1 | -1;
  let endDir: 1 | -1;

  if (srcRight + 24 <= tgtLeft) {
    startX = srcRight;
    startDir = 1;
    endX = tgtLeft;
    endDir = -1;
  } else if (tgtRight + 24 <= srcLeft) {
    startX = srcLeft;
    startDir = -1;
    endX = tgtRight;
    endDir = 1;
  } else {
    // Vertically stacked or overlapping columns: loop out on the closest side
    const srcCenter = sourcePos.x + TABLE_WIDTH / 2;
    const tgtCenter = targetPos.x + TABLE_WIDTH / 2;
    if (srcCenter <= tgtCenter) {
      startX = srcRight;
      startDir = 1;
      endX = tgtRight;
      endDir = 1;
    } else {
      startX = srcLeft;
      startDir = -1;
      endX = tgtLeft;
      endDir = -1;
    }
  }

  const horizontalSpan = Math.abs(endX - startX);
  const offset =
    startDir === endDir
      ? Math.max(46, Math.min(92, horizontalSpan * 0.5 + 52))
      : Math.max(44, Math.min(130, horizontalSpan * 0.45));

  const cp1x = startX + startDir * offset;
  const cp2x = endX + endDir * offset;

  const pathD = `M ${startX} ${srcFieldY} C ${cp1x} ${srcFieldY}, ${cp2x} ${tgtFieldY}, ${endX} ${tgtFieldY}`;

  // Cubic Bezier midpoint at t = 0.5
  const midX = 0.125 * startX + 0.375 * cp1x + 0.375 * cp2x + 0.125 * endX;
  const midY = 0.125 * srcFieldY + 0.375 * srcFieldY + 0.375 * tgtFieldY + 0.125 * tgtFieldY;

  return {
    pathD,
    startX,
    startY: srcFieldY,
    startDir,
    endX,
    endY: tgtFieldY,
    endDir,
    midX,
    midY,
  };
}

export interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export function getSchemaBounds(
  schema: ParsedSchema,
  positions: Record<string, NodePosition>,
  padding = 48,
): BoundingBox {
  if (schema.tables.length === 0) {
    return { minX: 0, minY: 0, maxX: 400, maxY: 300, width: 400, height: 300 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const tbl of schema.tables) {
    const pos = positions[tbl.key] ?? { x: LAYOUT_ORIGIN_X, y: LAYOUT_ORIGIN_Y };
    const h = getTableHeight(tbl);
    minX = Math.min(minX, pos.x);
    minY = Math.min(minY, pos.y);
    maxX = Math.max(maxX, pos.x + TABLE_WIDTH);
    maxY = Math.max(maxY, pos.y + h);
  }

  minX -= padding;
  minY -= padding;
  maxX += padding;
  maxY += padding;

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(200, maxX - minX),
    height: Math.max(160, maxY - minY),
  };
}

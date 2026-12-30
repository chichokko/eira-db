import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Database,
  LayoutGrid,
  Maximize2,
  Minus,
  Plus,
  Table2,
} from 'lucide-react';
import type { NodePosition, ParsedSchema, ParsedTable, RelationSymbol } from '../types/dbml';
import {
  TABLE_HEADER_HEIGHT,
  TABLE_ROW_HEIGHT,
  TABLE_WIDTH,
  computeRelationGeometry,
  getSchemaBounds,
  getTableHeight,
  resolvePositions,
} from '../lib/layout';

interface ErCanvasProps {
  schema: ParsedSchema | null;
  savedPositions: Record<string, NodePosition>;
  onUpdatePosition: (tableKey: string, pos: NodePosition) => void;
  onAutoLayout: () => void;
  selectedTableKey: string | null;
  onSelectTable: (tableKey: string | null) => void;
  isStale: boolean;
  errorCount: number;
  onOpenDiagnostics: () => void;
  onOpenRecords?: () => void;
  fitToken: number;
}

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 2.4;

function CrowsFootMarker({
  x,
  y,
  dir,
  relation,
  stroke,
  strokeWidth,
}: {
  x: number;
  y: number;
  dir: 1 | -1;
  relation: RelationSymbol;
  stroke: string;
  strokeWidth: number;
}) {
  const isOptional = relation === '0..1' || relation === '0..*';
  const isMany = relation === '*' || relation === '0..*' || relation === '1..*';

  if (isMany) {
    const forkEnd = x + 12 * dir;
    return (
      <g stroke={stroke} strokeWidth={strokeWidth} fill="none" strokeLinecap="round">
        <line x1={x} y1={y - 6} x2={forkEnd} y2={y} />
        <line x1={x} y1={y + 6} x2={forkEnd} y2={y} />
        <line x1={x} y1={y} x2={forkEnd} y2={y} />
        {isOptional ? (
          <circle cx={x + 16 * dir} cy={y} r="3.5" fill="#F8FAFC" stroke={stroke} strokeWidth={strokeWidth} />
        ) : (
          <line x1={forkEnd} y1={y - 6} x2={forkEnd} y2={y + 6} />
        )}
      </g>
    );
  }
  if (isOptional) {
    const tick1 = x + 7 * dir;
    return (
      <g stroke={stroke} strokeWidth={strokeWidth} fill="none" strokeLinecap="round">
        <line x1={x} y1={y} x2={x + 10.5 * dir} y2={y} />
        <line x1={tick1} y1={y - 6} x2={tick1} y2={y + 6} />
        <circle cx={x + 14 * dir} cy={y} r="3.5" fill="#F8FAFC" stroke={stroke} strokeWidth={strokeWidth} />
      </g>
    );
  }
  const tick1 = x + 6 * dir;
  const tick2 = x + 11 * dir;
  return (
    <g stroke={stroke} strokeWidth={strokeWidth} fill="none" strokeLinecap="round">
      <line x1={x} y1={y} x2={tick2 + 3 * dir} y2={y} />
      <line x1={tick1} y1={y - 6} x2={tick1} y2={y + 6} />
      <line x1={tick2} y1={y - 6} x2={tick2} y2={y + 6} />
    </g>
  );
}

export const ErCanvas: React.FC<ErCanvasProps> = ({
  schema,
  savedPositions,
  onUpdatePosition,
  onAutoLayout,
  selectedTableKey,
  onSelectTable,
  isStale,
  errorCount,
  onOpenDiagnostics,
  onOpenRecords,
  fitToken,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ x: 24, y: 24, zoom: 1 });
  const [dragTableState, setDragTableState] = useState<{
    key: string;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const [liveTablePos, setLiveTablePos] = useState<Record<string, NodePosition>>({});

  // Multi-touch / pan state stored in refs for silky 60fps gestures
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const panStartRef = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const pinchStartRef = useRef<{
    dist: number;
    zoom: number;
    centerX: number;
    centerY: number;
    vx: number;
    vy: number;
  } | null>(null);

  const positions = useMemo(() => {
    if (!schema) return {};
    const base = resolvePositions(schema, savedPositions);
    return { ...base, ...liveTablePos };
  }, [schema, savedPositions, liveTablePos]);

  const tableMap = useMemo(() => {
    const m = new Map<string, ParsedTable>();
    schema?.tables.forEach((t) => m.set(t.key, t));
    return m;
  }, [schema]);

  // Compute connected tables & relations when a table is selected
  const { connectedTableKeys, connectedRelIds } = useMemo(() => {
    const tk = new Set<string>();
    const rl = new Set<string>();
    if (!selectedTableKey || !schema) return { connectedTableKeys: tk, connectedRelIds: rl };
    tk.add(selectedTableKey);
    for (const rel of schema.relations) {
      if (rel.source.tableKey === selectedTableKey || rel.target.tableKey === selectedTableKey) {
        rl.add(rel.id);
        tk.add(rel.source.tableKey);
        tk.add(rel.target.tableKey);
      }
    }
    return { connectedTableKeys: tk, connectedRelIds: rl };
  }, [selectedTableKey, schema]);

  const fitToView = useCallback(() => {
    const el = containerRef.current;
    if (!el || !schema || schema.tables.length === 0) {
      setViewport({ x: 24, y: 24, zoom: 1 });
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const bounds = getSchemaBounds(schema, resolvePositions(schema, savedPositions), 48);
    const scaleX = rect.width / bounds.width;
    const scaleY = rect.height / bounds.height;
    const zoom = Math.max(MIN_ZOOM, Math.min(1.15, Math.min(scaleX, scaleY)));
    const x = (rect.width - bounds.width * zoom) / 2 - bounds.minX * zoom;
    const y = (rect.height - bounds.height * zoom) / 2 - bounds.minY * zoom;

    setViewport({ x, y, zoom });
  }, [schema, savedPositions]);

  // Fit on initial mount, when switching projects, or explicit auto-layout/fit trigger
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      fitToView();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [fitToken, fitToView]);

  // Wheel zoom centered around cursor
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const pointerX = e.clientX - rect.left;
      const pointerY = e.clientY - rect.top;

      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        const factor = e.deltaY < 0 ? 1.09 : 0.91;
        setViewport((prev) => {
          const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.zoom * factor));
          const ratio = nextZoom / prev.zoom;
          return {
            zoom: nextZoom,
            x: pointerX - (pointerX - prev.x) * ratio,
            y: pointerY - (pointerY - prev.y) * ratio,
          };
        });
      } else {
        setViewport((prev) => ({
          ...prev,
          x: prev.x - e.deltaX,
          y: prev.y - e.deltaY,
        }));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const zoomAtCenter = (factor: number) => {
    const el = containerRef.current;
    const rect = el?.getBoundingClientRect();
    const cx = rect ? rect.width / 2 : 200;
    const cy = rect ? rect.height / 2 : 200;
    setViewport((prev) => {
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.zoom * factor));
      const ratio = nextZoom / prev.zoom;
      return {
        zoom: nextZoom,
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
      };
    });
  };

  // Canvas pointer handlers (1-finger pan, 2-finger pinch zoom)
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragTableState) return;
    if ((e.target as HTMLElement).closest('[data-canvas-control="true"]')) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 1) {
      panStartRef.current = { x: e.clientX, y: e.clientY, vx: viewport.x, vy: viewport.y };
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const rect = e.currentTarget.getBoundingClientRect();
      pinchStartRef.current = {
        dist: Math.max(10, dist),
        zoom: viewport.zoom,
        centerX: (pts[0].x + pts[1].x) / 2 - rect.left,
        centerY: (pts[0].y + pts[1].y) / 2 - rect.top,
        vx: viewport.x,
        vy: viewport.y,
      };
      panStartRef.current = null;
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragTableState) {
      const dx = (e.clientX - dragTableState.startClientX) / viewport.zoom;
      const dy = (e.clientY - dragTableState.startClientY) / viewport.zoom;
      const moved = dragTableState.moved || Math.hypot(dx * viewport.zoom, dy * viewport.zoom) > 5;
      if (moved !== dragTableState.moved) {
        setDragTableState((prev) => (prev ? { ...prev, moved: true } : null));
      }
      if (moved) {
        setLiveTablePos((prev) => ({
          ...prev,
          [dragTableState.key]: {
            x: Math.round((dragTableState.originX + dx) / 4) * 4,
            y: Math.round((dragTableState.originY + dy) / 4) * 4,
          },
        }));
      }
      return;
    }

    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const rect = e.currentTarget.getBoundingClientRect();
      const curCenterX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const curCenterY = (pts[0].y + pts[1].y) / 2 - rect.top;

      const start = pinchStartRef.current;
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, start.zoom * (dist / start.dist)));
      const ratio = nextZoom / start.zoom;

      setViewport({
        zoom: nextZoom,
        x: curCenterX - (start.centerX - start.vx) * ratio,
        y: curCenterY - (start.centerY - start.vy) * ratio,
      });
    } else if (pointersRef.current.size === 1 && panStartRef.current) {
      const panStart = panStartRef.current;
      const dx = e.clientX - panStart.x;
      const dy = e.clientY - panStart.y;
      setViewport((prev) => ({
        ...prev,
        x: panStart.vx + dx,
        y: panStart.vy + dy,
      }));
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragTableState) {
      const dragKey = dragTableState.key;
      const finalized = liveTablePos[dragKey];
      if (dragTableState.moved && finalized) {
        onUpdatePosition(dragKey, finalized);
      } else if (!dragTableState.moved) {
        onSelectTable(selectedTableKey === dragKey ? null : dragKey);
      }
      setLiveTablePos((prev) => {
        const next = { ...prev };
        delete next[dragKey];
        return next;
      });
      setDragTableState(null);
      return;
    }

    const hadOne = pointersRef.current.size === 1 && panStartRef.current;
    const movedDist = hadOne
      ? Math.hypot(e.clientX - panStartRef.current!.x, e.clientY - panStartRef.current!.y)
      : 999;

    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0) {
      if (movedDist < 5 && !(e.target as HTMLElement).closest('[data-table-node="true"]') && !(e.target as HTMLElement).closest('[data-canvas-control="true"]')) {
        onSelectTable(null);
      }
      panStartRef.current = null;
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 1) {
      const remaining = Array.from(pointersRef.current.values())[0];
      panStartRef.current = { x: remaining.x, y: remaining.y, vx: viewport.x, vy: viewport.y };
      pinchStartRef.current = null;
    }
  };

  const handleTablePointerDown = (e: React.PointerEvent<HTMLDivElement>, tbl: ParsedTable) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    containerRef.current?.setPointerCapture(e.pointerId);
    const pos = positions[tbl.key] ?? { x: 0, y: 0 };
    setDragTableState({
      key: tbl.key,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: pos.x,
      originY: pos.y,
      moved: false,
    });
  };

  const hasTables = Boolean(schema && schema.tables.length > 0);

  return (
    <div
      ref={containerRef}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handleCanvasPointerMove}
      onPointerUp={handleCanvasPointerUp}
      onPointerCancel={handleCanvasPointerUp}
      className={`relative w-full h-full overflow-hidden blueprint-grid select-none ${
        dragTableState?.moved ? 'cursor-grabbing' : 'cursor-grab active:cursor-grabbing'
      }`}
      style={{
        touchAction: 'none',
        backgroundPosition: `${viewport.x % 20}px ${viewport.y % 20}px`,
      }}
    >
      {/* Warning banner when showing last valid diagram due to syntax error */}
      {isStale && (
        <div
          data-canvas-control="true"
          className="absolute top-3 left-3 right-3 sm:right-auto z-20 flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#FFFBEB]/95 backdrop-blur-sm border border-[#FDE68A] text-[#92400E] shadow-sm animate-fade-in"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#B45309]" />
            <span className="text-[12.5px] font-medium truncate">
              Vista previa anterior ({errorCount} {errorCount === 1 ? 'error' : 'errores'} en código)
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenDiagnostics}
            className="text-[12px] font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ver asistente
          </button>
        </div>
      )}

      {/* Empty State */}
      {!hasTables ? (
        <div className="flex flex-col items-center justify-center h-full px-6 text-center pointer-events-none">
          <div className="w-12 h-12 rounded-xl bg-[#FFFFFF] border border-[#E2E8F0] flex items-center justify-center mb-3 shadow-xs">
            <Table2 className="w-6 h-6 text-[#64748B]" />
          </div>
          <h3 className="font-display text-[15px] font-semibold text-[#0F172A]">
            Tu lienzo está listo
          </h3>
          <p className="text-[13px] text-[#475569] mt-1 max-w-xs">
            Declara una tabla en DBML usando el editor para visualizar sus campos y relaciones en tiempo real.
          </p>
        </div>
      ) : (
        /* Transformed World Plane */
        <div
          className="absolute top-0 left-0 origin-top-left will-change-transform"
          style={{
            transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
          }}
        >
          {/* SVG Relationship Layer */}
          <svg
            width="4000"
            height="4000"
            className="overflow-visible pointer-events-none absolute top-0 left-0"
            style={{ overflow: 'visible' }}
          >
            {schema!.relations.map((rel, index) => {
              const src = tableMap.get(rel.source.tableKey);
              const tgt = tableMap.get(rel.target.tableKey);
              if (!src || !tgt) return null;
              const srcPos = positions[src.key] ?? { x: 0, y: 0 };
              const tgtPos = positions[tgt.key] ?? { x: 0, y: 0 };
              const geo = computeRelationGeometry(rel, src, tgt, srcPos, tgtPos, index);

              const isHighlighted = connectedRelIds.has(rel.id);
              const isDimmed = Boolean(selectedTableKey && !isHighlighted);
              const stroke = isHighlighted ? '#1D4ED8' : '#64748B';
              const strokeWidth = isHighlighted ? 2.2 : 1.5;

              return (
                <g key={rel.id} opacity={isDimmed ? 0.2 : 1} className="transition-opacity duration-150">
                  <path
                    d={geo.pathD}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                  />
                  <CrowsFootMarker
                    x={geo.startX}
                    y={geo.startY}
                    dir={geo.startDir}
                    relation={rel.source.relation}
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                  />
                  <CrowsFootMarker
                    x={geo.endX}
                    y={geo.endY}
                    dir={geo.endDir}
                    relation={rel.target.relation}
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                  />
                  <rect
                    x={geo.midX - 17}
                    y={geo.midY - 9}
                    width="34"
                    height="18"
                    rx="4"
                    fill="#FFFFFF"
                    stroke={isHighlighted ? '#93C5FD' : '#CBD5E1'}
                    strokeWidth="1"
                  />
                  <text
                    x={geo.midX}
                    y={geo.midY + 3.5}
                    textAnchor="middle"
                    className="font-mono-tabular"
                    fontSize="9.5"
                    fontWeight="600"
                    fill={isHighlighted ? '#1D4ED8' : '#334155'}
                  >
                    {rel.cardinalityLabel}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* HTML Table Cards Layer */}
          {schema!.tables.map((tbl) => {
            const pos = positions[tbl.key] ?? { x: 0, y: 0 };
            const isSelected = selectedTableKey === tbl.key;
            const isConnected = connectedTableKeys.has(tbl.key);
            const isDimmed = Boolean(selectedTableKey && !isConnected);
            const isDraggingThis = dragTableState?.key === tbl.key && dragTableState.moved;

            return (
              <div
                key={tbl.key}
                data-table-node="true"
                onPointerDown={(e) => handleTablePointerDown(e, tbl)}
                style={{
                  transform: `translate(${pos.x}px, ${pos.y}px)`,
                  width: TABLE_WIDTH,
                  minHeight: getTableHeight(tbl),
                  zIndex: isDraggingThis ? 30 : isSelected ? 20 : 10,
                }}
                className={`absolute top-0 left-0 rounded-lg bg-[#FFFFFF] border overflow-hidden transition-opacity duration-150 ${
                  isSelected
                    ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/15 shadow-md'
                    : isDraggingThis
                      ? 'border-[#94A3B8] shadow-lg'
                      : 'border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.06)] hover:border-[#94A3B8]'
                } ${isDimmed ? 'opacity-35' : 'opacity-100'}`}
              >
                {/* Table Header */}
                <div
                  style={{
                    height: TABLE_HEADER_HEIGHT,
                    backgroundColor: tbl.headerColor || (isSelected ? '#EFF6FF' : '#F1F5F9'),
                  }}
                  className="px-3 flex items-center justify-between gap-2 border-b border-[#E2E8F0] cursor-grab active:cursor-grabbing"
                >
                  <span
                    className={`font-display text-[13px] font-bold truncate ${
                      tbl.headerColor ? 'text-[#FFFFFF]' : isSelected ? 'text-[#1E40AF]' : 'text-[#0F172A]'
                    }`}
                  >
                    {tbl.name}
                  </span>
                  <span
                    className={`font-mono-tabular text-[11px] shrink-0 whitespace-nowrap ${
                      tbl.headerColor ? 'text-white/85' : 'text-[#64748B]'
                    }`}
                  >
                    {tbl.recordCount > 0
                      ? `${tbl.columns.length} · ${tbl.recordCount} reg.`
                      : tbl.columns.length}
                  </span>
                </div>

                {/* Columns */}
                <div className="divide-y divide-[#F1F5F9] py-[2px]">
                  {tbl.columns.length === 0 ? (
                    <div
                      className="px-3 flex items-center text-[12px] text-[#94A3B8] italic"
                      style={{ height: TABLE_ROW_HEIGHT }}
                    >
                      Sin columnas
                    </div>
                  ) : (
                    tbl.columns.map((col) => (
                      <div
                        key={col.name}
                        className="px-3 flex items-center justify-between gap-2 text-[12px]"
                        style={{ height: TABLE_ROW_HEIGHT }}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {col.pk && (
                            <span className="font-mono text-[9.5px] font-semibold text-[#1D4ED8] shrink-0">
                              PK
                            </span>
                          )}
                          {col.isFk && (
                            <span className="font-mono text-[9.5px] font-semibold text-[#0F766E] shrink-0">
                              FK
                            </span>
                          )}
                          {col.unique && !col.pk && (
                            <span className="font-mono text-[9.5px] font-semibold text-[#B45309] shrink-0">
                              UQ
                            </span>
                          )}
                          <span
                            className={`truncate ${
                              col.pk ? 'font-semibold text-[#0F172A]' : 'text-[#1E293B]'
                            }`}
                          >
                            {col.name}
                          </span>
                        </div>
                        <span
                          className={`font-mono text-[10.5px] shrink-0 truncate max-w-[92px] ${
                            col.isEnumType ? 'text-[#7C3AED]' : 'text-[#64748B]'
                          }`}
                        >
                          {col.type}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bottom Floating Canvas Controls */}
      <div
        data-canvas-control="true"
        className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-0.5 p-1 rounded-xl bg-[#FFFFFF]/95 backdrop-blur-md border border-[#E2E8F0] shadow-sm"
      >
        <button
          type="button"
          onClick={() => zoomAtCenter(0.84)}
          aria-label="Alejar zoom"
          className="min-w-[38px] min-h-[38px] lg:min-w-[32px] lg:min-h-[32px] flex items-center justify-center rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
        >
          <Minus className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={fitToView}
          aria-label="Restablecer zoom y ajustar vista"
          className="min-h-[38px] lg:min-h-[32px] px-2 font-mono-tabular text-[12px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {Math.round(viewport.zoom * 100)}%
        </button>

        <button
          type="button"
          onClick={() => zoomAtCenter(1.19)}
          aria-label="Acercar zoom"
          className="min-w-[38px] min-h-[38px] lg:min-w-[32px] lg:min-h-[32px] flex items-center justify-center rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-[#E2E8F0] mx-1" aria-hidden="true" />

        <button
          type="button"
          onClick={fitToView}
          title="Ajustar diagrama a la pantalla"
          aria-label="Ajustar vista"
          className="min-w-[38px] min-h-[38px] lg:min-w-[32px] lg:min-h-[32px] flex items-center justify-center rounded-lg text-[#475569] hover:text-[#1D4ED8] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onAutoLayout}
          title="Auto-organizar tablas"
          aria-label="Auto-organizar tablas"
          className="min-h-[38px] lg:min-h-[32px] px-2.5 flex items-center gap-1.5 rounded-lg text-[#475569] hover:text-[#1D4ED8] hover:bg-[#EFF6FF] text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Organizar</span>
        </button>

        {schema && schema.records.length > 0 && onOpenRecords && (
          <>
            <div className="w-px h-5 bg-[#E2E8F0] mx-0.5" aria-hidden="true" />
            <button
              type="button"
              onClick={onOpenRecords}
              title="Ver datos (Records)"
              aria-label="Ver datos de tablas"
              className="min-h-[38px] lg:min-h-[32px] px-2.5 flex items-center gap-1.5 rounded-lg text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5" />
              <span>Datos</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};

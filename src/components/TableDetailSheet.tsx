import React, { useState } from 'react';
import { Code2, Database, Link2, Maximize2, X } from 'lucide-react';
import type { ParsedSchema, ParsedTable } from '../types/dbml';

interface TableDetailSheetProps {
  table: ParsedTable | null;
  schema: ParsedSchema | null;
  onClose: () => void;
  onJumpToCode: (line: number) => void;
  onSelectTable: (tableKey: string) => void;
  onOpenFullRecords?: (tableKey: string) => void;
}

export const TableDetailSheet: React.FC<TableDetailSheetProps> = ({
  table,
  schema,
  onClose,
  onJumpToCode,
  onSelectTable,
  onOpenFullRecords,
}) => {
  const [tab, setTab] = useState<'schema' | 'data'>('schema');

  if (!table || !schema) return null;

  const related = schema.relations.filter(
    (r) => r.source.tableKey === table.key || r.target.tableKey === table.key,
  );

  const usedEnums = schema.enums.filter((en) =>
    table.columns.some((c) => c.type === en.name || c.type === en.key),
  );

  const tableRecordSets = schema.records.filter((rec) => rec.tableKey === table.key);
  const firstRecordSet = tableRecordSets[0] ?? null;
  const totalRows = tableRecordSets.reduce((sum, r) => sum + r.rows.length, 0);
  const activeTab = totalRows > 0 ? tab : 'schema';

  const inner = (
    <div className="flex flex-col h-full max-h-[72dvh] lg:max-h-[480px]">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-[#E2E8F0] shrink-0">
        <div className="min-w-0">
          <h3 className="font-display text-[15px] font-bold text-[#0F172A] truncate">
            {table.name}
          </h3>
          <p className="text-[12px] text-[#64748B] font-mono-tabular mt-0.5">
            {table.columns.length} {table.columns.length === 1 ? 'col.' : 'cols.'}
            {' · '}
            {related.length} rel.
            {totalRows > 0 ? ` · ${totalRows} reg.` : ''}
            {table.line ? ` · Ln ${table.line}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar detalle de tabla"
          className="min-w-[38px] min-h-[38px] lg:min-w-[30px] lg:min-h-[30px] flex items-center justify-center rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Segmented tabs when Records exist */}
      {totalRows > 0 && (
        <div className="px-4 pt-2.5 pb-1 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F1F5F9]">
            <button
              type="button"
              onClick={() => setTab('schema')}
              className={`min-h-[32px] rounded-md text-[12px] font-medium transition-colors cursor-pointer ${
                activeTab === 'schema'
                  ? 'bg-[#FFFFFF] text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Esquema
            </button>
            <button
              type="button"
              onClick={() => setTab('data')}
              className={`min-h-[32px] rounded-md text-[12px] font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'data'
                  ? 'bg-[#FFFFFF] text-[#1D4ED8] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Database className="w-3 h-3" />
              <span>Datos ({totalRows})</span>
            </button>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto slim-scroll px-4 py-3 space-y-4">
        {activeTab === 'data' && firstRecordSet ? (
          <div className="space-y-3">
            <div className="border border-[#E2E8F0] rounded-lg overflow-x-auto slim-scroll">
              <table className="w-full border-collapse text-left">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                  <tr>
                    {firstRecordSet.columns.map((col) => (
                      <th
                        key={col}
                        className="py-1.5 px-2.5 text-[11px] font-mono font-semibold text-[#0F172A] whitespace-nowrap border-r border-[#F1F5F9] last:border-r-0"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {tableRecordSets.flatMap((set) =>
                    set.rows.slice(0, 8).map((row, rIdx) => (
                      <tr key={`${set.id}-${rIdx}`}>
                        {set.columns.map((col, cIdx) => {
                          const cell = row[cIdx];
                          const isNull = !cell || cell.value === null;
                          const text = isNull ? 'null' : String(cell.value);
                          return (
                            <td
                              key={col}
                              className={`py-1.5 px-2.5 text-[11px] font-mono whitespace-nowrap max-w-[140px] truncate border-r border-[#F1F5F9] last:border-r-0 ${
                                isNull ? 'text-[#94A3B8] italic' : 'text-[#1E293B]'
                              }`}
                            >
                              {text}
                            </td>
                          );
                        })}
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>

            {onOpenFullRecords && (
              <button
                type="button"
                onClick={() => onOpenFullRecords(table.key)}
                className="w-full min-h-[38px] px-3 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] hover:border-[#1D4ED8]/40 hover:text-[#1D4ED8] hover:bg-[#EFF6FF] text-[12.5px] font-medium text-[#0F172A] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Abrir vista completa de datos</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {table.note && (
              <p className="text-[13px] text-[#475569] leading-relaxed">{table.note}</p>
            )}

            {/* Columns */}
            <div>
              <h4 className="text-[12px] font-semibold text-[#64748B] mb-2">Columnas</h4>
              <div className="divide-y divide-[#F1F5F9] border-t border-b border-[#F1F5F9]">
                {table.columns.map((col) => {
                  const constraints: string[] = [];
                  if (col.pk) constraints.push(col.compositePk ? 'PK*' : 'PK');
                  if (col.isFk) constraints.push('FK');
                  if (col.unique) constraints.push('UNIQUE');
                  if (col.notNull) constraints.push('NOT NULL');
                  if (col.increment) constraints.push('AUTO');

                  return (
                    <div key={col.name} className="py-2 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="text-[13px] font-medium text-[#0F172A] truncate">
                            {col.name}
                          </span>
                          {constraints.length > 0 && (
                            <span className="font-mono text-[10px] text-[#475569] shrink-0">
                              {constraints.join(' · ')}
                            </span>
                          )}
                        </div>
                        {(col.defaultValue || col.note) && (
                          <p className="text-[11.5px] text-[#64748B] mt-0.5 truncate">
                            {col.defaultValue ? `default: ${col.defaultValue}` : ''}
                            {col.defaultValue && col.note ? ' · ' : ''}
                            {col.note ?? ''}
                          </p>
                        )}
                      </div>
                      <span
                        className={`font-mono text-[11.5px] shrink-0 ${
                          col.isEnumType ? 'text-[#7C3AED]' : 'text-[#475569]'
                        }`}
                      >
                        {col.type}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Indexes */}
            {table.indexes.length > 0 && (
              <div>
                <h4 className="text-[12px] font-semibold text-[#64748B] mb-2">Índices</h4>
                <div className="space-y-1.5">
                  {table.indexes.map((idx, i) => (
                    <div key={`${idx.name ?? 'idx'}-${i}`} className="text-[12px]">
                      <span className="font-mono text-[#0F172A]">
                        ({idx.columns.join(', ')})
                      </span>
                      <span className="text-[#64748B] font-mono text-[11px]">
                        {idx.pk ? ' · PK' : idx.unique ? ' · UNIQUE' : ''}
                        {idx.name ? ` · ${idx.name}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Used Enums */}
            {usedEnums.length > 0 && (
              <div>
                <h4 className="text-[12px] font-semibold text-[#64748B] mb-2">Enums utilizados</h4>
                <div className="space-y-1.5">
                  {usedEnums.map((en) => (
                    <div key={en.key} className="text-[12.5px]">
                      <span className="font-mono font-medium text-[#7C3AED]">{en.name}</span>
                      <span className="text-[#64748B] font-mono text-[11.5px]">
                        {' · '}
                        {en.values.map((v) => v.name).join(', ')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Relations */}
            {related.length > 0 && (
              <div>
                <h4 className="text-[12px] font-semibold text-[#64748B] mb-2">Relaciones</h4>
                <div className="space-y-1.5">
                  {related.map((rel) => {
                    const isSource = rel.source.tableKey === table.key;
                    const otherKey = isSource ? rel.target.tableKey : rel.source.tableKey;
                    const otherName = isSource ? rel.target.tableName : rel.source.tableName;
                    const ownField = (isSource ? rel.source.fieldNames : rel.target.fieldNames).join(', ');
                    const otherField = (isSource ? rel.target.fieldNames : rel.source.fieldNames).join(', ');

                    return (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => onSelectTable(otherKey)}
                        className="w-full min-h-[40px] px-2.5 py-2 flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] hover:border-[#1D4ED8]/40 hover:bg-[#EFF6FF] transition-colors text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Link2 className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                          <span className="font-mono text-[11.5px] text-[#0F172A] truncate">
                            {ownField} → {otherName}.{otherField}
                          </span>
                        </div>
                        <span className="font-mono-tabular text-[11px] font-semibold text-[#1D4ED8] shrink-0">
                          {rel.cardinalityLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Footer CTA */}
      <div className="px-4 py-3 border-t border-[#E2E8F0] shrink-0 bg-[#F8FAFC]">
        <button
          type="button"
          onClick={() =>
            onJumpToCode(
              activeTab === 'data' && firstRecordSet?.line
                ? firstRecordSet.line
                : (table.line ?? 1),
            )
          }
          className="w-full min-h-[42px] lg:min-h-[36px] px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Code2 className="w-4 h-4" />
          <span>
            {activeTab === 'data' ? 'Editar bloque Records' : 'Editar en código DBML'}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Bottom Sheet */}
      <div className="lg:hidden fixed inset-0 z-40 flex items-end justify-center pointer-events-auto">
        <div
          className="absolute inset-0 bg-[#0F172A]/25 animate-fade-in"
          onClick={onClose}
        />
        <div
          role="dialog"
          aria-label={`Detalle de tabla ${table.name}`}
          className="relative z-10 w-full max-w-lg bg-[#FFFFFF] rounded-t-2xl border-t border-[#E2E8F0] shadow-xl pb-safe animate-sheet-up overflow-hidden"
        >
          <div className="w-10 h-1 rounded-full bg-[#CBD5E1] mx-auto mt-2.5 mb-0.5" />
          {inner}
        </div>
      </div>

      {/* Desktop Floating Card inside Canvas */}
      <aside
        aria-label={`Detalle de tabla ${table.name}`}
        className="hidden lg:flex flex-col absolute top-3 right-3 z-30 w-[312px] bg-[#FFFFFF] rounded-xl border border-[#CBD5E1] shadow-lg overflow-hidden animate-fade-in"
      >
        {inner}
      </aside>
    </>
  );
};

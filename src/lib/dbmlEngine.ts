import { Parser, exporter } from '@dbml/core';
import type {
  DiagnosticItem,
  ParseResult,
  ParsedColumn,
  ParsedEnum,
  ParsedGroup,
  ParsedIndex,
  ParsedRecordCell,
  ParsedRecordSet,
  ParsedRelation,
  ParsedSchema,
  ParsedTable,
  RelationSymbol,
  SqlDialect,
} from '../types/dbml';

const DEFAULT_SCHEMA_NAME = 'public';

function tableKeyOf(schemaName: string | undefined, name: string): string {
  const s = schemaName || DEFAULT_SCHEMA_NAME;
  return s === DEFAULT_SCHEMA_NAME ? name : `${s}.${name}`;
}

function findLineInCode(lines: string[], pattern: RegExp): number | undefined {
  for (let i = 0; i < lines.length; i++) {
    if (pattern.test(lines[i])) {
      return i + 1;
    }
  }
  return undefined;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function formatDefaultValue(dbdefault: unknown): string | undefined {
  if (!dbdefault) return undefined;
  if (typeof dbdefault === 'string') return dbdefault;
  if (typeof dbdefault === 'object' && dbdefault !== null && 'value' in dbdefault) {
    const d = dbdefault as { value: unknown; type?: string };
    if (d.value === null || d.value === undefined) return undefined;
    if (d.type === 'expression') return `\`${String(d.value)}\``;
    if (d.type === 'string') return `'${String(d.value)}'`;
    return String(d.value);
  }
  return undefined;
}

function normalizeRelationSymbol(raw: unknown): RelationSymbol {
  if (raw === '0..1') return '0..1';
  if (raw === '0..*') return '0..*';
  if (raw === '1..*') return '1..*';
  if (raw === '1' || raw === 1) return '1';
  if (raw === '*' || raw === 'many') return '*';
  return '';
}

export function isManyRelation(rel: RelationSymbol): boolean {
  return rel === '*' || rel === '0..*' || rel === '1..*';
}

export function isOneRelation(rel: RelationSymbol): boolean {
  return rel === '1' || rel === '0..1';
}

function getCardinalityLabel(src: RelationSymbol, tgt: RelationSymbol): '1:1' | '1:N' | 'N:1' | 'N:M' {
  const srcMany = isManyRelation(src);
  const tgtMany = isManyRelation(tgt);
  if (srcMany && tgtMany) return 'N:M';
  if (srcMany && !tgtMany) return 'N:1';
  if (!srcMany && tgtMany) return '1:N';
  if (isOneRelation(src) && isOneRelation(tgt)) return '1:1';
  return '1:N';
}

interface TranslatedError {
  title: string;
  explanation: string;
  suggestion: string;
  example?: string;
}

function translateDbmlError(rawMessage: string, codeLine?: string): TranslatedError {
  const msg = rawMessage.trim();
  const lower = msg.toLowerCase();

  if (
    lower.includes("closing brace '}'") ||
    lower.includes("expected '}'") ||
    lower.includes('expected }') ||
    (lower.includes('unexpected end') && lower.includes('}'))
  ) {
    return {
      title: 'Falta llave de cierre "}"',
      explanation: 'Se abrió un bloque Table, Enum o TableGroup pero no se cerró correctamente antes del final.',
      suggestion: 'Agrega una llave de cierre "}" al final del bloque correspondiente.',
      example: `Table usuarios {\n  id integer [pk]\n}`,
    };
  }

  if (
    lower.includes("opening brace '{'") ||
    lower.includes("expected '{'") ||
    lower.includes('expected {')
  ) {
    return {
      title: 'Falta llave de apertura "{"',
      explanation: 'La declaración de la tabla, enum o referencia necesita abrir un bloque con "{" (o dos puntos ":" en Ref).',
      suggestion: 'Añade "{" justo después del nombre del elemento.',
      example: `Table productos {\n  id integer [pk]\n}`,
    };
  }

  if (
    lower.includes("closing bracket ']'") ||
    lower.includes("expected ']'") ||
    lower.includes('expected ]')
  ) {
    return {
      title: 'Falta corchete de cierre "]"',
      explanation: 'Abriste un bloque de atributos de columna con "[" pero falta cerrarlo.',
      suggestion: 'Cierra la lista de atributos con "]" al final de la columna.',
      example: `correo varchar(150) [not null, unique]`,
    };
  }

  if (
    lower.includes('column must have a type') ||
    lower.includes('expected a type') ||
    lower.includes('column type') ||
    (lower.includes('type') && lower.includes('expected'))
  ) {
    return {
      title: 'Tipo de dato faltante o inválido',
      explanation: 'Cada columna dentro de una tabla debe indicar un nombre seguido de su tipo de dato.',
      suggestion: 'Define el tipo (por ejemplo: integer, varchar(120), text, decimal(10,2), boolean o timestamp).',
      example: `nombre varchar(120) [not null]`,
    };
  }

  if (
    (lower.includes('column') && lower.includes('does not exist')) ||
    lower.includes("can't find column") ||
    (lower.includes('field') && lower.includes('exist'))
  ) {
    const match = msg.match(/column\s+'([^']+)'/i);
    const colName = match ? match[1] : 'la columna';
    return {
      title: `Columna inexistente: "${colName}"`,
      explanation: `La referencia apunta a "${colName}", pero esa columna no existe dentro de la tabla indicada.`,
      suggestion: 'Comprueba el nombre exacto de la columna en la tabla origen y en la tabla destino.',
      example: `Ref: pedidos.cliente_id > clientes.id`,
    };
  }

  if (
    (lower.includes('table') && lower.includes('does not exist')) ||
    lower.includes("can't find table") ||
    (lower.includes('table') && lower.includes('not found'))
  ) {
    const match = msg.match(/table\s+'([^']+)'/i) || msg.match(/['"`]?([a-zA-Z0-9_.]+)['"`]?/);
    const hintName = match ? match[1] : 'la tabla';
    return {
      title: `Tabla no encontrada: "${hintName}"`,
      explanation: `Una referencia intenta apuntar a "${hintName}", pero esa tabla no está declarada en el código DBML.`,
      suggestion: 'Revisa que el nombre esté escrito exactamente igual o declara primero la tabla.',
      example: `Ref: pedidos.cliente_id > clientes.id`,
    };
  }

  if (lower.includes('two endpoints are the same') || lower.includes('same column')) {
    return {
      title: 'Referencia duplicada sobre la misma columna',
      explanation: 'Una relación conecta exactamente el mismo campo consigo mismo.',
      suggestion: 'Apunta el otro extremo a una tabla diferente o a una columna distinta (por ejemplo, empleado.jefe_id > empleado.id).',
      example: `Ref: empleados.jefe_id > empleados.id`,
    };
  }

  if (lower.includes('duplicate') || lower.includes('already exists') || lower.includes('existed')) {
    const match = msg.match(/duplicate\s+(\w+)\s+'([^']+)'/i);
    const label = match ? `${match[1] === 'column' ? 'Columna' : 'Elemento'} duplicado: "${match[2]}"` : 'Elemento duplicado';
    return {
      title: label,
      explanation: 'Ya existe otra tabla, columna o enum con el mismo nombre dentro de este alcance.',
      suggestion: 'Renombra o elimina la declaración duplicada para mantener nombres únicos.',
    };
  }

  if (
    lower.includes('binary relationship') ||
    lower.includes('relationship') ||
    lower.includes('cardinality') ||
    lower.includes('endpoint') ||
    (lower.includes('ref') && lower.includes('must'))
  ) {
    return {
      title: 'Sintaxis de relación inválida',
      explanation: 'La línea `Ref:` no sigue el formato esperado de origen, operador de cardinalidad y destino.',
      suggestion: 'Usa ">" (muchos a uno), "<" (uno a muchos), "-" (uno a uno) o "<>" (muchos a muchos).',
      example: `Ref: detalle.pedido_id > pedidos.id`,
    };
  }

  if (lower.includes('expect an identifier')) {
    return {
      title: 'Se esperaba un nombre o atributo válido',
      explanation: codeLine
        ? `Falta un identificador válido o un cierre cerca de "${codeLine.trim()}".`
        : 'El compilador encontró un símbolo donde esperaba un nombre de tabla, columna o atributo.',
      suggestion: 'Revisa corchetes "[...]", llaves "{...}" o palabras reservadas incompletas en esta línea.',
    };
  }

  if (lower.includes('unexpected token') || lower.includes('unexpected')) {
    const tokenMatch = msg.match(/unexpected(?:\s+token)?\s+['"`]?([^'"`\s]+)['"`]?/i);
    const token = tokenMatch ? tokenMatch[1] : undefined;
    return {
      title: token ? `Símbolo inesperado: "${token}"` : 'Error de sintaxis en DBML',
      explanation: codeLine
        ? `No se pudo interpretar el contenido cerca de "${codeLine.trim()}".`
        : 'Se encontró un carácter o palabra clave fuera de lugar según las reglas de DBML.',
      suggestion: 'Verifica llaves, comillas simples, operadores de relación (> / < / - / <>) o corchetes "[...]".',
      example: `Table ejemplo {\n  id integer [pk, increment]\n}`,
    };
  }

  if (lower.includes('string') || lower.includes("expected '''") || lower.includes('unterminated')) {
    return {
      title: 'Texto o comilla sin cerrar',
      explanation: 'Una cadena de texto (por ejemplo, dentro de una nota o valor por defecto) no tiene su comilla de cierre.',
      suggestion: 'Cierra el texto con la misma comilla simple (\') o doble (") que abriste.',
      example: `note: 'Descripción de la columna'`,
    };
  }

  if (lower.includes('enum')) {
    return {
      title: 'Error en definición de Enum',
      explanation: 'La estructura del bloque Enum no cumple con la sintaxis DBML esperada.',
      suggestion: 'Coloca cada valor permitido en una línea distinta dentro de las llaves.',
      example: `Enum estado {\n  activo\n  pausado\n}`,
    };
  }

  return {
    title: 'Error de sintaxis DBML',
    explanation: `El compilador reportó: ${msg}`,
    suggestion: 'Revisa la línea señalada y confirma que los bloques Table, Enum y Ref estén bien formados.',
  };
}

function extractDiagnostics(err: unknown, code: string): DiagnosticItem[] {
  const lines = code.split('\n');
  const results: DiagnosticItem[] = [];

  if (err && typeof err === 'object' && 'diags' in err && Array.isArray((err as { diags: unknown[] }).diags)) {
    const diags = (err as { diags: Array<Record<string, unknown>> }).diags;
    diags.forEach((d, idx) => {
      const rawMessage = String(d.message ?? 'Error de sintaxis desconocido');
      const loc = d.location as
        | { start?: { line?: number; column?: number }; end?: { line?: number; column?: number } }
        | undefined;
      const line = Math.max(1, loc?.start?.line ?? 1);
      const column = Math.max(1, loc?.start?.column ?? 1);
      const endLine = loc?.end?.line;
      const endColumn = loc?.end?.column;
      const codeLine = lines[line - 1];
      const translated = translateDbmlError(rawMessage, codeLine);

      results.push({
        id: `diag-${idx}-${line}-${column}`,
        severity: d.type === 'warning' ? 'warning' : 'error',
        line,
        column,
        endLine,
        endColumn,
        rawMessage,
        ...translated,
      });
    });
  }

  if (results.length === 0) {
    const fallbackMessage = err instanceof Error ? err.message : String(err ?? 'Error al analizar DBML');
    const lineMatch = fallbackMessage.match(/line\s+(\d+)/i);
    const colMatch = fallbackMessage.match(/col(?:umn)?\s+(\d+)/i);
    const line = lineMatch ? Math.max(1, Number(lineMatch[1])) : 1;
    const column = colMatch ? Math.max(1, Number(colMatch[1])) : 1;
    const translated = translateDbmlError(fallbackMessage, lines[line - 1]);

    results.push({
      id: `diag-fallback-${line}-${column}`,
      severity: 'error',
      line,
      column,
      rawMessage: fallbackMessage,
      ...translated,
    });
  }

  // Deduplicate identical line + message entries
  const seen = new Set<string>();
  return results.filter((item) => {
    const k = `${item.line}:${item.column}:${item.title}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function computeSoftWarnings(schema: ParsedSchema): DiagnosticItem[] {
  const warnings: DiagnosticItem[] = [];

  for (const table of schema.tables) {
    const hasPk = table.columns.some((c) => c.pk);
    if (!hasPk && table.columns.length > 0) {
      warnings.push({
        id: `warn-pk-${table.key}`,
        severity: 'warning',
        line: table.line ?? 1,
        column: 1,
        rawMessage: `Table ${table.name} has no primary key`,
        title: `La tabla "${table.name}" no tiene clave primaria`,
        explanation: 'Definir una clave primaria [pk] ayuda a identificar cada registro de forma única y facilita relaciones consistentes.',
        suggestion: 'Marca el identificador principal con [pk] o [pk, increment].',
        example: `id integer [pk, increment]`,
      });
    }
  }

  for (const en of schema.enums) {
    const isUsed = schema.tables.some((t) => t.columns.some((c) => c.type === en.name || c.type === en.key));
    if (!isUsed) {
      warnings.push({
        id: `warn-enum-${en.key}`,
        severity: 'warning',
        line: en.line ?? 1,
        column: 1,
        rawMessage: `Enum ${en.name} is not referenced`,
        title: `El enum "${en.name}" no se usa en ninguna tabla`,
        explanation: 'Este tipo enumerado está declarado correctamente, pero todavía no se asignó a ninguna columna.',
        suggestion: `Úsalo como tipo en una columna o elimínalo si ya no lo necesitas.`,
        example: `estado ${en.name} [not null]`,
      });
    }
  }

  return warnings;
}

export function parseDbml(code: string): ParseResult {
  const trimmed = code.trim();
  if (!trimmed) {
    return {
      schema: { tables: [], enums: [], relations: [], groups: [], records: [] },
      diagnostics: [],
      hasErrors: false,
    };
  }

  const lines = code.split('\n');

  try {
    const db = Parser.parse(code, 'dbmlv2');

    const tables: ParsedTable[] = [];
    const enums: ParsedEnum[] = [];
    const relations: ParsedRelation[] = [];
    const groups: ParsedGroup[] = [];
    const records: ParsedRecordSet[] = [];
    const enumNames = new Set<string>();

    // First collect enums
    for (const schema of db.schemas ?? []) {
      const schemaName = schema.name || DEFAULT_SCHEMA_NAME;
      for (const en of schema.enums ?? []) {
        const key = tableKeyOf(schemaName, en.name);
        enumNames.add(en.name);
        enumNames.add(key);
        const tokenLine = (en as unknown as { token?: { start?: { line?: number } } }).token?.start?.line;
        enums.push({
          key,
          name: en.name,
          schemaName,
          values: (en.values ?? []).map((v) => ({
            name: v.name,
            note: v.note ? String(v.note) : undefined,
          })),
          note: en.note ? String(en.note) : undefined,
          line: tokenLine ?? findLineInCode(lines, new RegExp(`^\\s*enum\\s+["'\`]?${escapeRegExp(en.name)}["'\`]?\\b`, 'i')),
        });
      }
    }

    // Collect relations first so we can flag FK columns
    const fkLookup = new Set<string>();
    for (const schema of db.schemas ?? []) {
      for (const ref of schema.refs ?? []) {
        const endpoints = ref.endpoints ?? [];
        if (endpoints.length < 2) continue;
        const ep0 = endpoints[0];
        const ep1 = endpoints[1];

        const srcKey = tableKeyOf(ep0.schemaName || schema.name, ep0.tableName);
        const tgtKey = tableKeyOf(ep1.schemaName || schema.name, ep1.tableName);
        const rel0 = normalizeRelationSymbol(ep0.relation);
        const rel1 = normalizeRelationSymbol(ep1.relation);

        const srcFields = (ep0.fieldNames ?? []).map(String);
        const tgtFields = (ep1.fieldNames ?? []).map(String);

        const srcMany = isManyRelation(rel0);
        const tgtMany = isManyRelation(rel1);
        if (srcMany || (isOneRelation(rel0) && isOneRelation(rel1) && srcFields.some((f) => f.endsWith('_id')))) {
          srcFields.forEach((f) => fkLookup.add(`${srcKey}.${f}`));
        }
        if (tgtMany || (isOneRelation(rel0) && isOneRelation(rel1) && tgtFields.some((f) => f.endsWith('_id')))) {
          tgtFields.forEach((f) => fkLookup.add(`${tgtKey}.${f}`));
        }

        const tokenLine = (ref as unknown as { token?: { start?: { line?: number } } }).token?.start?.line;
        relations.push({
          id: `rel-${relations.length}-${srcKey}-${tgtKey}`,
          name: ref.name || undefined,
          source: {
            tableKey: srcKey,
            tableName: ep0.tableName,
            schemaName: ep0.schemaName || schema.name || DEFAULT_SCHEMA_NAME,
            fieldNames: srcFields,
            relation: rel0,
          },
          target: {
            tableKey: tgtKey,
            tableName: ep1.tableName,
            schemaName: ep1.schemaName || schema.name || DEFAULT_SCHEMA_NAME,
            fieldNames: tgtFields,
            relation: rel1,
          },
          cardinalityLabel: getCardinalityLabel(rel0, rel1),
          onDelete: ref.onDelete ? String(ref.onDelete) : undefined,
          onUpdate: ref.onUpdate ? String(ref.onUpdate) : undefined,
          line:
            tokenLine ??
            findLineInCode(
              lines,
              new RegExp(`ref.*${escapeRegExp(ep0.tableName)}.*${escapeRegExp(ep1.tableName)}`, 'i'),
            ),
        });
      }
    }

    // Collect Records blocks (dbdiagram data syntax)
    const recordCountMap = new Map<string, number>();
    for (let rIdx = 0; rIdx < (db.records ?? []).length; rIdx++) {
      const rec = db.records[rIdx];
      const recSchema = rec.schemaName || DEFAULT_SCHEMA_NAME;
      const recKey = tableKeyOf(recSchema, rec.tableName);
      const tokenLine = (rec as unknown as { token?: { start?: { line?: number } } }).token?.start?.line;

      const rows: ParsedRecordCell[][] = (rec.values ?? []).map((row) =>
        (row ?? []).map((cell) => {
          const val = cell?.value;
          const normalizedVal: string | number | boolean | null =
            val === null || val === undefined
              ? null
              : typeof val === 'boolean' || typeof val === 'number'
                ? val
                : String(val);
          return {
            value: normalizedVal,
            type: String(cell?.type ?? 'string'),
          };
        }),
      );

      records.push({
        id: `rec-${rIdx}-${recKey}`,
        tableKey: recKey,
        tableName: rec.tableName,
        schemaName: recSchema,
        columns: (rec.columns ?? []).map(String),
        rows,
        line:
          tokenLine ??
          findLineInCode(
            lines,
            new RegExp(`^\\s*records\\s+["'\`]?${escapeRegExp(rec.tableName)}["'\`]?\\b`, 'i'),
          ),
      });

      recordCountMap.set(recKey, (recordCountMap.get(recKey) ?? 0) + rows.length);
    }

    // Collect tables, columns & indexes (including composite PKs)
    for (const schema of db.schemas ?? []) {
      const schemaName = schema.name || DEFAULT_SCHEMA_NAME;
      for (const tbl of schema.tables ?? []) {
        const key = tableKeyOf(schemaName, tbl.name);
        const tokenLine = (tbl as unknown as { token?: { start?: { line?: number } } }).token?.start?.line;
        const tableLine =
          tokenLine ?? findLineInCode(lines, new RegExp(`^\\s*table\\s+["'\`]?${escapeRegExp(tbl.name)}["'\`]?\\b`, 'i'));

        const compositePkCols = new Set<string>();
        const parsedIndexes: ParsedIndex[] = (tbl.indexes ?? []).map((idx) => {
          const colNames = (idx.columns ?? [])
            .map((c) => String(c.value ?? ''))
            .filter(Boolean);
          const isPk = Boolean(idx.pk);
          if (isPk) {
            colNames.forEach((cn) => compositePkCols.add(cn));
          }
          return {
            name: idx.name || undefined,
            columns: colNames,
            pk: isPk,
            unique: Boolean(idx.unique),
            type: idx.type ? String(idx.type) : undefined,
          };
        });

        const columns: ParsedColumn[] = (tbl.fields ?? []).map((f) => {
          const typeName =
            typeof f.type === 'object' && f.type !== null && 'type_name' in f.type
              ? String((f.type as { type_name: unknown }).type_name)
              : String(f.type ?? 'any');
          const colTokenLine = (f as unknown as { token?: { start?: { line?: number } } }).token?.start?.line;
          const isCompositePk = compositePkCols.has(f.name);
          return {
            name: f.name,
            type: typeName,
            pk: Boolean(f.pk) || isCompositePk,
            compositePk: isCompositePk && !f.pk ? true : undefined,
            unique: Boolean(f.unique),
            notNull: Boolean(f.not_null),
            increment: Boolean(f.increment),
            isFk: fkLookup.has(`${key}.${f.name}`),
            isEnumType: enumNames.has(typeName),
            defaultValue: formatDefaultValue(f.dbdefault),
            note: f.note ? String(f.note) : undefined,
            line: colTokenLine,
          };
        });

        const rawColor = (tbl as unknown as { headerColor?: string }).headerColor;

        tables.push({
          key,
          name: tbl.name,
          schemaName,
          alias: tbl.alias || undefined,
          note: tbl.note ? String(tbl.note) : undefined,
          headerColor: typeof rawColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(rawColor) ? rawColor : undefined,
          columns,
          indexes: parsedIndexes,
          recordCount: recordCountMap.get(key) ?? 0,
          line: tableLine,
        });
      }

      // Collect TableGroups
      for (const grp of schema.tableGroups ?? []) {
        groups.push({
          name: grp.name,
          tableKeys: (grp.tables ?? []).map((t) => tableKeyOf(t.schema?.name || schemaName, t.name)),
          color: (grp as unknown as { color?: string }).color,
        });
      }
    }

    const parsedSchema: ParsedSchema = { tables, enums, relations, groups, records };
    const warnings = computeSoftWarnings(parsedSchema);

    return {
      schema: parsedSchema,
      diagnostics: warnings,
      hasErrors: false,
    };
  } catch (err) {
    return {
      schema: null,
      diagnostics: extractDiagnostics(err, code),
      hasErrors: true,
    };
  }
}

export function exportToSql(code: string, dialect: SqlDialect): { sql: string; error?: string } {
  try {
    const sql = exporter.export(code, dialect);
    return { sql };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'No se pudo generar el código SQL.';
    return { sql: '', error: message };
  }
}

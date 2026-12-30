export type MobileTab = 'editor' | 'diagram' | 'projects';

export type SqlDialect = 'postgres' | 'mysql' | 'mssql' | 'oracle';

export type RelationSymbol = '1' | '0..1' | '*' | '0..*' | '1..*' | '';

export interface NodePosition {
  x: number;
  y: number;
}

export interface ParsedColumn {
  name: string;
  type: string;
  pk: boolean;
  compositePk?: boolean;
  unique: boolean;
  notNull: boolean;
  increment: boolean;
  isFk: boolean;
  isEnumType: boolean;
  defaultValue?: string;
  note?: string;
  line?: number;
}

export interface ParsedIndex {
  name?: string;
  columns: string[];
  pk: boolean;
  unique: boolean;
  type?: string;
}

export interface ParsedTable {
  key: string; // schema.name or name
  name: string;
  schemaName: string;
  alias?: string;
  note?: string;
  headerColor?: string;
  columns: ParsedColumn[];
  indexes: ParsedIndex[];
  recordCount: number;
  line?: number;
}

export interface ParsedEnumValue {
  name: string;
  note?: string;
}

export interface ParsedEnum {
  key: string;
  name: string;
  schemaName: string;
  values: ParsedEnumValue[];
  note?: string;
  line?: number;
}

export interface ParsedRecordCell {
  value: string | number | boolean | null;
  type: string;
}

export interface ParsedRecordSet {
  id: string;
  tableKey: string;
  tableName: string;
  schemaName: string;
  columns: string[];
  rows: ParsedRecordCell[][];
  line?: number;
}

export interface ParsedRelationEndpoint {
  tableKey: string;
  tableName: string;
  schemaName: string;
  fieldNames: string[];
  relation: RelationSymbol;
}

export interface ParsedRelation {
  id: string;
  name?: string;
  source: ParsedRelationEndpoint;
  target: ParsedRelationEndpoint;
  cardinalityLabel: '1:1' | '1:N' | 'N:1' | 'N:M';
  onDelete?: string;
  onUpdate?: string;
  line?: number;
}

export interface ParsedGroup {
  name: string;
  tableKeys: string[];
  color?: string;
}

export interface ParsedSchema {
  tables: ParsedTable[];
  enums: ParsedEnum[];
  relations: ParsedRelation[];
  groups: ParsedGroup[];
  records: ParsedRecordSet[];
}

export type DiagnosticSeverity = 'error' | 'warning';

export interface DiagnosticItem {
  id: string;
  severity: DiagnosticSeverity;
  line: number;
  column: number;
  endLine?: number;
  endColumn?: number;
  rawMessage: string;
  title: string;
  explanation: string;
  suggestion: string;
  example?: string;
}

export interface DiagramProject {
  id: string;
  title: string;
  code: string;
  updatedAt: string;
  createdAt: string;
  positions: Record<string, NodePosition>;
}

export interface DbmlTemplate {
  id: string;
  title: string;
  description: string;
  stats: string;
  code: string;
}

export interface ParseResult {
  schema: ParsedSchema | null;
  diagnostics: DiagnosticItem[];
  hasErrors: boolean;
}

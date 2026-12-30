export type TokenKind =
  | 'plain'
  | 'keyword'
  | 'type'
  | 'string'
  | 'comment'
  | 'attribute'
  | 'symbol'
  | 'number';

export interface HighlightToken {
  kind: TokenKind;
  text: string;
}

const KEYWORDS = new Set([
  'table',
  'ref',
  'enum',
  'tablegroup',
  'project',
  'indexes',
  'note',
  'as',
  'pk',
  'primary',
  'key',
  'not',
  'null',
  'unique',
  'increment',
  'default',
  'delete',
  'update',
  'cascade',
  'restrict',
  'set',
  'no',
  'action',
  'headercolor',
  'true',
  'false',
  'records',
  'check',
  'desc',
  'asc',
  'in',
]);

const TYPES = new Set([
  'int',
  'integer',
  'bigint',
  'smallint',
  'tinyint',
  'serial',
  'bigserial',
  'varchar',
  'char',
  'nvarchar',
  'text',
  'longtext',
  'boolean',
  'bool',
  'date',
  'time',
  'datetime',
  'timestamp',
  'timestamptz',
  'decimal',
  'numeric',
  'float',
  'double',
  'real',
  'json',
  'jsonb',
  'uuid',
  'blob',
  'bytea',
]);

const TOKEN_REGEX =
  /(\/\/.*$|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`|\[[^\]]*\]|\b\d+(?:\.\d+)?\b|<>|>=|<=|[{}:;,()><=-]+|[A-Za-z_][A-Za-z0-9_]*|\s+|.)/g;

export function tokenizeDbmlLine(line: string): HighlightToken[] {
  if (!line) return [{ kind: 'plain', text: '' }];
  const tokens: HighlightToken[] = [];
  let match: RegExpExecArray | null;
  TOKEN_REGEX.lastIndex = 0;

  while ((match = TOKEN_REGEX.exec(line)) !== null) {
    const text = match[0];
    if (text.startsWith('//') || text.startsWith('/*')) {
      tokens.push({ kind: 'comment', text });
    } else if (text.startsWith("'") || text.startsWith('"') || text.startsWith('`')) {
      tokens.push({ kind: 'string', text });
    } else if (text.startsWith('[') && text.endsWith(']')) {
      tokens.push({ kind: 'attribute', text });
    } else if (/^\d/.test(text)) {
      tokens.push({ kind: 'number', text });
    } else if (/^[A-Za-z_]/.test(text)) {
      const lower = text.toLowerCase();
      if (KEYWORDS.has(lower)) {
        tokens.push({ kind: 'keyword', text });
      } else if (TYPES.has(lower)) {
        tokens.push({ kind: 'type', text });
      } else {
        tokens.push({ kind: 'plain', text });
      }
    } else if (/^[{}[\]:;,()><=-]+$/.test(text)) {
      tokens.push({ kind: 'symbol', text });
    } else {
      tokens.push({ kind: 'plain', text });
    }
  }

  return tokens;
}

export const TOKEN_CLASS_MAP: Record<TokenKind, string> = {
  plain: 'text-[#0F172A]',
  keyword: 'dbml-keyword',
  type: 'dbml-type',
  string: 'dbml-string',
  comment: 'dbml-comment',
  attribute: 'dbml-attribute',
  symbol: 'dbml-symbol',
  number: 'dbml-number',
};

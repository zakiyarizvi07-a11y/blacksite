import type { EvidenceRecord, SeverityLevel } from './types.js';

export type ComparisonOp = ':' | '=' | '!=' | '>' | '>=' | '<' | '<=' | '~';

export type QueryAST =
  | { type: 'comparison'; field: string; op: ComparisonOp; value: string }
  | { type: 'text'; value: string }
  | { type: 'not'; operand: QueryAST }
  | { type: 'and'; left: QueryAST; right: QueryAST }
  | { type: 'or'; left: QueryAST; right: QueryAST };

export interface QueryParseError {
  message: string;
  position: number;
  suggestion: string;
}

export interface QueryParseResult {
  ok: true;
  ast: QueryAST;
}

export interface QueryParseFailure {
  ok: false;
  error: QueryParseError;
}

const SEVERITY_RANK: Record<SeverityLevel, number> = {
  info: 0,
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

export const SUPPORTED_QUERY_FIELDS: Record<string, keyof EvidenceRecord | 'metadata'> = {
  id: 'id',
  source: 'source',
  event_type: 'eventType',
  eventtype: 'eventType',
  severity: 'severity',
  host: 'host',
  user: 'user',
  source_ip: 'sourceIp',
  sourceip: 'sourceIp',
  destination_ip: 'destinationIp',
  destinationip: 'destinationIp',
  dest_ip: 'destinationIp',
  process: 'processName',
  process_name: 'processName',
  processname: 'processName',
  file: 'filePath',
  file_path: 'filePath',
  filepath: 'filePath',
  sha256: 'sha256',
  result: 'result',
  timestamp: 'timestamp',
  summary: 'summary',
  raw_log: 'rawLog',
  rawlog: 'rawLog',
  triage: 'triageLevel',
  triage_level: 'triageLevel',
};

export const QUERY_LANGUAGE_DOCS = {
  fields: [
    'source',
    'event_type',
    'severity',
    'host',
    'user',
    'source_ip',
    'destination_ip',
    'process',
    'file',
    'sha256',
    'result',
    'timestamp',
    'summary',
    'triage',
  ],
  operators: [':', '=', '!=', '>', '>=', '<', '<=', '~'],
  booleanOperators: ['AND', 'OR', 'NOT', '( )'],
  examples: [
    'source:auth',
    'host:WORKSTATION-07',
    'severity>=high',
    'event_type:login AND result:failed',
    'source:network AND destination_ip:10.0.0.24',
    'timestamp >= "2026-04-10T08:00:00Z"',
    '(source:auth OR source:endpoint) AND NOT severity:info',
  ],
};

interface Token {
  type: 'LPAREN' | 'RPAREN' | 'AND' | 'OR' | 'NOT' | 'OP' | 'WORD' | 'STRING';
  value: string;
  pos: number;
}

function tokenize(input: string): { tokens: Token[]; error?: QueryParseError } {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: '(', pos: i });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ')', pos: i });
      i++;
      continue;
    }

    // Multi-char operators
    const two = input.slice(i, i + 2);
    if (two === '>=' || two === '<=' || two === '!=') {
      tokens.push({ type: 'OP', value: two, pos: i });
      i += 2;
      continue;
    }

    if (ch === ':' || ch === '=' || ch === '>' || ch === '<' || ch === '~') {
      tokens.push({ type: 'OP', value: ch, pos: i });
      i++;
      continue;
    }

    // Quoted string
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const start = i;
      i++;
      let val = '';
      let closed = false;
      while (i < input.length) {
        if (input[i] === '\\' && i + 1 < input.length) {
          val += input[i + 1];
          i += 2;
          continue;
        }
        if (input[i] === quote) {
          closed = true;
          i++;
          break;
        }
        val += input[i];
        i++;
      }
      if (!closed) {
        return {
          tokens,
          error: {
            message: `Unterminated quoted string starting at position ${start}.`,
            position: start,
            suggestion: `Close the ${quote} quote at the end of the value.`,
          },
        };
      }
      tokens.push({ type: 'STRING', value: val, pos: start });
      continue;
    }

    // Word / identifier / unquoted value (stops at whitespace, parens, or operators)
    const start = i;
    let word = '';
    while (
      i < input.length &&
      !/[\s():=<>!~'"]/.test(input[i])
    ) {
      word += input[i];
      i++;
    }

    const upper = word.toUpperCase();
    // Only treat AND/OR/NOT as keywords when not immediately followed by an operator like ':'
    const nextChar = input[i];
    const followedByOp = nextChar === ':' || nextChar === '=' || nextChar === '<' || nextChar === '>' || nextChar === '!' || nextChar === '~';

    if (!followedByOp && upper === 'AND') {
      tokens.push({ type: 'AND', value: 'AND', pos: start });
    } else if (!followedByOp && upper === 'OR') {
      tokens.push({ type: 'OR', value: 'OR', pos: start });
    } else if (!followedByOp && upper === 'NOT') {
      tokens.push({ type: 'NOT', value: 'NOT', pos: start });
    } else {
      tokens.push({ type: 'WORD', value: word, pos: start });
    }
  }

  return { tokens };
}

class Parser {
  private pos = 0;

  constructor(private readonly tokens: Token[]) {}

  peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  consume(): Token | undefined {
    return this.tokens[this.pos++];
  }

  parse(): QueryParseResult | QueryParseFailure {
    if (this.tokens.length === 0) {
      return {
        ok: false,
        error: {
          message: 'Query cannot be empty.',
          position: 0,
          suggestion: 'Try a field filter such as source:auth or severity>=high.',
        },
      };
    }

    try {
      const ast = this.parseOr();
      if (this.pos < this.tokens.length) {
        const extra = this.tokens[this.pos];
        return {
          ok: false,
          error: {
            message: `Unexpected token "${extra.value}" at position ${extra.pos}.`,
            position: extra.pos,
            suggestion: 'Combine multiple conditions with AND or OR.',
          },
        };
      }
      return { ok: true, ast };
    } catch (err) {
      if (err instanceof ParseSyntaxError) {
        return { ok: false, error: err.detail };
      }
      throw err;
    }
  }

  private parseOr(): QueryAST {
    let left = this.parseAnd();
    while (this.peek()?.type === 'OR') {
      this.consume();
      const right = this.parseAnd();
      left = { type: 'or', left, right };
    }
    return left;
  }

  private parseAnd(): QueryAST {
    let left = this.parseNot();
    while (this.peek()?.type === 'AND') {
      this.consume();
      const right = this.parseNot();
      left = { type: 'and', left, right };
    }
    return left;
  }

  private parseNot(): QueryAST {
    if (this.peek()?.type === 'NOT') {
      this.consume();
      const operand = this.parseNot();
      return { type: 'not', operand };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): QueryAST {
    const tok = this.peek();
    if (!tok) {
      throw new ParseSyntaxError({
        message: 'Unexpected end of query; expected a condition or expression.',
        position: 0,
        suggestion: 'Complete the expression after AND, OR, or NOT.',
      });
    }

    if (tok.type === 'LPAREN') {
      this.consume();
      if (this.peek()?.type === 'RPAREN') {
        throw new ParseSyntaxError({
          message: `Empty parentheses at position ${tok.pos}.`,
          position: tok.pos,
          suggestion: 'Place a condition inside the parentheses, e.g. (source:auth OR source:network).',
        });
      }
      const expr = this.parseOr();
      const close = this.peek();
      if (!close || close.type !== 'RPAREN') {
        throw new ParseSyntaxError({
          message: `Missing closing parenthesis ")" for "(" at position ${tok.pos}.`,
          position: tok.pos,
          suggestion: 'Add a matching ")" to close the group.',
        });
      }
      this.consume();
      return expr;
    }

    if (tok.type === 'OP' || tok.type === 'AND' || tok.type === 'OR' || tok.type === 'RPAREN') {
      throw new ParseSyntaxError({
        message: `Unexpected "${tok.value}" at position ${tok.pos}.`,
        position: tok.pos,
        suggestion: 'Start a condition with a field name like source:auth or a quoted term.',
      });
    }

    if (tok.type === 'WORD') {
      this.consume();
      const next = this.peek();
      if (next?.type === 'OP') {
        const opTok = this.consume()!;
        const valTok = this.peek();
        if (!valTok || (valTok.type !== 'WORD' && valTok.type !== 'STRING')) {
          throw new ParseSyntaxError({
            message: `Missing value after "${tok.value}${opTok.value}" at position ${opTok.pos}.`,
            position: opTok.pos,
            suggestion: `Provide a value, e.g. ${tok.value}${opTok.value}"example".`,
          });
        }
        this.consume();
        const normalizedField = tok.value.toLowerCase();
        if (!SUPPORTED_QUERY_FIELDS[normalizedField]) {
          throw new ParseSyntaxError({
            message: `Unknown field "${tok.value}" at position ${tok.pos}.`,
            position: tok.pos,
            suggestion: `Supported fields: ${QUERY_LANGUAGE_DOCS.fields.join(', ')}.`,
          });
        }
        const op = opTok.value as ComparisonOp;
        if (normalizedField === 'timestamp' && Number.isNaN(Date.parse(valTok.value))) {
          throw new ParseSyntaxError({
            message: `Invalid ISO-8601 timestamp "${valTok.value}" at position ${valTok.pos}.`,
            position: valTok.pos,
            suggestion: 'Use an ISO-8601 timestamp such as "2026-04-10T08:00:00Z".',
          });
        }
        if (normalizedField === 'severity' && !(valTok.value.toLowerCase() in SEVERITY_RANK)) {
          throw new ParseSyntaxError({
            message: `Invalid severity "${valTok.value}" at position ${valTok.pos}.`,
            position: valTok.pos,
            suggestion: 'Valid severities: info, low, medium, high, critical.',
          });
        }
        return {
          type: 'comparison',
          field: normalizedField,
          op,
          value: valTok.value,
        };
      }
      return { type: 'text', value: tok.value };
    }

    if (tok.type === 'STRING') {
      this.consume();
      return { type: 'text', value: tok.value };
    }

    throw new ParseSyntaxError({
      message: `Unexpected token "${tok.value}" at position ${tok.pos}.`,
      position: tok.pos,
      suggestion: 'Check query syntax.',
    });
  }
}

class ParseSyntaxError extends Error {
  constructor(public readonly detail: QueryParseError) {
    super(detail.message);
  }
}

export function parseInvestigationQuery(query: string): QueryParseResult | QueryParseFailure {
  const { tokens, error } = tokenize(query);
  if (error) {
    return { ok: false, error };
  }
  const parser = new Parser(tokens);
  return parser.parse();
}

function getFieldValue(record: EvidenceRecord, field: string): string | undefined {
  const prop = SUPPORTED_QUERY_FIELDS[field];
  if (!prop || prop === 'metadata') return undefined;
  const val = record[prop];
  if (val === undefined || val === null) return undefined;
  return String(val);
}

function evalComparison(record: EvidenceRecord, field: string, op: ComparisonOp, target: string): boolean {
  const actual = getFieldValue(record, field);
  if (actual === undefined) {
    return op === '!=';
  }

  if (field === 'severity') {
    const aRank = SEVERITY_RANK[actual.toLowerCase() as SeverityLevel];
    const tRank = SEVERITY_RANK[target.toLowerCase() as SeverityLevel];
    if (aRank === undefined || tRank === undefined) return false;
    switch (op) {
      case ':':
      case '=':
        return aRank === tRank;
      case '!=':
        return aRank !== tRank;
      case '>':
        return aRank > tRank;
      case '>=':
        return aRank >= tRank;
      case '<':
        return aRank < tRank;
      case '<=':
        return aRank <= tRank;
      case '~':
        return actual.toLowerCase().includes(target.toLowerCase());
    }
  }

  if (field === 'timestamp') {
    const aTime = Date.parse(actual);
    const tTime = Date.parse(target);
    if (Number.isNaN(aTime) || Number.isNaN(tTime)) return false;
    switch (op) {
      case ':':
      case '=':
        return aTime === tTime;
      case '!=':
        return aTime !== tTime;
      case '>':
        return aTime > tTime;
      case '>=':
        return aTime >= tTime;
      case '<':
        return aTime < tTime;
      case '<=':
        return aTime <= tTime;
      case '~':
        return actual.toLowerCase().includes(target.toLowerCase());
    }
  }

  const aLower = actual.toLowerCase();
  const tLower = target.toLowerCase();

  switch (op) {
    case ':':
      // For summary/raw_log/file/process, ':' acts as case-insensitive exact or glob/contains for convenience,
      // while exact fields match case-insensitively (with * wildcard support if used).
      if (tLower.includes('*')) {
        const escaped = tLower.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
        return new RegExp(`^${escaped}$`).test(aLower);
      }
      if (field === 'summary' || field === 'raw_log' || field === 'rawlog') {
        return aLower.includes(tLower);
      }
      return aLower === tLower;
    case '=':
      return aLower === tLower;
    case '!=':
      return aLower !== tLower;
    case '~':
      return aLower.includes(tLower);
    case '>':
      return aLower > tLower;
    case '>=':
      return aLower >= tLower;
    case '<':
      return aLower < tLower;
    case '<=':
      return aLower <= tLower;
  }
}

function evalText(record: EvidenceRecord, term: string): boolean {
  const q = term.toLowerCase();
  const haystack = [
    record.id,
    record.source,
    record.eventType,
    record.host,
    record.user,
    record.sourceIp,
    record.destinationIp,
    record.processName,
    record.filePath,
    record.sha256,
    record.result,
    record.summary,
    record.rawLog,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(q);
}

export function evaluateQueryAST(ast: QueryAST, record: EvidenceRecord): boolean {
  switch (ast.type) {
    case 'comparison':
      return evalComparison(record, ast.field, ast.op, ast.value);
    case 'text':
      return evalText(record, ast.value);
    case 'not':
      return !evaluateQueryAST(ast.operand, record);
    case 'and':
      return evaluateQueryAST(ast.left, record) && evaluateQueryAST(ast.right, record);
    case 'or':
      return evaluateQueryAST(ast.left, record) || evaluateQueryAST(ast.right, record);
  }
}

export function runInvestigationQuery(
  query: string,
  records: EvidenceRecord[]
): { ok: true; matches: EvidenceRecord[] } | QueryParseFailure {
  const parsed = parseInvestigationQuery(query);
  if (!parsed.ok) return parsed;
  const matches = records.filter((r) => evaluateQueryAST(parsed.ast, r));
  return { ok: true, matches };
}

/** Versioned classifier results and deterministic known-answer scoring. */

export interface BooleanClassifierResultV1 {
  schema_version: 1;
  kind: 'boolean';
  decision: boolean;
  confidence: number;
  evidence_refs: string[];
}

export interface RankingClassifierItemV1 {
  id: string;
  score: number;
  confidence: number;
  evidence_refs: string[];
}

export interface RankingClassifierResultV1 {
  schema_version: 1;
  kind: 'ranking';
  items: RankingClassifierItemV1[];
}

export type ClassifierResultV1 = BooleanClassifierResultV1 | RankingClassifierResultV1;

export interface BooleanClassifierExpectedV1 {
  schema_version: 1;
  kind: 'boolean';
  label: boolean;
}

export interface RankingClassifierExpectedV1 {
  schema_version: 1;
  kind: 'ranking';
  required_ids: string[];
  relevance_grades?: Record<string, number>;
  binary_labels?: Record<string, boolean>;
}

export type ClassifierExpectedV1 = BooleanClassifierExpectedV1 | RankingClassifierExpectedV1;

export interface ClassifierEvalConfigV1 {
  /** Ranking cutoff. The default value is 20. */
  k?: number;
}

export interface BooleanClassifierMetricsV1 {
  kind: 'boolean';
  positiveProbability: number;
  accuracy: 0 | 1;
  brier: number;
}

export interface RankingClassifierMetricsV1 {
  kind: 'ranking';
  k: number;
  recallAtK: number;
  reciprocalRank: number;
  ndcgAtK: number;
  labeledItems: number;
  calibration: number;
  brier?: number;
}

export type ClassifierMetricsV1 = BooleanClassifierMetricsV1 | RankingClassifierMetricsV1;

/** A task-runner result without the task id, plus deterministic metrics. */
export interface ClassifierScoreV1 {
  hard: 0 | 1;
  soft: number;
  trajectory: string;
  failReason?: string;
  metrics: ClassifierMetricsV1;
}

export interface BooleanClassifierCaseV1 {
  result: BooleanClassifierResultV1;
  expected: BooleanClassifierExpectedV1;
}

export interface RankingClassifierCaseV1 {
  result: RankingClassifierResultV1;
  expected: RankingClassifierExpectedV1;
}

export type ClassifierCaseV1 = BooleanClassifierCaseV1 | RankingClassifierCaseV1;

export interface BooleanClassifierBatchMetricsV1 {
  count: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  meanBrier: number;
}

export interface RankingClassifierBatchMetricsV1 {
  count: number;
  k: number;
  recallAtK: number;
  mrr: number;
  ndcgAtK: number;
  meanBrier?: number;
}

export interface ClassifierValidationIssue {
  path: string;
  message: string;
}

export type ClassifierValidationResult<T> =
  | { valid: true; value: T }
  | { valid: false; issue: ClassifierValidationIssue };

export class ClassifierValidationError extends Error {
  readonly path: string;

  constructor(issue: ClassifierValidationIssue) {
    super(`${issue.path}: ${issue.message}`);
    this.name = 'ClassifierValidationError';
    this.path = issue.path;
  }
}

/** Draft 2020-12 schema. Sorting and item-id uniqueness use runtime validation. */
export const CLASSIFIER_RESULT_V1_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://ai-outfitter.dev/schemas/classifier-result-v1.schema.json',
  title: 'ClassifierResultV1',
  oneOf: [
    {
      type: 'object',
      additionalProperties: false,
      required: ['schema_version', 'kind', 'decision', 'confidence', 'evidence_refs'],
      properties: {
        schema_version: { const: 1 },
        kind: { const: 'boolean' },
        decision: { type: 'boolean' },
        confidence: { type: 'number', minimum: 0, maximum: 1 },
        evidence_refs: {
          type: 'array',
          items: { type: 'string' },
          uniqueItems: true,
        },
      },
    },
    {
      type: 'object',
      additionalProperties: false,
      required: ['schema_version', 'kind', 'items'],
      properties: {
        schema_version: { const: 1 },
        kind: { const: 'ranking' },
        items: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['id', 'score', 'confidence', 'evidence_refs'],
            properties: {
              id: { type: 'string' },
              score: { type: 'number', minimum: 0, maximum: 1 },
              confidence: { type: 'number', minimum: 0, maximum: 1 },
              evidence_refs: {
                type: 'array',
                items: { type: 'string' },
                uniqueItems: true,
              },
            },
          },
        },
      },
    },
  ],
} as const;

export const classifierResultV1Schema = CLASSIFIER_RESULT_V1_SCHEMA;

export function validateClassifierResultV1(
  value: unknown,
): ClassifierValidationResult<ClassifierResultV1> {
  try {
    return { valid: true, value: parseClassifierResultV1(value) };
  } catch (error) {
    if (error instanceof ClassifierValidationError) {
      return { valid: false, issue: { path: error.path, message: messageWithoutPath(error) } };
    }
    throw error;
  }
}

export function parseClassifierResultV1(value: unknown): ClassifierResultV1 {
  const record = requireRecord(value, '$');
  requireOnlyKeys(record, '$', ['schema_version', 'kind', 'decision', 'confidence', 'evidence_refs', 'items']);
  requireLiteralOne(record['schema_version'], '$.schema_version');
  const kind = record['kind'];
  if (kind === 'boolean') return parseBooleanResult(record);
  if (kind === 'ranking') return parseRankingResult(record);
  fail('$.kind', 'must be "boolean" or "ranking"');
}

export function validateClassifierExpectedV1(
  value: unknown,
): ClassifierValidationResult<ClassifierExpectedV1> {
  try {
    return { valid: true, value: parseClassifierExpectedV1(value) };
  } catch (error) {
    if (error instanceof ClassifierValidationError) {
      return { valid: false, issue: { path: error.path, message: messageWithoutPath(error) } };
    }
    throw error;
  }
}

export function parseClassifierExpectedV1(value: unknown): ClassifierExpectedV1 {
  const record = requireRecord(value, '$');
  requireLiteralOne(record['schema_version'], '$.schema_version');
  const kind = record['kind'];
  if (kind === 'boolean') {
    requireOnlyKeys(record, '$', ['schema_version', 'kind', 'label']);
    if (typeof record['label'] !== 'boolean') fail('$.label', 'must be a boolean');
    return { schema_version: 1, kind, label: record['label'] };
  }
  if (kind === 'ranking') {
    requireOnlyKeys(record, '$', [
      'schema_version',
      'kind',
      'required_ids',
      'relevance_grades',
      'binary_labels',
    ]);
    const requiredIds = requireUniqueStrings(record['required_ids'], '$.required_ids');
    const relevanceGrades = parseNumberMap(record['relevance_grades'], '$.relevance_grades');
    const binaryLabels = parseBooleanMap(record['binary_labels'], '$.binary_labels');
    return {
      schema_version: 1,
      kind,
      required_ids: requiredIds,
      ...(relevanceGrades !== undefined ? { relevance_grades: relevanceGrades } : {}),
      ...(binaryLabels !== undefined ? { binary_labels: binaryLabels } : {}),
    };
  }
  fail('$.kind', 'must be "boolean" or "ranking"');
}

/** Score one classifier result against a hidden expected label. */
export function scoreClassifierResult(
  result: ClassifierResultV1,
  expected: ClassifierExpectedV1,
  config: ClassifierEvalConfigV1 = {},
): ClassifierScoreV1 {
  const validResult = parseClassifierResultV1(result);
  const validExpected = parseClassifierExpectedV1(expected);
  if (validResult.kind !== validExpected.kind) {
    throw new ClassifierValidationError({
      path: '$.kind',
      message: `result kind ${JSON.stringify(validResult.kind)} does not match expected kind ${JSON.stringify(validExpected.kind)}`,
    });
  }
  if (validResult.kind === 'boolean' && validExpected.kind === 'boolean') {
    return scoreBoolean(validResult, validExpected);
  }
  if (validResult.kind === 'ranking' && validExpected.kind === 'ranking') {
    return scoreRanking(validResult, validExpected, requireK(config.k));
  }
  throw new Error('unreachable classifier mode');
}

export function aggregateBooleanClassifierMetrics(
  cases: readonly BooleanClassifierCaseV1[],
): BooleanClassifierBatchMetricsV1 {
  let correct = 0;
  let truePositive = 0;
  let falsePositive = 0;
  let falseNegative = 0;
  let brier = 0;
  for (const item of cases) {
    const score = scoreClassifierResult(item.result, item.expected);
    if (score.metrics.kind !== 'boolean') throw new Error('unreachable classifier mode');
    correct += score.metrics.accuracy;
    brier += score.metrics.brier;
    if (item.result.decision && item.expected.label) truePositive += 1;
    if (item.result.decision && !item.expected.label) falsePositive += 1;
    if (!item.result.decision && item.expected.label) falseNegative += 1;
  }
  const precision = divideOrZero(truePositive, truePositive + falsePositive);
  const recall = divideOrZero(truePositive, truePositive + falseNegative);
  return {
    count: cases.length,
    accuracy: divideOrZero(correct, cases.length),
    precision,
    recall,
    f1: divideOrZero(2 * precision * recall, precision + recall),
    meanBrier: divideOrZero(brier, cases.length),
  };
}

export function aggregateRankingClassifierMetrics(
  cases: readonly RankingClassifierCaseV1[],
  config: ClassifierEvalConfigV1 = {},
): RankingClassifierBatchMetricsV1 {
  const k = requireK(config.k);
  let recall = 0;
  let reciprocalRank = 0;
  let ndcg = 0;
  let brier = 0;
  let labeledItems = 0;
  for (const item of cases) {
    const score = scoreClassifierResult(item.result, item.expected, { k });
    if (score.metrics.kind !== 'ranking') throw new Error('unreachable classifier mode');
    recall += score.metrics.recallAtK;
    reciprocalRank += score.metrics.reciprocalRank;
    ndcg += score.metrics.ndcgAtK;
    if (score.metrics.brier !== undefined) {
      brier += score.metrics.brier * score.metrics.labeledItems;
      labeledItems += score.metrics.labeledItems;
    }
  }
  return {
    count: cases.length,
    k,
    recallAtK: divideOrZero(recall, cases.length),
    mrr: divideOrZero(reciprocalRank, cases.length),
    ndcgAtK: divideOrZero(ndcg, cases.length),
    ...(labeledItems > 0 ? { meanBrier: brier / labeledItems } : {}),
  };
}

export function aggregateClassifierMetrics(
  cases: readonly ClassifierCaseV1[],
  config: ClassifierEvalConfigV1 = {},
): BooleanClassifierBatchMetricsV1 | RankingClassifierBatchMetricsV1 {
  if (cases.length === 0) return aggregateBooleanClassifierMetrics([]);
  const kind = cases[0]?.result.kind;
  if (cases.some((item) => item.result.kind !== kind || item.expected.kind !== kind)) {
    throw new ClassifierValidationError({
      path: '$.kind',
      message: 'all batch result and expected kinds must match',
    });
  }
  return kind === 'boolean'
    ? aggregateBooleanClassifierMetrics(cases as readonly BooleanClassifierCaseV1[])
    : aggregateRankingClassifierMetrics(cases as readonly RankingClassifierCaseV1[], config);
}

/** Aliases that make the batch operation easy to find from the result scorer. */
export const aggregateBooleanClassifierResults = aggregateBooleanClassifierMetrics;
export const aggregateRankingClassifierResults = aggregateRankingClassifierMetrics;
export const aggregateClassifierResults = aggregateClassifierMetrics;

function parseBooleanResult(record: Record<string, unknown>): BooleanClassifierResultV1 {
  requireOnlyKeys(record, '$', ['schema_version', 'kind', 'decision', 'confidence', 'evidence_refs']);
  if (typeof record['decision'] !== 'boolean') fail('$.decision', 'must be a boolean');
  const confidence = requireProbability(record['confidence'], '$.confidence');
  const evidenceRefs = requireUniqueStrings(record['evidence_refs'], '$.evidence_refs');
  return {
    schema_version: 1,
    kind: 'boolean',
    decision: record['decision'],
    confidence,
    evidence_refs: evidenceRefs,
  };
}

function parseRankingResult(record: Record<string, unknown>): RankingClassifierResultV1 {
  requireOnlyKeys(record, '$', ['schema_version', 'kind', 'items']);
  if (!Array.isArray(record['items'])) fail('$.items', 'must be an array');
  const ids = new Set<string>();
  let previousScore = Number.POSITIVE_INFINITY;
  const items = record['items'].map((value, index): RankingClassifierItemV1 => {
    const path = `$.items[${index}]`;
    const item = requireRecord(value, path);
    requireOnlyKeys(item, path, ['id', 'score', 'confidence', 'evidence_refs']);
    if (typeof item['id'] !== 'string') fail(`${path}.id`, 'must be a string');
    if (ids.has(item['id'])) fail(`${path}.id`, `must be unique; duplicate ${JSON.stringify(item['id'])}`);
    ids.add(item['id']);
    const score = requireProbability(item['score'], `${path}.score`);
    if (score > previousScore) fail(`${path}.score`, 'must not be greater than the preceding score');
    previousScore = score;
    return {
      id: item['id'],
      score,
      confidence: requireProbability(item['confidence'], `${path}.confidence`),
      evidence_refs: requireUniqueStrings(item['evidence_refs'], `${path}.evidence_refs`),
    };
  });
  return { schema_version: 1, kind: 'ranking', items };
}

function scoreBoolean(
  result: BooleanClassifierResultV1,
  expected: BooleanClassifierExpectedV1,
): ClassifierScoreV1 & { metrics: BooleanClassifierMetricsV1 } {
  const positiveProbability = result.decision ? result.confidence : 1 - result.confidence;
  const accuracy: 0 | 1 = result.decision === expected.label ? 1 : 0;
  const numericLabel = expected.label ? 1 : 0;
  const brier = (positiveProbability - numericLabel) ** 2;
  return {
    hard: accuracy,
    soft: 1 - brier,
    trajectory: `boolean decision=${result.decision} expected=${expected.label} confidence=${result.confidence}`,
    ...(accuracy === 0 ? { failReason: 'boolean decision does not match the expected label' } : {}),
    metrics: { kind: 'boolean', positiveProbability, accuracy, brier },
  };
}

function scoreRanking(
  result: RankingClassifierResultV1,
  expected: RankingClassifierExpectedV1,
  k: number,
): ClassifierScoreV1 & { metrics: RankingClassifierMetricsV1 } {
  const top = result.items.slice(0, k);
  const topIds = new Set(top.map((item) => item.id));
  const required = new Set(expected.required_ids);
  const found = expected.required_ids.filter((id) => topIds.has(id));
  const missing = expected.required_ids.filter((id) => !topIds.has(id));
  const recallAtK = required.size === 0 ? 1 : found.length / required.size;
  const firstRequiredIndex = result.items.findIndex((item) => required.has(item.id));
  const reciprocalRank = firstRequiredIndex < 0 ? 0 : 1 / (firstRequiredIndex + 1);
  const ndcgAtK = calculateNdcg(top, expected, k);
  const labeled = result.items.filter((item) => expected.binary_labels?.[item.id] !== undefined);
  const brier =
    labeled.length === 0
      ? undefined
      : labeled.reduce((sum, item) => {
          const label = expected.binary_labels?.[item.id] === true ? 1 : 0;
          return sum + (item.confidence - label) ** 2;
        }, 0) / labeled.length;
  const calibration = brier === undefined ? 0 : 1 - brier;
  const hard: 0 | 1 = missing.length === 0 ? 1 : 0;
  const soft = 0.5 * recallAtK + 0.3 * ndcgAtK + 0.2 * calibration;
  return {
    hard,
    soft,
    trajectory: `ranking k=${k} found=${found.length}/${required.size} first_required_rank=${firstRequiredIndex + 1}`,
    ...(hard === 0 ? { failReason: `missing required ids in top ${k}: ${missing.join(', ')}` } : {}),
    metrics: {
      kind: 'ranking',
      k,
      recallAtK,
      reciprocalRank,
      ndcgAtK,
      labeledItems: labeled.length,
      calibration,
      ...(brier !== undefined ? { brier } : {}),
    },
  };
}

function calculateNdcg(
  top: readonly RankingClassifierItemV1[],
  expected: RankingClassifierExpectedV1,
  k: number,
): number {
  const required = new Set(expected.required_ids);
  const grade = (id: string): number => expected.relevance_grades?.[id] ?? (required.has(id) ? 1 : 0);
  const dcg = discountedGain(top.map((item) => grade(item.id)));
  const idealIds = new Set([...expected.required_ids, ...Object.keys(expected.relevance_grades ?? {})]);
  const idealGrades = [...idealIds].map(grade).sort((a, b) => b - a).slice(0, k);
  const ideal = discountedGain(idealGrades);
  return ideal === 0 ? 1 : dcg / ideal;
}

function discountedGain(grades: readonly number[]): number {
  return grades.reduce((sum, grade, index) => sum + (2 ** grade - 1) / Math.log2(index + 2), 0);
}

function requireK(k: number | undefined): number {
  const value = k ?? 20;
  if (!Number.isInteger(value) || value <= 0) {
    fail('$.k', 'must be a positive integer');
  }
  return value;
}

function requireRecord(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(path, 'must be an object');
  }
  return value as Record<string, unknown>;
}

function requireOnlyKeys(record: Record<string, unknown>, path: string, allowed: readonly string[]): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(record)) {
    if (!allowedSet.has(key)) fail(`${path}.${key}`, 'is not allowed');
  }
}

function requireLiteralOne(value: unknown, path: string): void {
  if (value !== 1) fail(path, 'must equal 1');
}

function requireProbability(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    fail(path, 'must be a finite number from 0 through 1');
  }
  return value;
}

function requireUniqueStrings(value: unknown, path: string): string[] {
  if (!Array.isArray(value)) fail(path, 'must be an array');
  const seen = new Set<string>();
  return value.map((item, index) => {
    if (typeof item !== 'string') fail(`${path}[${index}]`, 'must be a string');
    if (seen.has(item)) fail(`${path}[${index}]`, `must be unique; duplicate ${JSON.stringify(item)}`);
    seen.add(item);
    return item;
  });
}

function parseNumberMap(value: unknown, path: string): Record<string, number> | undefined {
  if (value === undefined) return undefined;
  const record = requireRecord(value, path);
  const parsed: Record<string, number> = {};
  for (const [key, item] of Object.entries(record)) {
    if (typeof item !== 'number' || !Number.isFinite(item) || item < 0) {
      fail(`${path}.${key}`, 'must be a finite non-negative number');
    }
    parsed[key] = item;
  }
  return parsed;
}

function parseBooleanMap(value: unknown, path: string): Record<string, boolean> | undefined {
  if (value === undefined) return undefined;
  const record = requireRecord(value, path);
  const parsed: Record<string, boolean> = {};
  for (const [key, item] of Object.entries(record)) {
    if (typeof item !== 'boolean') fail(`${path}.${key}`, 'must be a boolean');
    parsed[key] = item;
  }
  return parsed;
}

function divideOrZero(numerator: number, denominator: number): number {
  return denominator === 0 ? 0 : numerator / denominator;
}

function fail(path: string, message: string): never {
  throw new ClassifierValidationError({ path, message });
}

function messageWithoutPath(error: ClassifierValidationError): string {
  return error.message.slice(error.path.length + 2);
}

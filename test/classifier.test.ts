// PINNED REQUIREMENT TESTS. Tests below marked with a HARD REQUIREMENT
// comment validate docs/requirements/AIMP-003-classifier-results.md. To change one,
// amend AIMP-003 FIRST, then update the test in the same change.
import { describe, expect, it } from 'vitest';

import {
  CLASSIFIER_RESULT_V1_SCHEMA,
  MAX_RELEVANCE_GRADE,
  aggregateBooleanClassifierMetrics,
  aggregateRankingClassifierMetrics,
  parseClassifierExpectedV1,
  parseClassifierResultV1,
  scoreClassifierResult,
  validateClassifierResultV1,
  type BooleanClassifierCaseV1,
  type BooleanClassifierResultV1,
  type RankingClassifierCaseV1,
  type RankingClassifierExpectedV1,
  type RankingClassifierResultV1,
} from '../src/index.js';

const booleanResult: BooleanClassifierResultV1 = {
  schema_version: 1,
  kind: 'boolean',
  decision: true,
  confidence: 0.8,
  evidence_refs: ['source-a'],
};

describe('classifier result validation', () => {
  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.1.1).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('accepts independent boolean and ranking result modes', () => {
    expect(parseClassifierResultV1(booleanResult)).toEqual(booleanResult);
    expect(
      parseClassifierResultV1({
        schema_version: 1,
        kind: 'ranking',
        items: [
          { id: 'a', score: 0.9, confidence: 0.8, evidence_refs: ['source-a'] },
          { id: 'b', score: 0.7, confidence: 0.6, evidence_refs: [] },
        ],
      }),
    ).toMatchObject({ kind: 'ranking' });
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.1.4).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('rejects invalid probabilities and duplicate evidence references', () => {
    expect(() => parseClassifierResultV1({ ...booleanResult, confidence: Number.NaN })).toThrow(
      '$.confidence',
    );
    expect(() => parseClassifierResultV1({ ...booleanResult, confidence: 1.01 })).toThrow(
      '$.confidence',
    );
    expect(() =>
      parseClassifierResultV1({ ...booleanResult, evidence_refs: ['source-a', 'source-a'] }),
    ).toThrow('$.evidence_refs[1]');
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.1.2).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('rejects a boolean result with no decision field', () => {
    expect(
      validateClassifierResultV1({
        schema_version: 1,
        kind: 'boolean',
        confidence: 0.8,
        evidence_refs: ['source-a'],
      }),
    ).toEqual({ valid: false, issue: { path: '$.decision', message: 'must be a boolean' } });
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.1.3).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('rejects a ranking item with no score field', () => {
    expect(
      validateClassifierResultV1({
        schema_version: 1,
        kind: 'ranking',
        items: [{ id: 'a', confidence: 0.7, evidence_refs: [] }],
      }),
    ).toEqual({
      valid: false,
      issue: {
        path: '$.items[0].score',
        message: 'must be a finite number from 0 through 1',
      },
    });
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.1.6).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('rejects duplicate ranking ids and ascending scores', () => {
    const item = { id: 'a', score: 0.8, confidence: 0.7, evidence_refs: [] };
    expect(() =>
      parseClassifierResultV1({ schema_version: 1, kind: 'ranking', items: [item, item] }),
    ).toThrow('$.items[1].id');
    expect(() =>
      parseClassifierResultV1({
        schema_version: 1,
        kind: 'ranking',
        items: [item, { ...item, id: 'b', score: 0.9 }],
      }),
    ).toThrow('$.items[1].score');
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.1.7).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('rejects unknown properties and reports the first field path', () => {
    const validation = validateClassifierResultV1({ ...booleanResult, explanation: 'hidden' });
    expect(validation).toEqual({
      valid: false,
      issue: { path: '$.explanation', message: 'is not allowed' },
    });
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.1.7).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('rejects unknown properties at the ranking root and inside a ranking item', () => {
    const item = { id: 'a', score: 0.8, confidence: 0.7, evidence_refs: [] };
    expect(
      validateClassifierResultV1({
        schema_version: 1,
        kind: 'ranking',
        items: [item],
        notes: 'hidden',
      }),
    ).toEqual({ valid: false, issue: { path: '$.notes', message: 'is not allowed' } });
    expect(
      validateClassifierResultV1({
        schema_version: 1,
        kind: 'ranking',
        items: [{ ...item, rationale: 'hidden' }],
      }),
    ).toEqual({
      valid: false,
      issue: { path: '$.items[0].rationale', message: 'is not allowed' },
    });
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.2.1).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('exports a strict Draft 2020-12 schema with a stable id', () => {
    expect(CLASSIFIER_RESULT_V1_SCHEMA.$schema).toBe(
      'https://json-schema.org/draft/2020-12/schema',
    );
    expect(CLASSIFIER_RESULT_V1_SCHEMA.$id).toBe(
      'https://ai-outfitter.dev/schemas/classifier-result-v1.schema.json',
    );
    expect(CLASSIFIER_RESULT_V1_SCHEMA.oneOf).toHaveLength(2);
    expect(CLASSIFIER_RESULT_V1_SCHEMA.oneOf.every((mode) => !mode.additionalProperties)).toBe(
      true,
    );
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.2.4).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('binds runtime validation to the published schema key sets', () => {
    // Runtime validation derives its allowlists from the schema, so the pin
    // that matters is the strictness invariant deriving alone cannot give:
    // every schema property is required, and no property is optional in one
    // place and mandatory in the other.
    const [booleanMode, rankingMode] = CLASSIFIER_RESULT_V1_SCHEMA.oneOf;
    const itemMode = rankingMode.properties.items.items;
    for (const mode of [booleanMode, rankingMode, itemMode]) {
      expect([...mode.required].sort()).toEqual(Object.keys(mode.properties).sort());
    }

    // Every schema property is accepted by the runtime parser, and a key the
    // schema does not publish is refused.
    const ranking = {
      schema_version: 1,
      kind: 'ranking',
      items: [{ id: 'a', score: 0.5, confidence: 0.5, evidence_refs: [] }],
    };
    expect(parseClassifierResultV1(booleanResult)).toEqual(booleanResult);
    expect(parseClassifierResultV1(ranking)).toEqual(ranking);
    expect(Object.keys(booleanResult).sort()).toEqual(Object.keys(booleanMode.properties).sort());
    expect(Object.keys(ranking).sort()).toEqual(Object.keys(rankingMode.properties).sort());
    expect(Object.keys(ranking.items[0]!).sort()).toEqual(Object.keys(itemMode.properties).sort());
    expect(validateClassifierResultV1({ ...ranking, extra: 1 }).valid).toBe(false);
  });
});

describe('classifier expected labels and scoring', () => {
  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.3.3).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('validates ranking expected labels', () => {
    expect(
      parseClassifierExpectedV1({
        schema_version: 1,
        kind: 'ranking',
        required_ids: ['a'],
        relevance_grades: { a: 3, b: 1 },
        binary_labels: { a: true, b: false },
      }),
    ).toMatchObject({ kind: 'ranking', required_ids: ['a'] });
    expect(() =>
      parseClassifierExpectedV1({
        schema_version: 1,
        kind: 'ranking',
        required_ids: ['a', 'a'],
      }),
    ).toThrow('$.required_ids[1]');

    // Relevance grades are capped so that the exponential gain stays finite.
    expect(
      parseClassifierExpectedV1({
        schema_version: 1,
        kind: 'ranking',
        required_ids: ['a'],
        relevance_grades: { a: MAX_RELEVANCE_GRADE },
      }),
    ).toMatchObject({ relevance_grades: { a: MAX_RELEVANCE_GRADE } });
    expect(() =>
      parseClassifierExpectedV1({
        schema_version: 1,
        kind: 'ranking',
        required_ids: ['a'],
        relevance_grades: { a: MAX_RELEVANCE_GRADE + 1 },
      }),
    ).toThrow('$.relevance_grades.a');
    expect(() =>
      parseClassifierExpectedV1({
        schema_version: 1,
        kind: 'ranking',
        required_ids: ['a'],
        relevance_grades: { a: -1 },
      }),
    ).toThrow('$.relevance_grades.a');
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.3.3, AIMP-003.3.11).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('keeps every score finite at the maximum relevance grade', () => {
    // 2 ** 1024 is Infinity, so the cap is what keeps a single gain finite;
    // scaling every gain by the largest grade in play keeps the sum finite too,
    // however many items a result returns. Without both, nDCG degrades to
    // Infinity / Infinity, which is NaN.
    const score = scoreClassifierResult(
      {
        schema_version: 1,
        kind: 'ranking',
        items: [
          { id: 'b', score: 0.9, confidence: 0.5, evidence_refs: [] },
          { id: 'a', score: 0.8, confidence: 0.5, evidence_refs: [] },
        ],
      },
      {
        schema_version: 1,
        kind: 'ranking',
        required_ids: ['a', 'b'],
        relevance_grades: { a: MAX_RELEVANCE_GRADE, b: MAX_RELEVANCE_GRADE - 1 },
      },
    );
    if (score.metrics.kind !== 'ranking') throw new Error('expected ranking metrics');
    expect(Number.isFinite(score.metrics.ndcgAtK)).toBe(true);
    expect(Number.isFinite(score.soft)).toBe(true);
    // Ideal order is a then b; the result returns b first, so nDCG is below 1.
    const idealDcg = 1 + 0.5 / Math.log2(3);
    expect(score.metrics.ndcgAtK).toBeCloseTo((0.5 + 1 / Math.log2(3)) / idealDcg);
    expect(score.metrics.recallAtK).toBe(1);
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.3.8).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('rejects a ranking cutoff that is zero, negative, or not an integer', () => {
    const result: RankingClassifierResultV1 = {
      schema_version: 1,
      kind: 'ranking',
      items: [{ id: 'a', score: 1, confidence: 0.5, evidence_refs: [] }],
    };
    const expected: RankingClassifierExpectedV1 = {
      schema_version: 1,
      kind: 'ranking',
      required_ids: ['a'],
    };
    for (const k of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => scoreClassifierResult(result, expected, { k })).toThrow('$.k');
      expect(() => aggregateRankingClassifierMetrics([{ result, expected }], { k })).toThrow('$.k');
    }
    // The cutoff is optional; omitting it uses the default of 20.
    expect(scoreClassifierResult(result, expected).metrics).toMatchObject({ k: 20 });
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.1.7).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('rejects unknown properties in both expected-label modes', () => {
    expect(() =>
      parseClassifierExpectedV1({
        schema_version: 1,
        kind: 'boolean',
        label: true,
        rationale: 'hidden',
      }),
    ).toThrow('$.rationale');
    expect(() =>
      parseClassifierExpectedV1({
        schema_version: 1,
        kind: 'ranking',
        required_ids: ['a'],
        weights: { a: 1 },
      }),
    ).toThrow('$.weights');
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.3.2).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('rejects a boolean expected label that is absent or not a boolean', () => {
    expect(() => parseClassifierExpectedV1({ schema_version: 1, kind: 'boolean' })).toThrow(
      '$.label',
    );
    expect(() =>
      parseClassifierExpectedV1({ schema_version: 1, kind: 'boolean', label: 'yes' }),
    ).toThrow('$.label');
    expect(() =>
      parseClassifierExpectedV1({ schema_version: 1, kind: 'boolean', label: 1 }),
    ).toThrow('$.label');
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.3.4).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('rejects a result and expected label with different modes', () => {
    expect(() =>
      scoreClassifierResult(booleanResult, {
        schema_version: 1,
        kind: 'ranking',
        required_ids: [],
      }),
    ).toThrow('$.kind');
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.3.5).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('converts decision confidence into positive probability and Brier score', () => {
    const score = scoreClassifierResult(
      { ...booleanResult, decision: false, confidence: 0.8 },
      { schema_version: 1, kind: 'boolean', label: false },
    );
    expect(score).toMatchObject({ hard: 1, soft: 0.96 });
    expect(score.metrics).toMatchObject({ kind: 'boolean', accuracy: 1 });
    if (score.metrics.kind !== 'boolean') throw new Error('expected boolean metrics');
    expect(score.metrics.positiveProbability).toBeCloseTo(0.2);
    expect(score.metrics.brier).toBeCloseTo(0.04);
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.3.7).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('sets a boolean failure reason when the decision is incorrect', () => {
    const score = scoreClassifierResult(booleanResult, {
      schema_version: 1,
      kind: 'boolean',
      label: false,
    });
    expect(score.hard).toBe(0);
    expect(score.soft).toBeCloseTo(0.36);
    expect(score.failReason).toContain('does not match');
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.3.9).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('scores ranking recall, reciprocal rank, nDCG, and labeled confidence', () => {
    const result: RankingClassifierResultV1 = {
      schema_version: 1,
      kind: 'ranking',
      items: [
        { id: 'a', score: 0.9, confidence: 0.8, evidence_refs: ['source-a'] },
        { id: 'x', score: 0.8, confidence: 0.4, evidence_refs: ['source-x'] },
        { id: 'b', score: 0.7, confidence: 0.6, evidence_refs: ['source-b'] },
      ],
    };
    const score = scoreClassifierResult(
      result,
      {
        schema_version: 1,
        kind: 'ranking',
        required_ids: ['a', 'b'],
        relevance_grades: { a: 3, b: 2 },
        binary_labels: { a: true, x: false },
      },
      { k: 2 },
    );
    const expectedNdcg = 7 / (7 + 3 / Math.log2(3));
    expect(score.hard).toBe(0);
    expect(score.metrics).toMatchObject({
      kind: 'ranking',
      k: 2,
      recallAtK: 0.5,
      reciprocalRank: 1,
      labeledItems: 2,
      brier: 0.1,
      calibration: 0.9,
    });
    if (score.metrics.kind !== 'ranking') throw new Error('expected ranking metrics');
    expect(score.metrics.ndcgAtK).toBeCloseTo(expectedNdcg);
    expect(score.soft).toBeCloseTo(0.5 * 0.5 + 0.3 * expectedNdcg + 0.2 * 0.9);
    expect(score.failReason).toContain('b');
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.3.9, AIMP-003.3.11).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('scores recall and nDCG as 1 when no identifier is required', () => {
    const score = scoreClassifierResult(
      {
        schema_version: 1,
        kind: 'ranking',
        items: [{ id: 'a', score: 0.4, confidence: 0.4, evidence_refs: [] }],
      },
      { schema_version: 1, kind: 'ranking', required_ids: [] },
    );
    expect(score.hard).toBe(1);
    expect(score.metrics).toMatchObject({ kind: 'ranking', recallAtK: 1, ndcgAtK: 1 });
    expect(score.soft).toBeCloseTo(0.8);
    expect(score.failReason).toBeUndefined();
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.3.10).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('scores reciprocal rank as 0 when no required identifier is returned', () => {
    const score = scoreClassifierResult(
      {
        schema_version: 1,
        kind: 'ranking',
        items: [{ id: 'a', score: 0.4, confidence: 0.4, evidence_refs: [] }],
      },
      { schema_version: 1, kind: 'ranking', required_ids: ['missing'] },
    );
    expect(score.hard).toBe(0);
    expect(score.metrics).toMatchObject({
      kind: 'ranking',
      recallAtK: 0,
      reciprocalRank: 0,
      ndcgAtK: 0,
    });
    expect(score.failReason).toContain('missing');
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.3.12).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('treats prototype member names as ordinary item identifiers', () => {
    const score = scoreClassifierResult(
      {
        schema_version: 1,
        kind: 'ranking',
        items: [
          { id: '__proto__', score: 1, confidence: 1, evidence_refs: [] },
          { id: 'toString', score: 0.8, confidence: 0.5, evidence_refs: [] },
          { id: 'constructor', score: 0.6, confidence: 0.5, evidence_refs: [] },
          { id: 'valueOf', score: 0.4, confidence: 0.5, evidence_refs: [] },
        ],
      },
      {
        schema_version: 1,
        kind: 'ranking',
        required_ids: ['__proto__'],
        relevance_grades: { ['__proto__']: 2 },
        binary_labels: { ['__proto__']: true },
      },
    );
    // Only `__proto__` carries a label or a grade; `toString`, `constructor`, and
    // `valueOf` must not inherit one from Object.prototype.
    expect(score.metrics).toMatchObject({
      kind: 'ranking',
      recallAtK: 1,
      reciprocalRank: 1,
      ndcgAtK: 1,
      labeledItems: 1,
      brier: 0,
      calibration: 1,
    });
    expect(score.hard).toBe(1);
    expect(score.soft).toBeCloseTo(1);
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.3.12).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('uses zero calibration when ranking labels are absent', () => {
    const score = scoreClassifierResult(
      {
        schema_version: 1,
        kind: 'ranking',
        items: [{ id: 'a', score: 1, confidence: 1, evidence_refs: [] }],
      },
      { schema_version: 1, kind: 'ranking', required_ids: ['a'] },
    );
    expect(score).toMatchObject({ hard: 1, soft: 0.8 });
    expect(score.metrics).toMatchObject({ kind: 'ranking', k: 20, calibration: 0 });
    expect(score.metrics).not.toHaveProperty('brier');
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.3.12).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('calibrates all returned items that have binary labels', () => {
    const score = scoreClassifierResult(
      {
        schema_version: 1,
        kind: 'ranking',
        items: [
          { id: 'a', score: 1, confidence: 1, evidence_refs: [] },
          { id: 'b', score: 0.5, confidence: 1, evidence_refs: [] },
        ],
      },
      {
        schema_version: 1,
        kind: 'ranking',
        required_ids: ['a'],
        binary_labels: { a: true, b: false },
      },
      { k: 1 },
    );
    expect(score.metrics).toMatchObject({
      kind: 'ranking',
      labeledItems: 2,
      brier: 0.5,
      calibration: 0.5,
    });
    expect(score.soft).toBeCloseTo(0.9);
  });
});

describe('classifier batch metrics', () => {
  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.4.1).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('aggregates boolean confusion and calibration metrics', () => {
    const cases: BooleanClassifierCaseV1[] = [
      [true, true],
      [true, false],
      [false, true],
      [false, false],
    ].map(([decision, label]) => ({
      result: { ...booleanResult, decision: decision!, confidence: 1 },
      expected: { schema_version: 1, kind: 'boolean', label: label! },
    }));
    expect(aggregateBooleanClassifierMetrics(cases)).toEqual({
      count: 4,
      accuracy: 0.5,
      precision: 0.5,
      recall: 0.5,
      f1: 0.5,
      meanBrier: 0.5,
    });
    expect(aggregateBooleanClassifierMetrics([])).toEqual({
      count: 0,
      accuracy: 0,
      precision: 0,
      recall: 0,
      f1: 0,
      meanBrier: 0,
    });
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.4.3).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('aggregates ranking retrieval and per-item Brier metrics', () => {
    const makeResult = (confidence: number): RankingClassifierResultV1 => ({
      schema_version: 1,
      kind: 'ranking',
      items: [{ id: 'a', score: 1, confidence, evidence_refs: [] }],
    });
    const cases: RankingClassifierCaseV1[] = [
      {
        result: makeResult(1),
        expected: {
          schema_version: 1,
          kind: 'ranking',
          required_ids: ['a'],
          binary_labels: { a: true },
        },
      },
      {
        result: makeResult(0),
        expected: {
          schema_version: 1,
          kind: 'ranking',
          required_ids: ['a'],
          binary_labels: { a: true },
        },
      },
    ];
    expect(aggregateRankingClassifierMetrics(cases, { k: 1 })).toEqual({
      count: 2,
      k: 1,
      recallAtK: 1,
      mrr: 1,
      ndcgAtK: 1,
      meanBrier: 0.5,
    });
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.4.4).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('reports zero means and omits mean Brier for an empty ranking batch', () => {
    const empty = aggregateRankingClassifierMetrics([]);
    expect(empty).toEqual({ count: 0, k: 20, recallAtK: 0, mrr: 0, ndcgAtK: 0 });
    expect(empty).not.toHaveProperty('meanBrier');

    // A non-empty batch with no binary labels omits mean Brier for the same reason.
    const unlabeled = aggregateRankingClassifierMetrics(
      [
        {
          result: {
            schema_version: 1,
            kind: 'ranking',
            items: [{ id: 'a', score: 1, confidence: 0.5, evidence_refs: [] }],
          },
          expected: { schema_version: 1, kind: 'ranking', required_ids: ['a'] },
        },
      ],
      { k: 1 },
    );
    expect(unlabeled).not.toHaveProperty('meanBrier');
    expect(unlabeled).toMatchObject({ count: 1, k: 1, recallAtK: 1 });
  });
});

// PINNED REQUIREMENT TESTS. Tests below marked with a HARD REQUIREMENT
// comment validate docs/requirements/AIMP-003-classifier-results.md. To change one,
// amend AIMP-003 FIRST, then update the test in the same change.
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { runCli } from '../src/cli/main.js';
import { captureIo } from './cli-helpers.js';

// The score-classifier command must stay deterministic and offline: these
// mocks fail the run if it ever reaches the task runner or the optimizer model.
const spies = vi.hoisted(() => ({
  createCommandRunner: vi.fn(() => {
    throw new Error('score-classifier invoked the task runner');
  }),
  createModelClient: vi.fn(() => {
    throw new Error('score-classifier invoked the model client');
  }),
  train: vi.fn(() => {
    throw new Error('score-classifier invoked train()');
  }),
}));
vi.mock('../src/cli/runner.js', () => ({ createCommandRunner: spies.createCommandRunner }));
vi.mock('../src/cli/model.js', () => ({ createModelClient: spies.createModelClient }));
vi.mock('../src/train.js', () => ({ train: spies.train }));

beforeEach(() => {
  spies.createCommandRunner.mockClear();
  spies.createModelClient.mockClear();
  spies.train.mockClear();
});

function expectNoRunnerOrModel(): void {
  expect(spies.createCommandRunner).not.toHaveBeenCalled();
  expect(spies.createModelClient).not.toHaveBeenCalled();
  expect(spies.train).not.toHaveBeenCalled();
}

async function writeJsonFixture(result: unknown, expected: unknown) {
  const dir = await mkdtemp(join(tmpdir(), 'autoimprove-classifier-'));
  const resultPath = join(dir, 'result.json');
  const expectedPath = join(dir, 'expected.json');
  await writeFile(resultPath, JSON.stringify(result), 'utf8');
  await writeFile(expectedPath, JSON.stringify(expected), 'utf8');
  return { resultPath, expectedPath };
}

describe('score-classifier CLI', () => {
  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.5.2).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('scores result and expected JSON files with an optional k', async () => {
    const fixture = await writeJsonFixture(
      {
        schema_version: 1,
        kind: 'ranking',
        items: [{ id: 'known', score: 1, confidence: 0.9, evidence_refs: ['source'] }],
      },
      {
        schema_version: 1,
        kind: 'ranking',
        required_ids: ['known'],
        binary_labels: { known: true },
      },
    );
    const io = captureIo();
    const code = await runCli(
      [
        'score-classifier',
        '--result',
        fixture.resultPath,
        '--expected',
        fixture.expectedPath,
        '--k',
        '5',
      ],
      io,
    );
    expect(code).toBe(0);
    expect(io.errs).toEqual([]);
    const score = JSON.parse(io.outs.at(-1) ?? '{}') as Record<string, unknown>;
    expect(score).toMatchObject({ hard: 1, trajectory: expect.any(String) });
    expect(score['metrics']).toMatchObject({ kind: 'ranking', k: 5 });
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.5.5).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('prints a failure reason for a valid failed result', async () => {
    const fixture = await writeJsonFixture(
      {
        schema_version: 1,
        kind: 'boolean',
        decision: false,
        confidence: 0.7,
        evidence_refs: [],
      },
      { schema_version: 1, kind: 'boolean', label: true },
    );
    const io = captureIo();
    expect(
      await runCli(
        [
          'score-classifier',
          '--result',
          fixture.resultPath,
          '--expected',
          fixture.expectedPath,
        ],
        io,
      ),
    ).toBe(0);
    expect(JSON.parse(io.outs[0] ?? '{}')).toMatchObject({
      hard: 0,
      failReason: expect.any(String),
    });
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.5.6).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('reports schema paths and rejects an invalid k with exit 2', async () => {
    const fixture = await writeJsonFixture(
      {
        schema_version: 1,
        kind: 'boolean',
        decision: true,
        confidence: 2,
        evidence_refs: [],
      },
      { schema_version: 1, kind: 'boolean', label: true },
    );
    const invalidResult = captureIo();
    expect(
      await runCli(
        [
          'score-classifier',
          '--result',
          fixture.resultPath,
          '--expected',
          fixture.expectedPath,
        ],
        invalidResult,
      ),
    ).toBe(2);
    expect(invalidResult.errs.join('\n')).toContain('$.confidence');

    const invalidK = captureIo();
    expect(
      await runCli(
        [
          'score-classifier',
          '--result',
          fixture.resultPath,
          '--expected',
          fixture.expectedPath,
          '--k',
          '0',
        ],
        invalidK,
      ),
    ).toBe(2);
    expect(invalidK.errs.join('\n')).toContain('--k');
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.5.4).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('prints hard, soft, trajectory, and metrics in one final JSON object', async () => {
    const fixture = await writeJsonFixture(
      {
        schema_version: 1,
        kind: 'boolean',
        decision: true,
        confidence: 0.8,
        evidence_refs: ['source-a'],
      },
      { schema_version: 1, kind: 'boolean', label: true },
    );
    const io = captureIo();
    expect(
      await runCli(
        ['score-classifier', '--result', fixture.resultPath, '--expected', fixture.expectedPath],
        io,
      ),
    ).toBe(0);
    expect(io.outs).toHaveLength(1);
    const score = JSON.parse(io.outs[0] ?? '{}') as Record<string, unknown>;
    expect(score['hard']).toBe(1);
    expect(score['soft']).toBeCloseTo(0.96);
    expect(typeof score['trajectory']).toBe('string');
    expect(score['metrics']).toMatchObject({
      kind: 'boolean',
      accuracy: 1,
      positiveProbability: 0.8,
    });
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.5.6).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('exits 2 with usage when a required argument is missing or a flag is unknown', async () => {
    const fixture = await writeJsonFixture(
      { schema_version: 1, kind: 'boolean', decision: true, confidence: 1, evidence_refs: [] },
      { schema_version: 1, kind: 'boolean', label: true },
    );
    const cases: readonly string[][] = [
      ['score-classifier'],
      ['score-classifier', '--result', fixture.resultPath],
      ['score-classifier', '--expected', fixture.expectedPath],
      [
        'score-classifier',
        '--result',
        fixture.resultPath,
        '--expected',
        fixture.expectedPath,
        '--verbose',
      ],
    ];
    for (const argv of cases) {
      const io = captureIo();
      expect(await runCli(argv, io)).toBe(2);
      expect(io.errs.join('\n')).toContain('Usage: autoimprove train');
      expect(io.outs).toEqual([]);
    }
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.5.3, AIMP-003.5.6).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('exits 2 for an unreadable file, malformed JSON, and mismatched modes', async () => {
    const fixture = await writeJsonFixture(
      { schema_version: 1, kind: 'boolean', decision: true, confidence: 1, evidence_refs: [] },
      { schema_version: 1, kind: 'boolean', label: true },
    );
    const dir = await mkdtemp(join(tmpdir(), 'autoimprove-classifier-'));
    const malformedPath = join(dir, 'malformed.json');
    await writeFile(malformedPath, '{"schema_version": 1,', 'utf8');
    const missingPath = join(dir, 'absent.json');
    const rankingExpectedPath = join(dir, 'ranking-expected.json');
    await writeFile(
      rankingExpectedPath,
      JSON.stringify({ schema_version: 1, kind: 'ranking', required_ids: ['a'] }),
      'utf8',
    );

    const unreadable = captureIo();
    expect(
      await runCli(
        ['score-classifier', '--result', missingPath, '--expected', fixture.expectedPath],
        unreadable,
      ),
    ).toBe(2);
    expect(unreadable.errs.join('\n')).toContain('cannot read JSON file');

    const malformed = captureIo();
    expect(
      await runCli(
        ['score-classifier', '--result', malformedPath, '--expected', fixture.expectedPath],
        malformed,
      ),
    ).toBe(2);
    expect(malformed.errs.join('\n')).toContain('invalid JSON');

    const mismatch = captureIo();
    expect(
      await runCli(
        ['score-classifier', '--result', fixture.resultPath, '--expected', rankingExpectedPath],
        mismatch,
      ),
    ).toBe(2);
    expect(mismatch.errs.join('\n')).toContain('$.kind');
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.5.7).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('invokes neither a model nor a task runner, on success or on failure', async () => {
    const fixture = await writeJsonFixture(
      { schema_version: 1, kind: 'boolean', decision: true, confidence: 1, evidence_refs: [] },
      { schema_version: 1, kind: 'boolean', label: false },
    );
    const ok = captureIo();
    expect(
      await runCli(
        ['score-classifier', '--result', fixture.resultPath, '--expected', fixture.expectedPath],
        ok,
      ),
    ).toBe(0);
    expectNoRunnerOrModel();

    const bad = captureIo();
    expect(await runCli(['score-classifier'], bad)).toBe(2);
    expectNoRunnerOrModel();
  });
});

// PINNED REQUIREMENT TESTS. Tests below marked with a HARD REQUIREMENT
// comment validate docs/requirements/AIMP-003-classifier-results.md. To change one,
// amend AIMP-003 FIRST, then update the test in the same change.
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { runCli } from '../src/cli/main.js';
import { captureIo } from './cli-helpers.js';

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
});

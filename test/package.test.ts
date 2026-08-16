// PINNED REQUIREMENT TESTS. Tests below marked with a HARD REQUIREMENT
// comment validate docs/requirements/AIMP-001-core-loop.md. To change one,
// amend AIMP-001 FIRST, then update the test in the same change.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CLASSIFIER_RESULT_V1_SCHEMA,
  OPTIMIZER_SYSTEM,
  reflectPrompt,
  mergePrompt,
  selectPrompt,
} from '../src/index.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as Record<
  string,
  unknown
>;
const promptsSource = readFileSync(join(root, 'src', 'prompts.ts'), 'utf8');
const schemaWriterSource = readFileSync(join(root, 'scripts', 'write-classifier-schema.mjs'), 'utf8');
// Empty string when the subpath export is absent, so the pin below fails loudly
// instead of throwing at module load.
const schemaExportTarget =
  (packageJson['exports'] as Record<string, string>)['./schemas/classifier-result-v1.json'] ?? '';

describe('package self-containment', () => {
  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-001.2.2).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('declares zero runtime dependencies', () => {
    expect(packageJson['dependencies']).toBeUndefined();
    expect(packageJson['peerDependencies']).toBeUndefined();
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-001.2.3).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('publishes only dist, README, and LICENSE', () => {
    expect(packageJson['files']).toEqual(['dist', 'README.md', 'LICENSE']);
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.2.2).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('exports the generated classifier schema from the dist package files', () => {
    expect(schemaExportTarget).toBe('./dist/schemas/classifier-result-v1.schema.json');
    expect(packageJson['files']).toContain('dist');
    expect(packageJson['scripts']).toMatchObject({
      build: expect.stringContaining('write-classifier-schema.mjs'),
    });
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.2.2).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('writes the schema to exactly the path the package export resolves to', () => {
    // Static, non-mutating pin: the writer's output URL and the package export
    // target must name the same file, so a stale artifact on disk can never
    // hide a writer that emits somewhere else. Both sides are derived, not
    // duplicated: changing either one alone fails this test.
    const relativeTarget = schemaExportTarget.replace(/^\.\//, '');
    expect(schemaWriterSource).toContain(`'../${relativeTarget}'`);
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-003.2.2, AIMP-003.2.3).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('keeps the generated schema file identical to the exported constant', () => {
    // Read-only: the `pretest` hook builds the artifact on every `npm test`, so
    // it is present even on a clean checkout. This test never builds; it only
    // compares.
    const artifactPath = join(root, schemaExportTarget);
    expect(
      existsSync(artifactPath),
      `${schemaExportTarget} is missing; \`npm test\` builds it through the \`pretest\` hook`,
    ).toBe(true);
    expect(JSON.parse(readFileSync(artifactPath, 'utf8'))).toEqual(CLASSIFIER_RESULT_V1_SCHEMA);
  });

  // THIS TEST VALIDATES A HARD REQUIREMENT (AIMP-001.2.1).
  // YOU MUST NOT MODIFY THIS TEST UNLESS THE REQUIREMENT CHANGES.
  it('embeds all optimizer prompts as TypeScript constants with no file loading', () => {
    // The prompts module must never read prompt text from disk.
    expect(promptsSource).not.toMatch(/node:fs|readFile|createReadStream/);
    expect(promptsSource).toContain('export const OPTIMIZER_SYSTEM = `');

    // The exported constants and builders work with no filesystem access.
    expect(typeof OPTIMIZER_SYSTEM).toBe('string');
    expect(OPTIMIZER_SYSTEM.length).toBeGreaterThan(0);
    const result = { id: 't1', hard: 0 as const, soft: 0.2, trajectory: 'transcript' };
    expect(reflectPrompt({ skill: '# S', results: [result], kind: 'failure' })).toContain('# S');
    expect(mergePrompt({ skill: '# S', edits: [{ op: 'add', text: 'x' }] })).toContain('# S');
    expect(
      selectPrompt({ skill: '# S', edits: [{ op: 'add', text: 'x' }], budget: 1 }),
    ).toContain('AT MOST 1');
  });
});

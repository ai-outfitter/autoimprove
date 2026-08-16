import { mkdir, writeFile } from 'node:fs/promises';

import { CLASSIFIER_RESULT_V1_SCHEMA } from '../dist/classifier.js';

await mkdir(new URL('../dist/schemas/', import.meta.url), { recursive: true });
await writeFile(
  new URL('../dist/schemas/classifier-result-v1.schema.json', import.meta.url),
  `${JSON.stringify(CLASSIFIER_RESULT_V1_SCHEMA, null, 2)}\n`,
  'utf8',
);

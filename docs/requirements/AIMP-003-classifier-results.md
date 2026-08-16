# AIMP-003: Classifier Results and Scoring

## Overview

The classifier contract gives an agent one provider-independent output format.
It supports a boolean decision or a ranked list. The contract also provides
deterministic evaluation against hidden expected labels. Confidence is a
probability. Confidence does not prove that a result is correct.

Scope: the classifier types, JSON Schema, runtime validation, deterministic
scoring, batch metrics, package exports, and the `score-classifier` CLI command.
The training loop stays in scope under AIMP-001. The `train` CLI command stays
in scope under AIMP-002.

Amendment rules: tests here carry a traceability comment. Amend this document
FIRST, in the same change or an earlier change, before you modify a pinned test.
AIMP-001.8 governs this document unchanged.

## Requirements

### AIMP-003.1: Result Contract

1. `ClassifierResultV1` MUST be a discriminated union with `schema_version: 1` and a `kind` of `boolean` or `ranking`.
2. A boolean result MUST contain `decision`, `confidence`, and `evidence_refs`.
3. A ranking result MUST contain `items`. Each item MUST contain `id`, `score`, `confidence`, and `evidence_refs`.
4. Each `confidence` and `score` MUST be a finite number from 0 through 1.
5. Each `evidence_refs` array MUST contain unique strings.
6. Ranking item identifiers MUST be unique. Ranking items MUST use descending score order. Items with equal scores MAY use any order.
7. The result contract MUST reject unknown properties at every object level.
8. Each evaluation MUST use one result mode. A result MUST NOT require fields from the other mode.

### AIMP-003.2: Schema and Runtime Validation

1. The package MUST export a Draft 2020-12 JSON Schema for `ClassifierResultV1`.
2. The schema MUST use a stable `$id`. The package MUST expose the schema through the `./schemas/classifier-result-v1.json` package subpath.
3. The npm package MUST include the schema under its existing `dist` files allowlist.
4. Runtime validation MUST enforce all rules in AIMP-003.1, including rules that JSON Schema cannot express. The property allowlist that runtime validation applies to each result object MUST be bound to the exported schema: it MUST derive from the schema, or a test MUST compare it against the schema `properties` and `required` of that object. Every schema `properties` key MUST also appear in that object's `required` list.
5. Runtime validation MUST NOT add a runtime dependency.
6. A validation failure MUST identify the first invalid field with a JSON-style path.

### AIMP-003.3: Expected Labels and Single-Result Scoring

1. `ClassifierExpectedV1` MUST be a discriminated union that matches the boolean and ranking result modes.
2. A boolean expected label MUST contain a boolean `label`.
3. A ranking expected label MUST contain unique `required_ids`. It MAY contain relevance grades and binary labels by item identifier. Each relevance grade MUST be a finite number from 0 through 1000. The upper cap keeps the exponential gain `2^grade` finite, so every derived score stays finite. Parsing MUST reject a grade above the cap, and any published expected-label schema MUST state the same cap.
4. A scorer MUST reject a result and expected label when their modes differ.
5. For a boolean result, the positive-class probability MUST be `confidence` when `decision` is true. It MUST be `1 - confidence` when `decision` is false.
6. Boolean accuracy MUST be 1 for a correct decision and 0 for an incorrect decision. Boolean Brier score MUST be `(positive_probability - numeric_label)^2`.
7. A boolean score MUST set `hard` to accuracy. It MUST set `soft` to `1 - Brier`.
8. A ranking score MUST use `k` from `ClassifierEvalConfigV1`. The default value of `k` MUST be 20. `k` MUST be a positive integer.
9. Ranking Recall@k MUST divide the required identifiers in the first k items by all required identifiers. Recall@k MUST be 1 when `required_ids` is empty.
10. Ranking reciprocal rank MUST be the reciprocal position of the first required identifier. It MUST be 0 when no required identifier occurs.
11. Ranking nDCG@k MUST use the supplied relevance grades. A required identifier without an explicit grade MUST have grade 1. Any other identifier without a grade MUST have grade 0. nDCG@k MUST be 1 when the ideal DCG is 0.
12. Per-item Brier MUST use only returned items that have binary labels. The calibration term MUST be `1 - mean Brier` when one or more returned items have a binary label. It MUST be 0 when none of the returned items has a binary label, whether or not the expected label carries binary labels for other identifiers.
13. A ranking score MUST set `hard` to 1 only when all required identifiers occur in the first k items.
14. A ranking score MUST set `soft` to `0.50 * Recall@k + 0.30 * nDCG@k + 0.20 * calibration_term`.
15. Scoring MUST be deterministic and MUST NOT treat confidence as correctness without a known label.

### AIMP-003.4: Batch Metrics

1. Boolean batch aggregation MUST report accuracy, precision, recall, F1, and mean Brier.
2. Precision, recall, and F1 MUST be 0 when their denominator is 0.
3. Ranking batch aggregation MUST report mean Recall@k, MRR, and mean nDCG@k. It MUST report mean Brier when at least one labeled item exists. Ranking mean Brier MUST be the mean per-item Brier over all labeled returned items across the batch: each case contributes its own mean Brier weighted by that case's labeled-item count, and the total divides by the labeled-item count of the whole batch. A case with more labeled items MUST therefore carry more weight than a case with fewer labeled items.
4. An empty batch MUST report 0 for each required mean metric. Boolean batch aggregation MUST always report mean Brier, including 0 for an empty batch. Only ranking batch aggregation MUST omit mean Brier, and only when no labeled item exists.

### AIMP-003.5: CLI Adapter

1. The CLI MUST preserve the `train` command without a behavior change.
2. The CLI MUST add `score-classifier --result <json> --expected <json> [--k N]`.
3. The CLI MUST read each JSON argument as a file path.
4. A successful score MUST print one final JSON object that contains `hard`, `soft`, `trajectory`, and compatible classifier metrics.
5. A valid result that fails the expected test MUST include `failReason`.
6. A usage, JSON, validation, or scoring error MUST print a clear message and exit with code 2.
7. The command MUST NOT invoke a model or a task runner.

### AIMP-003.6: Package and Governance

1. The package root MUST export the classifier types, validators, scorers, and batch aggregators.
2. The package MUST continue to declare zero runtime dependencies.
3. Tests that validate this document MUST carry the AIMP-001.8 traceability banner with an AIMP-003 requirement identifier.
4. Requirement identifiers in this document MUST NOT change after a test or review rule refers to them.

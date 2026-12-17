# Runner candidate implementation notes

The candidate's source-row execution-metric mapping is an explicit review input, not a parser inference.

Example review mapping:
- Source row 2: BFit metric `loaded-repetitions`
- Source row 3: BFit metric `repetitions`

The parser's original `metric` remains on the source movement for provenance. The runner consumes `executionMetric` or the review map keyed by `sourceRow`. Unsupported or absent mappings hold the session. A future UI must display the source movement, prescription and proposed BFit metric together so the user can correct the mapping before saving.

The current candidate is pure and in-memory. The local authority adapter, stable ID allocation, persisted attempt schema, offline package integration and Progress read model are still unimplemented.

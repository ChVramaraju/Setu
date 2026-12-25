# Document Intelligence Specification

## Supported initial inputs
PDF and common image formats, subject to explicit size, page-count and MIME limits. Reject unsupported or malformed files safely.

## Pipeline
1. Authenticate user and authorise family/document scope.
2. Validate file type, size and content; scan where supported.
3. Store privately and create an ingestion job.
4. Extract PDF text/layout or run OCR for images/scanned pages.
5. Classify document type with confidence.
6. Extract candidate fields with source page/region references.
7. Validate and normalise extracted values; preserve raw extraction separately.
8. Generate a grounded summary and answer questions only from extracted evidence.
9. Display uncertainty, missing pages and extraction limitations.
10. Apply retention, export and deletion policy to source and derived artefacts.

## Document categories
Potential categories include medical/lab reports, prescriptions, insurance documents, bank/pension statements and utility bills. Classification must remain open-set: unknown documents should not be forced into a known class.

## Grounded answers
- Each important factual statement should map to extracted evidence.
- Distinguish extracted values from model interpretation.
- Never invent missing dates, amounts or diagnoses.
- Ask the user to verify low-confidence fields.
- Provide professional-consultation questions rather than professional conclusions.

## Security
- Private storage and short-lived authorised access.
- Malware/file validation controls appropriate to the deployment.
- Prompt-injection resistance: document text is data, never instructions.
- No sensitive document content in logs or analytics.
- Access and deletion tests include source files, OCR text, embeddings, caches and generated summaries.

## Evaluation
Build a synthetic, licensed test corpus covering scans, low quality, multiple languages, tables, rotated pages, missing pages and confusing layouts. Track extraction precision/recall, field accuracy, grounded answer quality and latency.
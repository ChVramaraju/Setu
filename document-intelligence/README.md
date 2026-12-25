# Document Intelligence

Owns reusable document ingestion and understanding pipelines.

## Responsibilities
- File validation and safe ingestion.
- PDF parsing and OCR.
- Layout and field extraction.
- Document classification.
- Embedding and authorised retrieval.
- Grounded summarisation and question answering.
- Evaluation datasets and regression reports.

## Boundaries
The API owns user-facing authorisation and workflow status. The ML worker executes long-running jobs. This package must not bypass storage permissions or log sensitive document contents. See [Document Intelligence Specification](../docs/DOCUMENT_INTELLIGENCE.md).
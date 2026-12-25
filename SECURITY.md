# Security Policy

## Reporting
Do not publish exploitable vulnerability details in public issues. Report suspected security issues privately to the repository owner through GitHub's available private vulnerability reporting mechanism, if enabled. Include affected component, impact, reproduction steps and suggested mitigation without sharing real user secrets or personal data.

## Sensitive data
Never commit passwords, API keys, service-role keys, tokens, private URLs, family recordings, real documents, phone numbers or personal conversations. If a secret is committed, revoke/rotate it immediately; deleting it in a later commit does not make it safe.

## Security expectations
- Authentication and server-side family/item authorisation.
- Least privilege and deny-by-default access.
- Private object storage and short-lived authorised links.
- Input validation, upload limits and safe file handling.
- Prompt-injection resistance and constrained AI tools.
- Dependency and secret scanning.
- Auditability for sensitive actions.
- Data retention, export and deletion controls.

## Scope
This policy is an engineering baseline, not a compliance certification. Report security concerns promptly and avoid testing against real users or production data without permission.
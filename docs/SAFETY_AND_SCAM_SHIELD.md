# Safety and Scam Shield Specification

## Purpose
Help families understand suspicious communications and choose safer next steps without presenting AI output as a definitive verdict.

## Inputs
User-submitted message text, URL string or screenshot/image. Do not automatically open links or execute downloaded content.

## Signals
- Impersonation and spoofing indicators.
- Artificial urgency, threats or secrecy demands.
- OTP/PIN/password or credential requests.
- Payment, gift-card or unusual transfer pressure.
- Suspicious domains, mismatched brand names or shortened URLs.
- Requests to install remote-access software.
- Inconsistent contact details and unexpected attachments.

Signals are evidence to explain, not proof by themselves.

## Output
- Calibrated risk description.
- Specific observed signals.
- What could not be verified.
- Safe next steps, such as independently using an official app/site/phone number.
- Optional user-approved trusted-contact share.

## Prohibited behaviour
- Never request passwords, OTPs, PINs or full payment credentials.
- Never claim a message is guaranteed safe.
- Never automatically forward content, contact a bank/police or block a caller.
- Do not shame or blame the person who received a suspicious message.

## Evaluation
Use curated and synthetic examples, benign hard negatives, regional-language variants and adversarial examples. Measure false positives, false negatives, calibration and explanation usefulness. Provide a clear route to human verification.
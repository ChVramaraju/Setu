# Setu Feature Specification

**Status:** Product scope draft for team review.  
**Rule:** Every feature below is planned until its implementation passes acceptance tests.

## 1. Universal Setu Voice Companion
### Capabilities
- User-started live voice session and alternative push-to-talk.
- Text conversation mode and switching between voice/text.
- Streaming transcript, assistant response playback and conversation history.
- Pause, mute, repeat, end, reconnect and error recovery.
- Turn-taking and interruption only where the transport/provider supports it.
- Manual language selection and automatic detection where verified.
- Compact assistant orb and expanded conversation view.
- Visible listening/speaking/processing/paused indicators.
- Context-aware actions constrained by user identity and permissions.
### Acceptance
- User must explicitly start microphone capture.
- A persistent visible indicator is shown while capture is active.
- Session end stops capture and releases resources.
- Permission denial, device loss, network loss and provider failure are handled.
- No claim that microphone capture survives browser closure/suspension.
- Text alternative remains usable.

## 2. Family Connect
### Capabilities
- Family creation, invitation and membership.
- Role-aware family feed and updates.
- Voice and text messages; original audio playback.
- Speech transcription and translated display.
- Broadcasts and announcements with sender confirmation.
- Birthday, anniversary and event timeline.
- Notifications and preferences.
- Search over authorised content.
### Acceptance
- Only authorised members can access family content.
- Original audio and original transcript remain distinguishable from translations.
- Broadcast recipient list and content are shown before send.

## 3. Family Memory and Commitment Engine
### Capabilities
- Capture candidate commitments from voice/text.
- Extract task, owner, due date, context and source reference.
- Ask clarifying questions when owner/date/task is ambiguous.
- Confirm before creating or sharing a commitment when needed.
- Pending, completed, postponed and cancelled states.
- One-time and recurring reminders.
- Shared tasks, appointments, travel and household requests.
- User-approved contextual/location reminders where supported.
### Acceptance
- Extracted commitments retain source/provenance.
- No silent creation for ambiguous or consequential tasks.
- Timezone is explicit and recurrence is tested.
- Reminder delivery failures are visible and retry-safe.

## 4. Pre-Call Briefing
### Inputs
- Authorised pending commitments.
- Unheard messages and relevant updates.
- Upcoming events and appointments.
- Previous follow-ups and user-selected notes.
### Output
- Concise summary, priority items and optional conversation starters.
- Distinguish confirmed information, stale data and suggestions.
### Acceptance
- Never include content the caller is not authorised to see.
- Every factual item links to a source or record.
- Missing data is stated; no invented family facts.
- User can refresh, dismiss or open the source item.

## 5. Scam Shield
### Capabilities
- User-submitted text, URL and image/screenshot analysis.
- Signals for impersonation, urgency, payment pressure, credential requests and suspicious domains.
- Risk level with explanation, evidence and uncertainty.
- Safe next-step guidance and official-channel verification advice.
- User-approved sharing with a trusted family member.
- Incident history and digital-safety learning.
### Acceptance
- No binary guarantee that a message is safe or fraudulent.
- Never request OTP, PIN, password or full payment credentials.
- No automatic bank/police contact or message forwarding.
- URL opening is not required for basic analysis; fetched content is treated as untrusted.
- False-positive and false-negative evaluation is documented.

## 6. Smart Document Companion
### Capabilities
- Secure PDF/image upload with size/type validation.
- OCR, layout extraction and document classification.
- Plain-language summaries and supported-language translation.
- Extract visible dates, names, amounts and deadlines.
- Grounded question answering and multi-document comparison.
- Saved document vault with access controls.
- Questions to discuss with a qualified professional.
### Acceptance
- Answers cite page/region or extracted evidence where possible.
- Low-confidence extraction is flagged.
- No medical diagnosis or professional legal/financial advice.
- Sensitive documents are private by default and deletable.

## 7. Family Memory Vault
### Capabilities
- Record/upload original family audio.
- Preserve original media and source metadata.
- Transcription, translation and searchable metadata.
- Recipes, traditions, stories, family history and collections.
- Timeline, tags, people and topic organisation.
- Permission-controlled sharing, export and deletion.
### Acceptance
- Original recording is never overwritten by generated audio.
- Consent and contributor identity are recorded.
- Search results obey family and item-level permissions.

## 8. StoryWorld
### Capabilities
- Story recording/import and preservation.
- Transcript review and correction.
- Translation while retaining original text/audio.
- Scene segmentation and storyboard review.
- Illustration generation/selection.
- Narrated, subtitled motion-story/video and readable storybook.
- Family library, sharing permissions and playback.
### Acceptance
- Storyteller can review transcript/storyboard before generation.
- Meaning, ending and moral are not silently changed.
- AI-imagined extensions are clearly labelled.
- Synthetic or cloned voice requires explicit consent and labelling.
- Media generation provider, source assets and processing status are recorded.
- MVP may use illustrated scenes with camera motion; cinematic generative video is not assumed.

## 9. Family Fun and Care
### Capabilities
- Family quizzes, trivia, Guess Who and memory games.
- Regional-language activities and voice-led storytelling games.
- Age-appropriate child experiences and guardian controls.
- Birthday/celebration reminders and weekly highlights.
- Family calendar, appointments, travel and household tasks.
- Bills/payment reminders without handling payment credentials.
- Trusted contacts and user-initiated emergency assistance.
- Explicitly consented location sharing.
### Acceptance
- Child experiences are age-appropriate and guardian-controlled.
- No automatic emergency-detection claim.
- Location access is opt-in, scoped and revocable.

## 10. Accessibility, personalisation and privacy
- Adjustable text, contrast and readable touch targets.
- Keyboard and screen-reader support.
- Reduced motion and low-bandwidth fallbacks.
- Simplified mode and voice/text alternatives.
- Language, theme, notification and voice preferences.
- Family roles, consent, privacy export and deletion.
### Acceptance
- Core tasks can be completed without voice.
- WCAG 2.2 AA is the target for applicable UI flows.
- Sensitive actions are auditable and revocable.

## Cross-feature quality requirements
- Authentication and server-side authorisation.
- Idempotent background jobs and safe retries.
- Clear pending/success/failed states.
- Rate limits, abuse controls and provider timeouts.
- Observability without logging unnecessary personal data.
- Test fixtures contain synthetic data only.
- Feature status must distinguish mock, beta and verified production behaviour.

## Prioritisation
**P0 foundation:** identity, family membership/permissions, shared contracts, voice session foundation, basic family messages, reminders, pre-call briefing.  
**P1 differentiators:** multilingual workflows, Scam Shield, Document Companion, Memory Vault.  
**P2 rich experiences:** StoryWorld rendering, family games, advanced calendar/care workflows.  
Priorities may change after judging requirements, API feasibility and team capacity; scope changes must be recorded.
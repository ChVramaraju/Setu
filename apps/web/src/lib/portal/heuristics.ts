import type { SupportedLocale } from "@setu/shared-types";
import type {
  BriefingItem,
  DocumentRecord,
  PortalSnapshot,
  ScamCheckRecord,
} from "./types";

/**
 * Transparent, deterministic local helpers.
 * Used ONLY when server-side Sarvam credentials aren't configured yet, and
 * always labelled honestly (`local-heuristic` / `local-extraction` / `local-orchestrator`).
 * Zero fabricated fraud verdicts, medical diagnoses, or invented family facts.
 */

export function analyzeSuspiciousContent(
  rawText: string,
  imagePreviewName?: string,
): Omit<ScamCheckRecord, "id" | "createdAt" | "sharedWithMemberName"> {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const indicators: string[] = [];
  let score = 0;

  if (/\b(otp|one[- ]time password|pin|cvv|password|mpin)\b/.test(lower)) {
    score += 3;
    indicators.push("Asks for or mentions a sensitive OTP, PIN, CVV, or password.");
  }
  if (/\b(kyc|account (will be |has been )?(blocked|suspended|frozen)|reactivate|verify immediately)\b/.test(lower)) {
    score += 2;
    indicators.push("Claims urgent KYC verification or imminent account blocking.");
  }
  if (/\b(digital arrest|police|cbi|customs|court warrant|legal action|arrest warrant)\b/.test(lower)) {
    score += 3;
    indicators.push("Uses intimidation or 'digital arrest' / authority-impersonation language.");
  }
  if (/\b(urgent|immediately|within \d+ (hour|min)|last chance|act now|expires today)\b/.test(lower)) {
    score += 1;
    indicators.push("Creates strong urgency or time pressure to rush your decision.");
  }
  if (/(https?:\/\/|www\.|bit\.ly|tinyurl|t\.co|rb\.gy|\.xyz|\.top|\.click)/i.test(text)) {
    score += 2;
    indicators.push("Contains an external link or shortened URL that should not be tapped blindly.");
  }
  if (/\b(upi|transfer|pay now|send money|processing fee|lottery|prize|winner|refund link)\b/.test(lower)) {
    score += 2;
    indicators.push("Requests money transfer, fee payment, or promises unexpected rewards.");
  }
  if (/\b(sbi|hdfc|icici|axis|lic|income tax|epfo|aadhaar|pan)\b/.test(lower) && score > 0) {
    indicators.push("Mentions a known bank, insurer, or government institution alongside warning signals.");
  }

  const riskLevel: ScamCheckRecord["riskLevel"] =
    score >= 4 ? "high" : score >= 2 ? "caution" : "low";

  const explanation =
    riskLevel === "high"
      ? "Multiple common scam warning signs appear in this text. Pause before replying, clicking any link, or sharing personal details."
      : riskLevel === "caution"
        ? "Some cautious patterns appeared in this text. Verify independently using the official app, website, or phone number printed on your card or policy."
        : "No obvious high-risk scam phrasing matched our local checklist. Even so, automated checks cannot guarantee safety — stay careful with unexpected links or payment requests.";

  const safeNextSteps = [
    "Never share OTPs, UPI PINs, CVVs, or banking passwords with anyone.",
    "Do not tap links inside unexpected SMS or WhatsApp messages.",
    "Verify directly through the official app or helpline printed on your card or document.",
    "If unsure, consider sharing this check with a trusted family member before acting.",
  ];

  return {
    submittedText: text,
    imagePreviewName,
    riskLevel,
    indicators:
      indicators.length > 0
        ? indicators
        : ["No specific high-risk phrases detected in the local checklist."],
    explanation,
    safeNextSteps,
    analysisSource: "local-heuristic",
  };
}

export function extractDocumentInsights(
  fileName: string,
  fileType: string,
  fileSizeBytes: number,
  rawText: string,
  visibility: "private" | "family" = "private",
): Omit<DocumentRecord, "id" | "createdAt"> {
  const lower = `${fileName} ${rawText}`.toLowerCase();
  let category: DocumentRecord["category"] = "general";
  if (/(lab|blood|rx|prescription|clinic|hospital|doctor|hb|glucose|mg\/dl|report)/.test(lower)) {
    category = "medical";
  } else if (/(lic|policy|insurance|premium|sum assured|maturity|nominee)/.test(lower)) {
    category = "insurance";
  } else if (/(pension|ppo|epfo|annuity|retirement)/.test(lower)) {
    category = "pension";
  } else if (/(bank|statement|ifsc|account|neft|upi|balance)/.test(lower)) {
    category = "bank";
  } else if (/(electricity|bill|water|broadband|gas|due date|kwh)/.test(lower)) {
    category = "utility";
  } else if (/(notice|order|letter|department|office)/.test(lower)) {
    category = "notice";
  }

  const dateMatches = Array.from(
    new Set(
      rawText.match(
        /\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{2,4})\b/gi,
      ) ?? [],
    ),
  ).slice(0, 8);

  const amountMatches = Array.from(
    new Set(
      rawText.match(/(?:₹|Rs\.?\s*|INR\s*|\$)\s*\d[\d,]*(?:\.\d{1,2})?/gi) ?? [],
    ),
  ).slice(0, 8);

  const trimmed = rawText.trim();
  const plainSummary =
    trimmed.length > 0
      ? `Local text extraction scanned ${trimmed.split(/\s+/).length} words and classified this as a ${category} document. Found ${dateMatches.length} visible date(s) and ${amountMatches.length} visible amount(s). Full AI plain-language summarization will activate once Sarvam Vision/105B credentials are configured.`
      : `Stored file metadata for "${fileName}". Binary PDF/image OCR requires server-side Sarvam Vision / PyMuPDF processing; paste any text snippet to extract visible dates and amounts locally.`;

  const questionsByCategory: Record<DocumentRecord["category"], string[]> = {
    medical: [
      "Which values fall outside the lab's printed reference range?",
      "Should any follow-up test or timing be discussed with the doctor?",
    ],
    prescription: [
      "Which timings (before/after meals) and durations should be confirmed with the pharmacist?",
      "Are there any potential interactions to ask the doctor about?",
    ],
    insurance: [
      "What is the exact next premium due date and grace period?",
      "Are nominee details and coverage exclusions up to date?",
    ],
    pension: [
      "Is the annual life-certificate submission date coming up?",
      "Does the credited amount match the latest revision slip?",
    ],
    bank: [
      "Are there any unfamiliar debits or recurring charges to confirm?",
      "What is the statement period and closing balance?",
    ],
    utility: [
      "Is the meter reading actual or estimated?",
      "What is the payment deadline before late fees apply?",
    ],
    identity: [
      "Are expiry dates, spelling, and address details completely accurate?",
      "Should a private encrypted copy be kept separate from family-shared items?",
    ],
    notice: [
      "What exact action or reply deadline is requested?",
      "How can I verify this notice directly through an official channel?",
    ],
    general: [
      "What key deadline or reference number should the family save?",
      "Which specialist should review uncertain terms if needed?",
    ],
  };

  return {
    fileName,
    fileType,
    fileSizeBytes,
    category,
    extractedText: trimmed,
    detectedDates: dateMatches,
    detectedAmounts: amountMatches,
    plainSummary,
    questionsForPro: questionsByCategory[category],
    visibility,
    sourceLabel: "local-extraction",
  };
}

export function buildPreCallBriefing(snapshot: PortalSnapshot): BriefingItem[] {
  const items: BriefingItem[] = [];

  snapshot.commitments
    .filter((c) => c.status === "pending")
    .slice(0, 4)
    .forEach((c) => {
      items.push({
        id: `b-c-${c.id}`,
        kind: "commitment",
        title: c.title,
        detail: `${c.ownerName} · Due: ${c.dueLabel}${c.requestedBy ? ` (requested by ${c.requestedBy})` : ""}`,
        source: c.sourceLabel,
        timestamp: c.createdAt,
        href: "/app/care",
        commitmentId: c.id,
      });
    });

  snapshot.messages
    .filter((m) => m.kind === "voice" && !m.heard)
    .slice(0, 3)
    .forEach((m) => {
      items.push({
        id: `b-v-${m.id}`,
        kind: "voice",
        title: `Unheard voice note from ${m.senderName}`,
        detail: m.translatedContent || m.content || "Audio message waiting in Family Connect.",
        source: "Family Connect",
        timestamp: m.createdAt,
        href: "/app/family",
      });
    });

  snapshot.events.slice(0, 3).forEach((ev) => {
    items.push({
      id: `b-e-${ev.id}`,
      kind: "event",
      title: ev.title,
      detail: `${ev.dateLabel} · ${ev.category}`,
      source: "Family Calendar",
      timestamp: ev.createdAt,
      href: "/app/care",
    });
  });

  snapshot.stories.slice(0, 2).forEach((st) => {
    items.push({
      id: `b-s-${st.id}`,
      kind: "memory",
      title: `${st.narratorName} shared "${st.title}"`,
      detail: st.summary || st.englishTranslation.slice(0, 120),
      source: "StoryWorld",
      timestamp: st.createdAt,
      href: "/app/storyworld",
    });
  });

  if (items.length > 0 && snapshot.stories[0]) {
    items.push({
      id: "b-starter-story",
      kind: "starter",
      title: `Conversation starter: Ask about "${snapshot.stories[0].title}"`,
      detail: `Let ${snapshot.stories[0].narratorName} know the family saved and loved listening to it.`,
      source: "Suggested from family context",
      href: "/app/storyworld",
    });
  }

  return items;
}

export function buildLocalAssistantReply(
  prompt: string,
  language: SupportedLocale,
  snapshot: PortalSnapshot,
): string {
  const lower = prompt.toLowerCase();

  if (/(call home|brief|before i call|update|today|happened)/.test(lower)) {
    const briefing = buildPreCallBriefing(snapshot);
    if (briefing.length === 0) {
      return language === "te-IN"
        ? "ప్రస్తుతం మీ కుటుంబ సర్కిల్‌లో పెండింగ్ రిమైండర్లు లేదా కొత్త సందేశాలు లేవు. మీరు హోమ్ లేదా కేర్ పేజీలో రిమైండర్ జోడించవచ్చు."
        : language === "hi-IN"
          ? "अभी आपके परिवार सर्कल में कोई लंबित वादे या नए संदेश नहीं हैं। आप केयर या फ़ैमिली पेज पर इन्हें जोड़ सकते हैं।"
          : "Your family circle has no pending commitments, unheard voice notes, or upcoming events yet. You can create a family, add a reminder, or record a story anytime.";
    }
    const summaryLines = briefing.slice(0, 4).map((b) => `• ${b.title}`);
    return `Here is your briefing from your authorised local workspace:\n${summaryLines.join("\n")}\n\nWould you like me to open any of these?`;
  }

  if (/(scam|fraud|otp|kyc|suspicious|link|phish|arrest|block)/.test(lower)) {
    const check = analyzeSuspiciousContent(prompt);
    return `Local heuristic check (${check.riskLevel.toUpperCase()} caution): ${check.explanation} Tip: never share OTPs, PINs, or passwords, and open Scam Shield for the full checklist.`;
  }

  if (/(story|grandma|ammamma|thatha|nana|sankranti|record)/.test(lower)) {
    if (snapshot.stories.length > 0) {
      const s = snapshot.stories[0];
      return `I found "${s.title}" narrated by ${s.narratorName} in StoryWorld. You can play the original preserved recording or read its transcript and translation in Memories → StoryWorld.`;
    }
    return "You haven't recorded a StoryWorld tale yet. Open StoryWorld to capture a grandparent's voice with explicit consent and preserve their original recording alongside a transcript and illustrated storyboard.";
  }

  if (/(remind|promise|grocer|medicine|doctor|appointment|task|commitment)/.test(lower)) {
    const pending = snapshot.commitments.filter((c) => c.status === "pending");
    if (pending.length > 0) {
      return `You currently have ${pending.length} pending item(s), including "${pending[0].title}" (${pending[0].dueLabel}). To add a new commitment with confirmation, open Reminders & Care.`;
    }
    return "You have no pending commitments saved yet. Open Reminders & Care to add a promise, appointment, or bill reminder — Setu always asks you to confirm uncertain dates.";
  }

  if (/(document|bill|insurance|lic|prescription|report|pdf)/.test(lower)) {
    return `You have ${snapshot.documents.length} document(s) in your private Documents workspace. Upload a file or paste text in Documents for local date/amount extraction (not medical, legal, or financial advice).`;
  }

  if (/(family|invite|member|circle)/.test(lower)) {
    const count = snapshot.members.length;
    return count > 0
      ? `Your family "${snapshot.family?.name ?? "Circle"}" currently includes ${count} member(s). Open Family to invite relatives with expiring links, manage permissions, or send voice/text notes.`
      : "Let's set up your Family Circle first. Open the Family destination to name your family space and invite relatives with secure, explicit acceptance.";
  }

  return language === "te-IN"
    ? "నేను వింటున్నాను! ప్రీ-కాల్ బ్రీఫింగ్, రిమైండర్లు, స్టోరీవరల్డ్ కథలు, డాక్యుమెంట్లు లేదా స్కామ్ షీల్డ్ గురించి నన్ను అడగవచ్చు. (గమనిక: పూర్తి Sarvam 105B AI కోసం API కీ కాన్ఫిగరేషన్ పెండింగ్‌లో ఉంది.)"
    : language === "hi-IN"
      ? "मैं सुन रही हूँ! आप प्री-कॉल ब्रीफिंग, रिमाइंडर, स्टोरीवर्ल्ड कहानियों, दस्तावेज़ों या स्कैम शील्ड के बारे में पूछ सकते हैं। (नोट: पूर्ण Sarvam 105B AI के लिए API कुंजी कॉन्फ़िगरेशन लंबित है।)"
      : "I'm listening! Ask me for a Pre-Call Briefing, today's reminders, a StoryWorld tale, help reading a document, or a quick Scam Shield check. (Running local orchestrator while Sarvam 105B credentials await configuration.)";
}

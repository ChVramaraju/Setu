from typing import Any

# Read-only cultural & digital-safety Family Fun activities (no PII stored).
FAMILY_FUN_ACTIVITIES: dict[str, Any] = {
    "quizzes": [
        {
            "id": "scam-digital-arrest",
            "question": {
                "en": "What should you do if a caller claims 'digital arrest' and demands money?",
                "hi": "यदि कोई कॉलर 'डिजिटल अरेस्ट' कहकर पैसे माँगे तो क्या करना चाहिए?",
                "te": "ఎవరైనా 'డిజిటల్ అరెస్ట్' అని చెప్పి డబ్బులు అడిగితే ఏమి చేయాలి?",
            },
            "options": {
                "en": [
                    "Hang up and verify via official helpline",
                    "Transfer a small deposit first",
                    "Share your OTP",
                ],
                "hi": [
                    "कॉल काटें और आधिकारिक हेल्पलाइन से जाँच करें",
                    "पहले थोड़ी राशि भेजें",
                    "OTP साझा करें",
                ],
                "te": [
                    "కాల్ కట్ చేసి అధికారిక హెల్ప్‌లైన్ ద్వారా నిర్ధారించండి",
                    "ముందు చిన్న మొత్తం పంపండి",
                    "OTP పంచుకోండి",
                ],
            },
            "correctIndex": 0,
        },
        {
            "id": "tradition-sankranti",
            "question": {
                "en": "Which ritual often starts Sankranti mornings across South India?",
                "hi": "दक्षिण भारत में संक्रांति की सुबह अक्सर किस परंपरा से शुरू होती है?",
                "te": "దక్షిణ భారతదేశంలో సంక్రాంతి ఉదయం సాధారణంగా ఏ సంప్రదాయంతో ప్రారంభమవుతుంది?",
            },
            "options": {
                "en": ["Drawing muggu / kolam patterns", "Sending bank PINs", "Skipping lunch"],
                "hi": ["रंगीन मुग्गु / कोलम बनाना", "बैंक पिन भेजना", "भोजन छोड़ना"],
                "te": ["రంగురంగుల ముగ్గులు వేయడం", "బ్యాంక్ పిన్ పంపడం", "భోజనం మానేయడం"],
            },
            "correctIndex": 0,
        },
    ],
    "guessWhoCards": [
        {
            "id": "clue-coffee",
            "clue": "Wakes up earliest for filter coffee and hums old radio songs.",
            "tip": "Ask who in your family matches this — grandparents often smile first!",
        },
        {
            "id": "clue-birthdays",
            "clue": "Remembers everyone's birthday without checking a phone calendar.",
            "tip": "Give your family's memory keeper a warm call tonight!",
        },
    ],
    "storyPrompts": [
        "What was the first home your family lived in, and what did the kitchen smell like?",
        "Which childhood festival memory still makes everyone laugh out loud?",
        "Who taught you your favourite family recipe, and what small trick made it special?",
    ],
}

STORYWORLD_PIPELINE_STEPS: list[tuple[str, str]] = [
    ("audio_received", "Audio received"),
    ("speech_transcription", "Speech transcription (Saaras)"),
    ("language_translation", "Language translation (Mayura)"),
    ("story_understanding", "Story understanding (Sarvam 105B)"),
    ("scene_generation", "Scene generation"),
    ("narration_generation", "Narration generation (Bulbul)"),
    ("final_published", "Final story published"),
]


def initial_story_steps(
    *,
    has_audio: bool,
    has_transcript: bool,
    has_translation: bool,
) -> list[dict[str, str]]:
    """Honest 7-step job breakdown: never fakes AI generation or final publishing."""
    statuses = {
        "audio_received": "completed" if has_audio else "pending",
        "speech_transcription": "completed" if has_transcript else "awaiting_backend",
        "language_translation": "completed" if has_translation else "awaiting_backend",
        "story_understanding": "awaiting_backend",
        "scene_generation": "pending",
        "narration_generation": "awaiting_backend",
        "final_published": "awaiting_backend",
    }
    return [
        {"step_key": key, "label": label, "status": statuses[key]}
        for key, label in STORYWORLD_PIPELINE_STEPS
    ]

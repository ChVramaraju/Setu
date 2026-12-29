"""StoryWorld pipeline steps and faithful motion-illustrated storyboard drafting."""

import re

STORYWORLD_PIPELINE_STEPS: list[tuple[str, str]] = [
    ("audio_received", "Audio received"),
    ("speech_transcription", "Speech transcription (Saaras)"),
    ("language_translation", "Language translation (Mayura)"),
    ("story_understanding", "Story understanding (Sarvam 105B)"),
    ("scene_generation", "Scene generation (motion-illustrated fallback)"),
    ("narration_generation", "Narration generation (Bulbul)"),
    ("final_published", "Final story published"),
]

# Curated, approved Setu artwork plates used honestly as motion-illustrated placeholders
# whenever no dedicated image/video generation provider is configured.
_FALLBACK_PLATES: tuple[str, ...] = (
    "/images/landing/storyworld-grandmother.jpg",
    "/images/landing/storyworld-frames.jpg",
    "/images/landing/memory-tree.jpg",
    "/images/landing/sunset-family-cta-v2.jpg",
)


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


def build_faithful_storyboard_draft(
    *,
    title: str,
    narrator_name: str,
    original_transcript: str,
    english_translation: str | None = None,
) -> list[dict[str, object]]:
    """Split a story faithfully into 3-4 motion-illustrated scenes (keeps narrator words)."""
    base_text = (english_translation or "").strip() or original_transcript.strip()
    sentences = [
        s.strip()
        for s in re.split(r"(?<=[.!?।])\s+|\n+", base_text)
        if s.strip()
    ]
    if not sentences:
        sentences = [base_text or title]

    max_scenes = min(4, max(3, len(sentences)))
    chunks: list[str] = []
    if len(sentences) <= max_scenes:
        chunks = sentences
        while len(chunks) < 3:
            if len(chunks) == 1:
                chunks.append(f"Remembered warmly in {narrator_name}'s own words.")
            else:
                chunks.append("Preserved for every generation of the family.")
    else:
        step = max(1, len(sentences) // max_scenes)
        for i in range(0, len(sentences), step):
            if len(chunks) == max_scenes - 1:
                chunks.append(" ".join(sentences[i:]))
                break
            chunks.append(" ".join(sentences[i : i + step]))

    scene_titles = (
        "Opening Memory",
        "The Heart of the Story",
        "A Moment Remembered",
        "Passed to the Next Generation",
    )
    scenes: list[dict[str, object]] = []
    for idx, caption in enumerate(chunks[:4]):
        scenes.append(
            {
                "scene_order": idx + 1,
                "title": scene_titles[idx] if idx < len(scene_titles) else f"Scene {idx + 1}",
                "caption": caption[:400],
                "image_storage_key": _FALLBACK_PLATES[idx % len(_FALLBACK_PLATES)],
                "ai_labelled": True,
                "approved": False,
            }
        )
    return scenes

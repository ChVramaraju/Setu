from typing import Any


def build_pre_call_briefing(
    *,
    commitments: list[dict[str, Any]],
    events: list[dict[str, Any]],
    messages: list[dict[str, Any]],
    stories: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Aggregate authorised family records into a grounded Pre-Call Briefing.

    Strictly derives every item from real persisted rows — never invents facts.
    """
    items: list[dict[str, Any]] = []

    for c in commitments:
        if c.get("status") in ("pending", "rescheduled"):
            who = f" (from {c['requested_by']})" if c.get("requested_by") else ""
            items.append(
                {
                    "id": f"commitment:{c['id']}",
                    "kind": "commitment",
                    "title": c.get("title", "Pending commitment"),
                    "detail": f"Due: {c.get('due_label', 'Upcoming')}{who}",
                    "source": c.get("source_label", "Family Care"),
                    "href": "/app/care",
                    "commitmentId": str(c["id"]),
                }
            )

    for m in messages:
        if m.get("kind") == "voice":
            items.append(
                {
                    "id": f"voice:{m['id']}",
                    "kind": "voice",
                    "title": "Recent family voice note",
                    "detail": str(m.get("translated_content") or m.get("original_content") or "")[
                        :180
                    ],
                    "source": "Family Connect",
                    "href": "/app/family",
                }
            )

    for ev in events[:5]:
        items.append(
            {
                "id": f"event:{ev['id']}",
                "kind": "event",
                "title": ev.get("title", "Upcoming family event"),
                "detail": f"{ev.get('date_label', ev.get('event_date', ''))} · "
                f"{ev.get('category', 'event')}",
                "source": "Family Calendar",
                "href": "/app/care",
            }
        )

    for st in stories[:3]:
        items.append(
            {
                "id": f"story:{st['id']}",
                "kind": "story",
                "title": f"StoryWorld: {st.get('title', 'Family story')}",
                "detail": f"Narrated by {st.get('narrator_name', 'Family member')}",
                "source": "StoryWorld",
                "href": "/app/storyworld",
            }
        )

    return items[:12]

from datetime import date, datetime, time
from decimal import Decimal
from typing import Any
from uuid import UUID

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    Text,
    Time,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, CreatedAtMixin, TimestampMixin, UuidPkMixin

# Exact SQLAlchemy 2.0 declarative mirror of all 36 tables created by
# supabase/migrations/20261227000001_initial_schema.sql.


# 1. Identity, Preferences & Consent --------------------------------------------------


class Profile(Base, TimestampMixin):
    __tablename__ = "profiles"
    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True)
    display_name: Mapped[str] = mapped_column(Text, nullable=False)
    email: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    photo_storage_key: Mapped[str | None] = mapped_column(Text)
    preferred_language: Mapped[str] = mapped_column(Text, nullable=False, server_default="en-IN")
    time_zone: Mapped[str] = mapped_column(Text, nullable=False, server_default="Asia/Kolkata")
    theme: Mapped[str] = mapped_column(Text, nullable=False, server_default="dark")
    large_text: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    simplified_mode: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    reduced_motion: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    high_contrast: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    profile_visibility: Mapped[str] = mapped_column(Text, nullable=False, server_default="family")


class UserPreference(Base):
    __tablename__ = "user_preferences"
    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True
    )
    speak_responses: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true")
    recording_consent_default: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default="true"
    )
    allow_authorized_search: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default="true"
    )
    allow_pre_call_context: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default="true"
    )
    share_safety_alerts_with_trusted: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default="true"
    )
    approved_location_reminders: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default="false"
    )
    quiet_hours_start: Mapped[time | None] = mapped_column(Time)
    quiet_hours_end: Mapped[time | None] = mapped_column(Time)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.timezone("utc", func.now())
    )


class ConsentRecord(Base, UuidPkMixin):
    __tablename__ = "consent_records"
    __table_args__ = (
        UniqueConstraint("user_id", "purpose", name="uq_consent_records_user_purpose"),
        CheckConstraint(
            "NOT (capability_locked AND granted)",
            name="ck_consent_records_locked_not_granted",
        ),
    )
    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    purpose: Mapped[str] = mapped_column(Text, nullable=False)
    granted: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    capability_locked: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    lock_reason: Mapped[str | None] = mapped_column(Text)
    policy_version: Mapped[str] = mapped_column(Text, nullable=False, server_default="2026-12-v1")
    source: Mapped[str] = mapped_column(Text, nullable=False, server_default="user_settings")
    granted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.timezone("utc", func.now())
    )


# 2. Families, Memberships, Relationships, Invitations & Trusted Contacts -------------


class Family(Base, UuidPkMixin, TimestampMixin):
    __tablename__ = "families"
    name: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    symbol: Mapped[str] = mapped_column(Text, nullable=False, server_default="bridge")
    photo_storage_key: Mapped[str | None] = mapped_column(Text)
    default_language: Mapped[str] = mapped_column(Text, nullable=False, server_default="en-IN")
    admin_user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="RESTRICT"), nullable=False
    )


class FamilyMembership(Base, UuidPkMixin):
    __tablename__ = "family_memberships"
    __table_args__ = (
        UniqueConstraint("family_id", "user_id", name="uq_family_memberships_family_user"),
    )
    family_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL")
    )
    display_name: Mapped[str] = mapped_column(Text, nullable=False)
    relationship_label: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[str] = mapped_column(Text, nullable=False)
    preferred_language: Mapped[str] = mapped_column(Text, nullable=False, server_default="en-IN")
    contact_preference: Mapped[str] = mapped_column(
        Text, nullable=False, server_default="voice-note"
    )
    bio: Mapped[str | None] = mapped_column(Text)
    birthday: Mapped[date | None] = mapped_column(Date)
    photo_storage_key: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="active")
    can_view_shared_memories: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default="true"
    )
    can_include_in_briefings: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default="true"
    )
    can_receive_safety_alerts: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default="false"
    )
    can_manage_care_events: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default="false"
    )
    can_view_shared_documents: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default="false"
    )
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.timezone("utc", func.now())
    )
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.timezone("utc", func.now())
    )


class FamilyRelationship(Base, UuidPkMixin, CreatedAtMixin):
    __tablename__ = "family_relationships"
    __table_args__ = (
        UniqueConstraint(
            "family_id",
            "from_member_id",
            "to_member_id",
            "relation_type",
            name="uq_family_relationships_tuple",
        ),
        CheckConstraint(
            "from_member_id <> to_member_id",
            name="ck_family_relationships_no_self",
        ),
    )
    family_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE"), nullable=False
    )
    from_member_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("family_memberships.id", ondelete="CASCADE"),
        nullable=False,
    )
    to_member_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("family_memberships.id", ondelete="CASCADE"),
        nullable=False,
    )
    relation_type: Mapped[str] = mapped_column(Text, nullable=False)


class FamilyInvitation(Base, UuidPkMixin, TimestampMixin):
    __tablename__ = "family_invitations"
    family_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE"), nullable=False
    )
    invited_by_user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    recipient_name: Mapped[str] = mapped_column(Text, nullable=False)
    recipient_email: Mapped[str] = mapped_column(Text, nullable=False)
    relationship_label: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[str] = mapped_column(Text, nullable=False)
    token_hash: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="pending")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    accepted_by_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL")
    )
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class TrustedContact(Base, UuidPkMixin, TimestampMixin):
    __tablename__ = "trusted_contacts"
    owner_user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    family_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE")
    )
    contact_name: Mapped[str] = mapped_column(Text, nullable=False)
    relation_label: Mapped[str] = mapped_column(Text, nullable=False)
    phone_number: Mapped[str] = mapped_column(Text, nullable=False)
    is_emergency_ref: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true")


# 3. Communication, Conversations & Voice Sessions -------------------------------------


class Conversation(Base, UuidPkMixin, TimestampMixin):
    __tablename__ = "conversations"
    family_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE")
    )
    owner_user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    kind: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str | None] = mapped_column(Text)
    visibility: Mapped[str] = mapped_column(Text, nullable=False, server_default="family")


class ConversationMember(Base):
    __tablename__ = "conversation_members"
    conversation_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("conversations.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True
    )
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.timezone("utc", func.now())
    )


class VoiceSession(Base, UuidPkMixin):
    __tablename__ = "voice_sessions"
    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    family_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE")
    )
    locale: Mapped[str] = mapped_column(Text, nullable=False, server_default="en-IN")
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    state: Mapped[str] = mapped_column(Text, nullable=False, server_default="idle")
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.timezone("utc", func.now())
    )
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class VoiceAsset(Base, UuidPkMixin, CreatedAtMixin):
    __tablename__ = "voice_assets"
    family_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE")
    )
    owner_user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    storage_bucket: Mapped[str] = mapped_column(Text, nullable=False, server_default="setu-voice")
    storage_key: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    mime_type: Mapped[str] = mapped_column(Text, nullable=False)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    duration_ms: Mapped[int | None] = mapped_column(Integer)
    sha256_checksum: Mapped[str | None] = mapped_column(Text)
    retention_state: Mapped[str] = mapped_column(Text, nullable=False, server_default="active")
    consent_confirmed: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")


class Message(Base, UuidPkMixin, CreatedAtMixin):
    __tablename__ = "messages"
    conversation_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False
    )
    family_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE")
    )
    sender_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL")
    )
    sender_role: Mapped[str] = mapped_column(Text, nullable=False, server_default="user")
    kind: Mapped[str] = mapped_column(Text, nullable=False, server_default="text")
    original_language: Mapped[str] = mapped_column(Text, nullable=False, server_default="en-IN")
    original_content: Mapped[str] = mapped_column(Text, nullable=False)
    translated_content: Mapped[str | None] = mapped_column(Text)
    voice_asset_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("voice_assets.id", ondelete="SET NULL")
    )
    idempotency_key: Mapped[str | None] = mapped_column(Text, unique=True)


class Transcript(Base, UuidPkMixin, CreatedAtMixin):
    __tablename__ = "transcripts"
    voice_asset_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("voice_assets.id", ondelete="CASCADE"), nullable=False
    )
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    model_version: Mapped[str | None] = mapped_column(Text)
    detected_language: Mapped[str] = mapped_column(Text, nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    confidence: Mapped[Decimal | None] = mapped_column(Numeric(4, 3))


class TranslationVersion(Base, UuidPkMixin, CreatedAtMixin):
    __tablename__ = "translation_versions"
    __table_args__ = (
        UniqueConstraint(
            "source_table",
            "source_id",
            "target_language",
            "provider",
            name="uq_translation_versions_source_target_provider",
        ),
    )
    source_table: Mapped[str] = mapped_column(Text, nullable=False)
    source_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    target_language: Mapped[str] = mapped_column(Text, nullable=False)
    translated_text: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    model_version: Mapped[str | None] = mapped_column(Text)


# 4. Commitments, Reminders & Family Events -------------------------------------------


class Commitment(Base, UuidPkMixin, TimestampMixin):
    __tablename__ = "commitments"
    family_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE"), nullable=False
    )
    owner_user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    owner_member_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("family_memberships.id", ondelete="SET NULL")
    )
    title: Mapped[str] = mapped_column(Text, nullable=False)
    requested_by: Mapped[str | None] = mapped_column(Text)
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    due_label: Mapped[str] = mapped_column(Text, nullable=False, server_default="Upcoming")
    category: Mapped[str] = mapped_column(Text, nullable=False)
    visibility: Mapped[str] = mapped_column(Text, nullable=False, server_default="family")
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="pending")
    source: Mapped[str] = mapped_column(Text, nullable=False, server_default="manual")
    source_label: Mapped[str] = mapped_column(Text, nullable=False, server_default="Added manually")
    idempotency_key: Mapped[str | None] = mapped_column(Text, unique=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class CommitmentEvent(Base, UuidPkMixin, CreatedAtMixin):
    __tablename__ = "commitment_events"
    commitment_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("commitments.id", ondelete="CASCADE"), nullable=False
    )
    actor_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL")
    )
    event_type: Mapped[str] = mapped_column(Text, nullable=False)
    note: Mapped[str | None] = mapped_column(Text)


class FamilyEvent(Base, UuidPkMixin, TimestampMixin):
    __tablename__ = "family_events"
    family_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE"), nullable=False
    )
    owner_user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(Text, nullable=False)
    event_date: Mapped[date] = mapped_column(Date, nullable=False)
    date_label: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(Text, nullable=False)
    visibility: Mapped[str] = mapped_column(Text, nullable=False, server_default="family")
    notes: Mapped[str | None] = mapped_column(Text)


class Reminder(Base, UuidPkMixin, TimestampMixin):
    __tablename__ = "reminders"
    __table_args__ = (
        CheckConstraint(
            "channel IN ('in-app', 'push') OR NOT enabled",
            name="ck_reminders_channel_enabled",
        ),
    )
    family_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE"), nullable=False
    )
    owner_user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    commitment_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("commitments.id", ondelete="CASCADE")
    )
    event_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("family_events.id", ondelete="CASCADE")
    )
    title: Mapped[str] = mapped_column(Text, nullable=False)
    schedule_label: Mapped[str] = mapped_column(Text, nullable=False)
    channel: Mapped[str] = mapped_column(Text, nullable=False, server_default="in-app")
    category: Mapped[str] = mapped_column(Text, nullable=False, server_default="general")
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true")
    next_trigger_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


# 5. Memories & StoryWorld ------------------------------------------------------------


class Memory(Base, UuidPkMixin, TimestampMixin):
    __tablename__ = "memories"
    family_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE"), nullable=False
    )
    owner_user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(Text, nullable=False)
    creator_name: Mapped[str] = mapped_column(Text, nullable=False)
    original_language: Mapped[str] = mapped_column(Text, nullable=False, server_default="en-IN")
    original_text: Mapped[str] = mapped_column(Text, nullable=False)
    translated_text: Mapped[str | None] = mapped_column(Text)
    visibility: Mapped[str] = mapped_column(Text, nullable=False, server_default="family")
    favorite: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    tags: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, server_default="{}")
    memory_year: Mapped[int | None] = mapped_column(Integer)


class MemoryAsset(Base, UuidPkMixin, CreatedAtMixin):
    __tablename__ = "memory_assets"
    memory_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("memories.id", ondelete="CASCADE"), nullable=False
    )
    family_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE"), nullable=False
    )
    owner_user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    asset_kind: Mapped[str] = mapped_column(Text, nullable=False)
    storage_bucket: Mapped[str] = mapped_column(
        Text, nullable=False, server_default="setu-memories"
    )
    storage_key: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    mime_type: Mapped[str] = mapped_column(Text, nullable=False)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    sha256_checksum: Mapped[str | None] = mapped_column(Text)
    retention_state: Mapped[str] = mapped_column(Text, nullable=False, server_default="active")


class Story(Base, UuidPkMixin, TimestampMixin):
    __tablename__ = "stories"
    __table_args__ = (
        CheckConstraint("consent_recorded = true", name="ck_stories_consent_required"),
    )
    family_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE"), nullable=False
    )
    owner_user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(Text, nullable=False)
    narrator_name: Mapped[str] = mapped_column(Text, nullable=False)
    original_language: Mapped[str] = mapped_column(Text, nullable=False, server_default="en-IN")
    original_audio_key: Mapped[str | None] = mapped_column(Text)
    original_transcript: Mapped[str] = mapped_column(Text, nullable=False)
    english_translation: Mapped[str | None] = mapped_column(Text)
    consent_recorded: Mapped[bool] = mapped_column(Boolean, nullable=False)
    storyboard_approved: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default="false"
    )
    overall_status: Mapped[str] = mapped_column(Text, nullable=False, server_default="draft")
    visibility: Mapped[str] = mapped_column(Text, nullable=False, server_default="family")


class StoryScene(Base, UuidPkMixin, CreatedAtMixin):
    __tablename__ = "story_scenes"
    __table_args__ = (
        UniqueConstraint("story_id", "scene_order", name="uq_story_scenes_story_order"),
        CheckConstraint("scene_order >= 0", name="ck_story_scenes_order_nonneg"),
    )
    story_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("stories.id", ondelete="CASCADE"), nullable=False
    )
    scene_order: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    caption: Mapped[str] = mapped_column(Text, nullable=False)
    image_storage_key: Mapped[str | None] = mapped_column(Text)
    narration_audio_key: Mapped[str | None] = mapped_column(Text)
    ai_labelled: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true")
    approved: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")


class StoryProcessingJob(Base, UuidPkMixin, TimestampMixin):
    __tablename__ = "story_processing_jobs"
    __table_args__ = (
        UniqueConstraint("story_id", "step_key", name="uq_story_jobs_story_step"),
    )
    story_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("stories.id", ondelete="CASCADE"), nullable=False
    )
    family_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE"), nullable=False
    )
    step_key: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="pending")
    provider: Mapped[str | None] = mapped_column(Text)
    error_code: Mapped[str | None] = mapped_column(Text)
    idempotency_key: Mapped[str | None] = mapped_column(Text, unique=True)


# 6. Safety (Scam Shield) & Documents -------------------------------------------------


class SafetyAnalysis(Base, UuidPkMixin, CreatedAtMixin):
    __tablename__ = "safety_analyses"
    family_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE")
    )
    owner_user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    submitted_text_hash: Mapped[str] = mapped_column(Text, nullable=False)
    submitted_excerpt: Mapped[str | None] = mapped_column(Text)
    submitted_url: Mapped[str | None] = mapped_column(Text)
    language: Mapped[str] = mapped_column(Text, nullable=False, server_default="en-IN")
    risk_category: Mapped[str] = mapped_column(Text, nullable=False)
    indicators: Mapped[list[Any]] = mapped_column(JSONB, nullable=False, server_default="[]")
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    safe_next_steps: Mapped[list[Any]] = mapped_column(JSONB, nullable=False, server_default="[]")
    analysis_source: Mapped[str] = mapped_column(Text, nullable=False)


class TrustedContactShare(Base, UuidPkMixin, CreatedAtMixin):
    __tablename__ = "trusted_contact_shares"
    __table_args__ = (
        UniqueConstraint(
            "safety_analysis_id",
            "shared_with_user_id",
            name="uq_trusted_shares_analysis_recipient",
        ),
    )
    safety_analysis_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("safety_analyses.id", ondelete="CASCADE"), nullable=False
    )
    family_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE"), nullable=False
    )
    shared_by_user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    shared_with_user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    note: Mapped[str | None] = mapped_column(Text)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Document(Base, UuidPkMixin, TimestampMixin):
    __tablename__ = "documents"
    family_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE")
    )
    owner_user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    file_name: Mapped[str] = mapped_column(Text, nullable=False)
    mime_type: Mapped[str] = mapped_column(Text, nullable=False)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    storage_bucket: Mapped[str] = mapped_column(
        Text, nullable=False, server_default="setu-documents"
    )
    storage_key: Mapped[str | None] = mapped_column(Text, unique=True)
    sha256_checksum: Mapped[str | None] = mapped_column(Text)
    category: Mapped[str] = mapped_column(Text, nullable=False, server_default="general")
    visibility: Mapped[str] = mapped_column(Text, nullable=False, server_default="private")
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="ready")
    retention_state: Mapped[str] = mapped_column(Text, nullable=False, server_default="active")


class DocumentExtractionJob(Base, UuidPkMixin, TimestampMixin):
    __tablename__ = "document_extraction_jobs"
    document_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False
    )
    owner_user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="queued")
    provider: Mapped[str | None] = mapped_column(Text)
    error_code: Mapped[str | None] = mapped_column(Text)
    idempotency_key: Mapped[str | None] = mapped_column(Text, unique=True)


class DocumentExtraction(Base, UuidPkMixin, TimestampMixin):
    __tablename__ = "document_extractions"
    document_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    summary_language: Mapped[str] = mapped_column(Text, nullable=False, server_default="en-IN")
    detected_dates: Mapped[list[Any]] = mapped_column(JSONB, nullable=False, server_default="[]")
    detected_amounts: Mapped[list[Any]] = mapped_column(JSONB, nullable=False, server_default="[]")
    important_clauses: Mapped[list[Any]] = mapped_column(JSONB, nullable=False, server_default="[]")
    questions_for_professional: Mapped[list[Any]] = mapped_column(
        JSONB, nullable=False, server_default="[]"
    )
    page_references: Mapped[list[Any]] = mapped_column(JSONB, nullable=False, server_default="[]")
    source: Mapped[str] = mapped_column(Text, nullable=False)


class DocumentQuestion(Base, UuidPkMixin, CreatedAtMixin):
    __tablename__ = "document_questions"
    document_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False
    )
    asked_by_user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    question: Mapped[str] = mapped_column(Text, nullable=False)
    answer: Mapped[str] = mapped_column(Text, nullable=False)
    evidence_pages: Mapped[list[Any]] = mapped_column(JSONB, nullable=False, server_default="[]")
    source: Mapped[str] = mapped_column(Text, nullable=False)


# 7. Notifications, Activity, Governance & Observability ------------------------------


class Notification(Base, UuidPkMixin, CreatedAtMixin):
    __tablename__ = "notifications"
    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    family_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE")
    )
    category: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    detail: Mapped[str] = mapped_column(Text, nullable=False)
    href: Mapped[str | None] = mapped_column(Text)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class ActivityEvent(Base, UuidPkMixin):
    __tablename__ = "activity_events"
    family_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE")
    )
    actor_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL")
    )
    event_type: Mapped[str] = mapped_column(Text, nullable=False)
    schema_version: Mapped[str] = mapped_column(Text, nullable=False, server_default="1.0")
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, server_default="{}")
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.timezone("utc", func.now())
    )


class PrivacyExportRequest(Base, UuidPkMixin, TimestampMixin):
    __tablename__ = "privacy_export_requests"
    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="queued")
    export_storage_key: Mapped[str | None] = mapped_column(Text)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class DeletionRequest(Base, UuidPkMixin, TimestampMixin):
    __tablename__ = "deletion_requests"
    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    scope: Mapped[str] = mapped_column(Text, nullable=False, server_default="account")
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="requested")
    reason: Mapped[str | None] = mapped_column(Text)


class AuditEvent(Base, UuidPkMixin, CreatedAtMixin):
    __tablename__ = "audit_events"
    actor_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL")
    )
    family_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="SET NULL")
    )
    action: Mapped[str] = mapped_column(Text, nullable=False)
    resource_type: Mapped[str] = mapped_column(Text, nullable=False)
    resource_id: Mapped[UUID | None] = mapped_column(PG_UUID(as_uuid=True))
    request_id: Mapped[str | None] = mapped_column(Text)
    metadata_json: Mapped[dict[str, Any]] = mapped_column(
        "metadata", JSONB, nullable=False, server_default="{}"
    )


class ProviderUsageRecord(Base, UuidPkMixin, CreatedAtMixin):
    __tablename__ = "provider_usage_records"
    user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL")
    )
    family_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("families.id", ondelete="SET NULL")
    )
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    model_name: Mapped[str] = mapped_column(Text, nullable=False)
    capability: Mapped[str] = mapped_column(Text, nullable=False)
    input_units: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    output_units: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    latency_ms: Mapped[int | None] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    request_id: Mapped[str | None] = mapped_column(Text)

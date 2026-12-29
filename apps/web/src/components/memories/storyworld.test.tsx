import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StoryWorldWorkspace } from "@/components/memories/StoryWorldWorkspace";
import { PortalProvider } from "@/components/portal/PortalContext";
import { usePortalStore } from "@/stores/portal-store";

function jsonResp(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderStoryWorld(options?: { demoMode?: boolean }) {
  const demoMode = options?.demoMode ?? false;
  const showToast = vi.fn();
  const utils = render(
    <PortalProvider
      value={{
        auth: {
          configured: true,
          authenticated: !demoMode,
          user: demoMode ? null : { id: "u-test", email: "test@example.invalid", fullName: "Test User" },
        },
        demoMode,
        basePath: demoMode ? "/demo" : "/app",
        backendSyncState: "synced",
        backendSyncError: null,
        refreshBackend: vi.fn().mockResolvedValue(undefined),
        assistantOpen: false,
        assistantState: "idle",
        assistantLevel: 0,
        openAssistant: vi.fn(),
        closeAssistant: vi.fn(),
        openSearch: vi.fn(),
        closeSearch: vi.fn(),
        showToast,
        setAssistantMetrics: vi.fn(),
      }}
    >
      <StoryWorldWorkspace />
    </PortalProvider>,
  );
  return { ...utils, showToast };
}

function resetStore(mode: "production" | "demo", remoteSyncActive: boolean) {
  usePortalStore.setState({
    family: { id: "fam-e2e-1", name: "Test Family", symbol: "bridge", createdAt: "2026-12-28T00:00:00Z" },
    stories: [],
    hydrated: true,
    mode,
    remoteSyncActive,
    remoteSyncError: null,
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe("StoryWorldWorkspace state sync & auth-mode isolation", () => {
  it("shows Generate storyboard immediately after 201 story creation with zero fake scenes", async () => {
    resetStore("production", true);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResp(
          {
            id: "story-srv-1",
            family_id: "fam-e2e-1",
            title: "Courtyard Tales",
            narrator_name: "Ammamma",
            original_language: "te-IN",
            original_transcript: "మనం ఇంట్లో కథలు చెప్పుకున్నాం.",
            english_translation: "",
            consent_recorded: true,
            storyboard_approved: false,
            overall_status: "draft",
            visibility: "family",
            created_at: "2026-12-28T15:51:26Z",
            steps: [
              { step_key: "audio_received", status: "pending" },
              { step_key: "speech_transcription", status: "completed" },
              { step_key: "language_translation", status: "awaiting_backend" },
              { step_key: "story_understanding", status: "awaiting_backend" },
              { step_key: "scene_generation", status: "pending" },
              { step_key: "narration_generation", status: "awaiting_backend" },
              { step_key: "final_published", status: "awaiting_backend" },
            ],
          },
          201,
        ),
      ),
    );

    const { showToast } = renderStoryWorld();
    fireEvent.click(screen.getByLabelText(/explicit permission/i));
    fireEvent.change(screen.getByLabelText("Story title"), { target: { value: "Courtyard Tales" } });
    fireEvent.change(screen.getByLabelText("Narrator name"), { target: { value: "Ammamma" } });
    fireEvent.change(screen.getByLabelText("Original spoken words or transcript"), {
      target: { value: "మనం ఇంట్లో కథలు చెప్పుకున్నాం." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create draft storybook" }));

    expect(await screen.findByText("Courtyard Tales")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Generate storyboard" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Play storybook" })).toBeNull();
    expect(showToast).toHaveBeenCalledWith("Draft storybook created.", "success");
    expect(usePortalStore.getState().stories[0]?.scenes).toEqual([]);
  });

  it("keeps form data and adds no stale story card when story creation API fails", async () => {
    resetStore("production", true);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResp({ code: "SERVER_ERROR", message: "Backend unavailable.", status: 500, retryable: true }, 500),
      ),
    );

    renderStoryWorld();
    fireEvent.click(screen.getByLabelText(/explicit permission/i));
    fireEvent.change(screen.getByLabelText("Story title"), { target: { value: "Failed Story" } });
    fireEvent.change(screen.getByLabelText("Original spoken words or transcript"), {
      target: { value: "Test words." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create draft storybook" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/backend unavailable/i);
    expect(usePortalStore.getState().stories).toHaveLength(0);
    expect((screen.getByLabelText("Story title") as HTMLInputElement).value).toBe("Failed Story");
  });

  it("hydrates Mayura English translation immediately after /process without reload", async () => {
    resetStore("production", true);
    usePortalStore.setState({
      stories: [
        {
          id: "story-srv-2",
          familyId: "fam-e2e-1",
          title: "Evening Story",
          narratorName: "Elder",
          originalLanguage: "te-IN",
          originalTranscript: "మనం ఇంట్లో కథలు చెప్పుకున్నాం.",
          englishTranslation: "",
          summary: "మనం ఇంట్లో కథలు చెప్పుకున్నాం.",
          scenes: [],
          consentRecorded: true,
          storyboardApproved: false,
          visibility: "family",
          createdAt: "2026-12-28T15:51:26Z",
          processingStages: [
            { key: "language_translation", label: "Language translation (Mayura)", status: "awaiting_backend" },
            { key: "narration_generation", label: "Narration generation (Bulbul)", status: "awaiting_backend" },
          ],
        },
      ],
    });
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/process") && init?.method === "POST") {
        return jsonResp({
          storyId: "story-srv-2",
          jobMode: "redis-queue",
          mediaMode: "motion-illustrated-fallback",
          isGeneratedVideo: false,
          translationUpdated: true,
          scenes: [
            {
              id: "sc-1",
              title: "Opening Memory",
              caption: "We sat down and shared the story in our house.",
              image_storage_key: "/images/landing/storyworld-grandmother.jpg",
              ai_labelled: true,
            },
          ],
          steps: [
            { step_key: "language_translation", status: "completed", provider: "mayura:v1" },
            { step_key: "scene_generation", status: "completed", provider: "motion-illustrated" },
            { step_key: "narration_generation", status: "awaiting_backend", provider: "bulbul:v4-flash" },
          ],
        });
      }
      if (url.endsWith("/stories")) {
        return jsonResp({
          items: [
            {
              id: "story-srv-2",
              family_id: "fam-e2e-1",
              title: "Evening Story",
              narrator_name: "Elder",
              original_language: "te-IN",
              original_transcript: "మనం ఇంట్లో కథలు చెప్పుకున్నాం.",
              english_translation: "We sat down and shared the story in our house.",
              consent_recorded: true,
              storyboard_approved: false,
              overall_status: "draft",
              visibility: "family",
              scenes: [
                {
                  id: "sc-1",
                  title: "Opening Memory",
                  caption: "We sat down and shared the story in our house.",
                  image_storage_key: "/images/landing/storyworld-grandmother.jpg",
                  ai_labelled: true,
                },
              ],
              steps: [
                { step_key: "language_translation", status: "completed", provider: "mayura:v1" },
                { step_key: "scene_generation", status: "completed", provider: "motion-illustrated" },
                { step_key: "narration_generation", status: "awaiting_backend", provider: "bulbul:v4-flash" },
              ],
            },
          ],
        });
      }
      return jsonResp({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderStoryWorld();
    fireEvent.click(screen.getByRole("button", { name: "Generate storyboard" }));

    expect(
      await screen.findByText("We sat down and shared the story in our house."),
    ).toBeTruthy();
    expect(screen.getByText("మనం ఇంట్లో కథలు చెప్పుకున్నాం.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Play storybook" })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/families/fam-e2e-1/stories",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("updates step badge to PENDING immediately on Retry and preserves state on failure", async () => {
    resetStore("production", true);
    usePortalStore.setState({
      stories: [
        {
          id: "story-srv-3",
          familyId: "fam-e2e-1",
          title: "Retry Story",
          narratorName: "Elder",
          originalLanguage: "en-IN",
          originalTranscript: "Hello family.",
          englishTranslation: "",
          summary: "Hello family.",
          scenes: [],
          consentRecorded: true,
          storyboardApproved: false,
          visibility: "family",
          createdAt: "2026-12-28T15:51:26Z",
          processingStages: [
            {
              key: "narration_generation",
              label: "Narration generation (Bulbul)",
              status: "awaiting_backend",
              provider: "bulbul:v4-flash",
            },
          ],
        },
      ],
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResp({ code: "RATE_LIMIT", message: "Try again shortly.", status: 429, retryable: true }, 429),
      )
      .mockResolvedValueOnce(
        jsonResp({
          storyId: "story-srv-3",
          step: {
            step_key: "narration_generation",
            status: "pending",
            provider: "bulbul:v4-flash",
            error_code: null,
            updated_at: "2026-12-28T15:53:39Z",
          },
          queued: true,
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const { showToast } = renderStoryWorld();
    fireEvent.click(screen.getByText("View 7-step processing pipeline"));

    // First click fails — badge stays AWAITING BACKEND
    fireEvent.click(screen.getByRole("button", { name: "Retry Narration generation (Bulbul)" }));
    await waitFor(() => expect(showToast).toHaveBeenCalledWith("Try again shortly.", "caution"));
    expect(screen.getByText(/awaiting backend · bulbul:v4-flash/i)).toBeTruthy();

    // Second click succeeds — badge updates immediately to PENDING · bulbul:v4-flash
    fireEvent.click(screen.getByRole("button", { name: "Retry Narration generation (Bulbul)" }));
    expect(await screen.findByText(/pending · bulbul:v4-flash/i)).toBeTruthy();
    expect(screen.queryByText(/awaiting backend/i)).toBeNull();
    expect(usePortalStore.getState().stories[0]?.processingStages?.[0]?.status).toBe("pending");
  });

  it("keeps /demo StoryWorld completely isolated from production APIs", async () => {
    resetStore("demo", false);
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    renderStoryWorld({ demoMode: true });
    fireEvent.click(screen.getByLabelText(/explicit permission/i));
    fireEvent.change(screen.getByLabelText("Story title"), { target: { value: "Demo Local Story" } });
    fireEvent.change(screen.getByLabelText("Original spoken words or transcript"), {
      target: { value: "Local sample." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create draft storybook" }));

    expect(await screen.findByText("Demo Local Story")).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(window.localStorage.getItem("setu_demo_state_v1")).toContain("Demo Local Story");
    expect(window.localStorage.getItem("setu_portal_state_v1")).toBeNull();
  });

  it("loads persisted Bulbul narration, handles expired URL with 1 bounded retry, and closes on Escape", async () => {
    resetStore("production", true);
    usePortalStore.setState({
      stories: [
        {
          id: "story-wav-1",
          familyId: "fam-e2e-1",
          title: "Telugu Audio Tale",
          narratorName: "Elder",
          originalLanguage: "te-IN",
          originalTranscript: "మనం ఇంట్లో కథలు చెప్పుకున్నాం.",
          englishTranslation: "We shared stories at home.",
          summary: "We shared stories at home.",
          scenes: [
            {
              id: "sc-1",
              title: "Opening",
              caption: "We shared stories at home.",
              imageUrl: "/images/landing/storyworld-grandmother.jpg",
              narrationAudioKey: "fam-e2e-1/u-test/story-wav-1-narration.wav",
              aiLabelled: true,
            },
          ],
          consentRecorded: true,
          storyboardApproved: false,
          visibility: "family",
          createdAt: "2026-12-28T17:15:00Z",
        },
      ],
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResp({
          storyId: "story-wav-1",
          signedUrl: "https://example.invalid/signed-expired.wav",
          mimeType: "audio/wav",
          provider: "bulbul:v4-flash",
        }),
      )
      .mockResolvedValueOnce(
        jsonResp({
          storyId: "story-wav-1",
          signedUrl: "https://example.invalid/signed-fresh.wav",
          mimeType: "audio/wav",
          provider: "bulbul:v4-flash",
        }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    const pauseSpy = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});

    renderStoryWorld();
    fireEvent.click(screen.getByRole("button", { name: "Play storybook" }));

    expect(await screen.findByText(/narration ready \(bulbul:v4-flash\)/i)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/stories/story-wav-1/narration-audio",
      expect.anything(),
    );

    // Simulate expired URL error -> triggers exactly ONE automatic refresh
    const audioEl = screen.getByLabelText("Generated story narration") as HTMLAudioElement;
    fireEvent.error(audioEl);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    // Second error must NOT loop forever; surfaces error + Retry audio button
    fireEvent.error(audioEl);
    expect(await screen.findByRole("button", { name: "Retry audio" })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Play & Stop invoke real HTMLMediaElement methods
    fireEvent.click(screen.getByRole("button", { name: /play narration/i }));
    await waitFor(() => expect(playSpy).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(pauseSpy).toHaveBeenCalled();

    // Escape closes the dialog cleanly
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows honest fallback and makes zero narration-audio requests when no narration is saved", async () => {
    resetStore("production", true);
    usePortalStore.setState({
      stories: [
        {
          id: "story-no-wav",
          familyId: "fam-e2e-1",
          title: "Silent Draft",
          narratorName: "Elder",
          originalLanguage: "en-IN",
          originalTranscript: "A quiet evening.",
          englishTranslation: "",
          summary: "A quiet evening.",
          scenes: [
            {
              id: "sc-s1",
              title: "Opening",
              caption: "A quiet evening.",
              imageUrl: "/images/landing/storyworld-grandmother.jpg",
              aiLabelled: true,
            },
          ],
          consentRecorded: true,
          storyboardApproved: false,
          visibility: "family",
          createdAt: "2026-12-28T17:15:00Z",
        },
      ],
    });
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    renderStoryWorld();
    fireEvent.click(screen.getByRole("button", { name: "Play storybook" }));
    expect(screen.getByText(/no generated bulbul narration saved yet/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /read aloud \(browser\)/i })).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

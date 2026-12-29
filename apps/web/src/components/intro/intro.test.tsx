import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  getQualityConfig,
  getSceneAtTime,
  INTRO_COPY,
  INTRO_DURATION,
  MIDNIGHT_EMBRACE,
} from "../../lib/intro/constants";
import { buildParticleGeometryData } from "../../lib/intro/geometry";
import { IntroControls } from "./IntroControls";
import { IntroFallback } from "./IntroFallback";

describe("Setu cinematic intro configuration", () => {
  it("uses the unified Midnight-Navy and Champagne-Gold palette with no plum or green dominance", () => {
    expect(MIDNIGHT_EMBRACE.midnightNavy).toBe("#081522");
    expect(MIDNIGHT_EMBRACE.cosmicBlue).toBe("#10243A");
    expect(MIDNIGHT_EMBRACE.deepOceanBlue).toBe("#1C344B");
    expect(MIDNIGHT_EMBRACE.champagneGold).toBe("#D6A45F");
    expect(MIDNIGHT_EMBRACE.warmLuminousGold).toBe("#F4D69A");
    expect(MIDNIGHT_EMBRACE.copperAmber).toBe("#C87958");
    expect(MIDNIGHT_EMBRACE.softWarmIvory).toBe("#F3E7D4");
  });

  it("preserves the exact approved Scene 04 quotation", () => {
    expect(INTRO_COPY.scene04Quote).toBe("No matter the distance, love always finds a way.");
  });

  it("maps timeline seconds monotonically to scenes 1..5", () => {
    expect(getSceneAtTime(0)).toBe(1);
    expect(getSceneAtTime(4.2)).toBe(2);
    expect(getSceneAtTime(8.5)).toBe(3);
    expect(getSceneAtTime(12.2)).toBe(4);
    expect(getSceneAtTime(15.5)).toBe(4);
    expect(getSceneAtTime(18.5)).toBe(5);
    expect(INTRO_DURATION).toBeGreaterThanOrEqual(18);
    expect(INTRO_DURATION).toBeLessThanOrEqual(24);
  });

  it("scales particle counts responsibly across viewports", () => {
    const desktop = getQualityConfig(1440);
    const tablet = getQualityConfig(768);
    const mobile = getQualityConfig(390);
    expect(desktop.particleCount).toBeGreaterThan(tablet.particleCount);
    expect(tablet.particleCount).toBeGreaterThan(mobile.particleCount);
  });

  it("builds deterministic finite geometry buffers for all 5 morph formations", () => {
    const a = buildParticleGeometryData(320, 12345);
    const b = buildParticleGeometryData(320, 12345);
    expect(a.universe).toEqual(b.universe);
    expect(a.wave).toEqual(b.wave);
    expect(a.constellation).toEqual(b.constellation);
    expect(a.emblem).toEqual(b.emblem);
    expect(a.bridge).toEqual(b.bridge);

    for (const arr of [a.universe, a.wave, a.constellation, a.emblem, a.bridge, a.size, a.seed]) {
      for (let i = 0; i < arr.length; i++) {
        expect(Number.isFinite(arr[i])).toBe(true);
      }
    }
  });
});

describe("Setu intro accessible controls & fallback", () => {
  afterEach(() => {
    cleanup();
  });

  it("invokes skip, pause, and mute handlers cleanly without aria-pressed on toggle-label button", () => {
    const onSkip = vi.fn();
    const onTogglePause = vi.fn();
    const onToggleMute = vi.fn();

    render(
      <IntroControls
        isPaused={false}
        isMuted
        showPlaybackControls
        onSkip={onSkip}
        onTogglePause={onTogglePause}
        onToggleMute={onToggleMute}
      />,
    );

    const pauseBtn = screen.getByRole("button", { name: "Pause" });
    expect(pauseBtn.getAttribute("aria-pressed")).toBeNull();
    fireEvent.click(pauseBtn);
    expect(onTogglePause).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Enable ambient sound" }));
    expect(onToggleMute).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Skip intro/i }));
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  it("renders reduced-motion fallback with brand identity and Enter action", () => {
    const onEnter = vi.fn();
    render(<IntroFallback reason="reduced-motion" onEnter={onEnter} />);
    expect(screen.getByRole("heading", { name: INTRO_COPY.brandName })).toBeTruthy();
    expect(screen.getByText(INTRO_COPY.tagline)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Enter Setu/i }));
    expect(onEnter).toHaveBeenCalledTimes(1);
  });
});

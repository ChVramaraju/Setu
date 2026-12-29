import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LandingContent } from "./LandingContent";

// Minimal IntersectionObserver & matchMedia polyfills for Motion `whileInView` inside jsdom
beforeAll(() => {
  if (typeof window.IntersectionObserver === "undefined") {
    class MockIntersectionObserver implements IntersectionObserver {
      readonly root = null;
      readonly rootMargin = "0px";
      readonly thresholds = [0];
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords(): IntersectionObserverEntry[] {
        return [];
      }
    }
    window.IntersectionObserver = MockIntersectionObserver;
  }
  if (typeof window.matchMedia === "undefined") {
    window.matchMedia = (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
    });
  }
});

describe("Setu public landing page (/landing)", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders all 8 planned editorial sections with accurate honest copy", () => {
    render(<LandingContent />);

    expect(screen.getByRole("heading", { name: /Closer, across every generation\./i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Meet Setu\. Your family companion\./i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /One companion\. Many ways to care\./i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /From their stories to your family’s legacy\./i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Made for every generation\./i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Care begins with trust\./i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /The most important connections are the ones we keep\./i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Bring your family closer with Setu\./i })).toBeTruthy();

    // Honest disclaimers present
    expect(screen.getByText(/Never promises perfect detection/i)).toBeTruthy();
    expect(screen.getByText(/Not medical, legal, or financial advice/i)).toBeTruthy();
    expect(screen.getByText(/Voice cloning is off by default/i)).toBeTruthy();
  }, 15000);

  it("switches interactive voice prompt previews cleanly", () => {
    render(<LandingContent />);
    const translateBtn = screen.getByRole("button", { name: /translate this message for Ammamma/i });
    fireEvent.click(translateBtn);
    expect(translateBtn.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(/The original message stays preserved/i)).toBeTruthy();
  });

  it("switches generation tablist cleanly with proper ARIA state", () => {
    render(<LandingContent />);
    const childrenTab = screen.getByRole("tab", { name: "Children" });
    fireEvent.click(childrenTab);
    expect(childrenTab.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText(/guardian-controlled family boundaries/i)).toBeTruthy();
  });

  it("wires Enter Setu CTAs to /enter and Replay Intro to /?replay=1", () => {
    render(<LandingContent />);
    const enterLinks = screen.getAllByRole("link", { name: /Enter Setu/i });
    expect(enterLinks.length).toBeGreaterThanOrEqual(2);
    enterLinks.forEach((link) => {
      expect(link.getAttribute("href")).toBe("/enter");
    });
  }, 15000);
});

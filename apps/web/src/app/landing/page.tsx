import type { Metadata } from "next";
import { LandingContent } from "@/components/landing/LandingContent";

export const metadata: Metadata = {
  title: "Setu — Closer, across every generation.",
  description:
    "One thoughtful AI companion that helps your family stay connected, remember what matters, share stories and look out for one another.",
};

export default function LandingPage() {
  return <LandingContent />;
}

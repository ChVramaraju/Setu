import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Setu — Every generation. Every connection. Every memory.",
  description:
    "An AI-powered family companion that bridges generations through warm conversations, care, safety, and preserved memories.",
};

export const viewport: Viewport = {
  themeColor: "#081522",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${cormorant.variable} ${jakarta.variable}`}>
      <body className="font-[family-name:var(--font-sans)] antialiased bg-[#081522] text-[#F3E7D4]">
        {children}
      </body>
    </html>
  );
}

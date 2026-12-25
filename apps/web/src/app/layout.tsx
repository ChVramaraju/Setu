import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Setu — Every generation. Every connection. Every memory.",
  description: "A thoughtful AI-powered family companion that helps generations stay connected.",
};

export const viewport: Viewport = {
  themeColor: "#6E233F",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DevGame Engine — SDL-style 2D Platformer Core",
  description:
    "A 2D platformer game engine with an SDL3-style TypeScript API: event pump, renderer, AABB physics, one-way platforms, and an in-app level editor.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

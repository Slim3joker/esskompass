import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";

// Schrift wird beim Bauen geladen und selbst ausgeliefert (keine Abfrage bei Google durch Nutzer).
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });

export const metadata: Metadata = {
  title: "Esskompass – Dein Ernährungstagebuch",
  description: "Dein Essen, dein Appetit, dein Ziel. Ernährungstagebuch mit Fotos und persönlichem Kalorienziel.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: { capable: true, title: "Esskompass", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#f4f8f7",
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="de" className={manrope.variable}>
      <body className="antialiased">{children}</body>
    </html>
  );
}

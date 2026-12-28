import type { Metadata } from "next";
import { Alegreya_Sans, IBM_Plex_Mono, Marcellus } from "next/font/google";
import "./globals.css";

// Marcellus for titles and numbers, Alegreya Sans for everything read or labelled on the map, Plex Mono for code.
const marcellus = Marcellus({ variable: "--font-marcellus", subsets: ["latin"], weight: "400" });
const alegreya = Alegreya_Sans({ variable: "--font-alegreya", subsets: ["latin"], weight: ["400", "500", "700"] });
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: "KEEP",
  description: "Codebase decision memory",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${marcellus.variable} ${alegreya.variable} ${plexMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}

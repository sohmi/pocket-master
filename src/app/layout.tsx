import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Noto_Sans_Devanagari, JetBrains_Mono } from "next/font/google";
import "katex/dist/katex.min.css";
import { PwaRegistrar } from "@/components/PwaRegistrar";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-deva",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Pocket Master — Teach Your AI Classmate (Class 6–10 Maths)",
  description:
    "Mobile-first NCERT Class 6–10 math learning PWA where students spot mistakes, teach a confused AI classmate, prove mastery twice, and power a live Teacher Misconception Heatmap.",
  applicationName: "Pocket Master",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Pocket Master",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#0F172A",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${devanagari.variable} ${mono.variable}`}
    >
      <body
        style={{
          fontFamily: "var(--font-sans), var(--font-deva), system-ui, sans-serif",
        }}
        className="antialiased selection:bg-yellow-400 selection:text-slate-950"
      >
        <PwaRegistrar />
        {children}
      </body>
    </html>
  );
}

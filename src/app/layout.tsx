import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "FlightReplay 3D — FDR/QAR Replay & Simulation",
  description:
    "Upload flight data (CSV/XLSX) and CVR transcript to generate a synchronized, timestamp-accurate 3D flight replay with cockpit instruments, strip charts, and ATC captions.",
  keywords: [
    "flight data",
    "FDR",
    "QAR",
    "CVR",
    "3D simulation",
    "replay",
    "aviation",
    "PFD",
    "EFIS",
  ],
  authors: [{ name: "FlightReplay 3D" }],
  icons: {
    icon: "https://z-cdn.chatglm.cn/z-ai/static/logo.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}

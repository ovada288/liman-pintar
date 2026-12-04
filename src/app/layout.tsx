import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { SessionTimeoutGuard } from "@/components/auth/SessionTimeoutGuard";
import { CurrentUserProvider } from "@/contexts/CurrentUserContext";
import { PwaRegister } from "@/components/pwa/PwaRegister";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "LIMAN PINTAR — Sistem Informasi & Pelayanan Lingkungan",
  description:
    "Portal pelayanan warga, surat pengantar QR Code, transparansi kas, dan iuran lingkungan RT 006 / Lingkungan Liman.",
  applicationName: "LIMAN PINTAR",
  authors: [{ name: "Ovada Dharma Yudha" }],
  creator: "Ovada Dharma Yudha",
  publisher: "Lingkungan LIMAN PINTAR",
  manifest: "/manifest.webmanifest",
  formatDetection: {
    telephone: true,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/icons/icon-192x192.png",
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "LIMAN PINTAR",
  },
};

export const viewport: Viewport = {
  themeColor: "#0369A1",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${inter.variable} ${plusJakartaSans.variable} max-w-full overflow-x-hidden`}>
      <head>
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="apple-touch-icon" sizes="192x192" href="/icons/icon-192x192.png" />
        <link rel="apple-touch-icon" sizes="512x512" href="/icons/icon-512x512.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="LIMAN PINTAR" />
        <meta name="application-name" content="LIMAN PINTAR" />
        <meta name="theme-color" content="#0369A1" />
      </head>
      <body className="antialiased min-h-screen w-full max-w-full overflow-x-hidden bg-[#F8FAFC] text-slate-800 flex flex-col">
        <CurrentUserProvider>
          <SessionTimeoutGuard />
          <PwaRegister />
          {children}
        </CurrentUserProvider>
      </body>
    </html>
  );
}

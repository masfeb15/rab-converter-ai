import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "RAB Converter AI", description: "Ubah dokumen RAB (PDF/JPG/PNG) menjadi Excel." };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0F2557" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}

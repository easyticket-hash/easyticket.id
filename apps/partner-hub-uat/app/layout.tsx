import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EasyTicket UAT — Versi 226",
  description: "Explore destinasi wisata dan aktivitas bersama EasyTicket.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="antialiased"><div style={{position:"sticky",top:0,zIndex:2147483647,background:"#FFC30E",color:"#30203f",padding:"10px 16px",font:"600 13px Arial",textAlign:"center"}}>UAT VERSI 226 · ARSIP MERCHANT 2025 + CONTOH UJI · PUBLIKASI HANYA DI SITUS TESTING · <a href="/uat/">Ganti role</a> · <a href="/partner-hub/">Partner Hub</a></div>{children}</body>
    </html>
  );
}

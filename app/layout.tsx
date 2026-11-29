import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Short — Shorts Manager", description: "Workspace produksi YouTube Shorts multi-channel" };
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="id"><body>{children}</body></html>; }

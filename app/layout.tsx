import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const forwardedHost = requestHeaders.get("x-forwarded-host");
  const rawHost = forwardedHost ?? requestHeaders.get("host") ?? "localhost";
  const safeHost = /^[a-z0-9.-]+(?::\d+)?$/i.test(rawHost) ? rawHost : "localhost";
  const forwardedProto = requestHeaders.get("x-forwarded-proto");
  const protocol = forwardedProto === "http" ? "http" : safeHost.startsWith("localhost") ? "http" : "https";
  const origin = `${protocol}://${safeHost}`;

  return {
    title: "DustForge — Durable particle sculpting",
    description:
      "A real-time volumetric sculpting engine where every gesture is a durable, replayable workflow.",
    icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
    openGraph: {
      title: "DustForge",
      description: "Durable particle sculpting. Every gesture becomes replayable history.",
      type: "website",
      images: [{ url: `${origin}/og.png`, width: 1731, height: 909, alt: "DustForge particle sculpture" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "DustForge",
      description: "Durable particle sculpting. Every gesture becomes replayable history.",
      images: [`${origin}/og.png`],
    },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable}`}>{children}</body>
    </html>
  );
}

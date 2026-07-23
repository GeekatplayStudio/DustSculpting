import type { Metadata } from "next";
import DustForge from "./DustForge";

export const metadata: Metadata = {
  title: "DustForge — Durable particle sculpting",
  description:
    "Sculpt living volumetric dust. Every gesture is a durable, replayable workflow.",
};

export default function Home() {
  return <DustForge />;
}

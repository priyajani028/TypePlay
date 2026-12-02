import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GardenInstrument } from "@/components/GardenInstrument";
import { CATALOG, GARDEN_IDS } from "@/lib/catalog";

export function generateStaticParams() {
  return GARDEN_IDS.map((world) => ({ world }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ world: string }> }): Promise<Metadata> {
  const { world } = await params;
  const entry = CATALOG.find((c) => c.id === world);
  return { title: entry?.name ?? "Garden", description: entry?.line };
}

export default async function Page({ params }: { params: Promise<{ world: string }> }) {
  const { world } = await params;
  if (!GARDEN_IDS.includes(world)) notFound();
  return <GardenInstrument worldId={world} />;
}

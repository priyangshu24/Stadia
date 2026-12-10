import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExplorerShell } from "@/components/explorer/explorer-shell";
import { venueMeta } from "@/components/stadium/venues";

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const { key } = await params;
  return { title: venueMeta(key)?.name ?? "Stadium" };
}

export default async function StadiumExplorer({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!venueMeta(key)) notFound();
  // key: switching stadium starts a fresh explorer (selections are per venue).
  return <ExplorerShell key={key} slug={key} backHref="/stadiums" backLabel="All stadiums" />;
}

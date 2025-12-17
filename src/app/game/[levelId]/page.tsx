import { notFound } from "next/navigation";

import { getLevelById, getNextLevelId } from "@/lib/levelLoader";

import { GamePageClient } from "./GamePageClient";

export default async function GameLevelPage({
  params,
}: {
  params: Promise<{ levelId: string }>;
}) {
  const { levelId } = await params;
  const level = getLevelById(levelId);
  if (!level) notFound();

  const nextLevelId = getNextLevelId(level.id);
  return <GamePageClient level={level} nextLevelId={nextLevelId} />;
}

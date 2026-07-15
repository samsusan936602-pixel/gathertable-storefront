import { resolve, sep } from "node:path";

export function resolvePrivateCandidateAsset(
  segments: string[],
  runtime: { nodeEnv?: string; previewEnabled: boolean },
) {
  if (runtime.nodeEnv === "production" || !runtime.previewEnabled) {
    throw new Error("Private candidate assets are disabled");
  }
  if (segments.length === 0 || segments.some((segment) =>
    !segment || segment === "." || segment === ".." || segment.includes("/") || segment.includes("\\")
  )) {
    throw new Error("Invalid private candidate asset path");
  }
  const root = resolve(".candidate-catalog", "images");
  const target = resolve(root, ...segments);
  if (!target.startsWith(`${root}${sep}`)) throw new Error("Invalid private candidate asset path");
  return target;
}

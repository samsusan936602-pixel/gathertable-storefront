import type { CandidateRecord } from "../../src/types/candidate-catalog";
import type { ImageAuditResult } from "./image-audit";
import { coordinateHostRequest, type RequestTiming } from "./request-coordinator";

export type ImageAuditor = (
  image: CandidateRecord["images"][number],
  destination: string,
) => Promise<ImageAuditResult>;

export async function auditCandidateImages(
  candidate: CandidateRecord,
  options: { destination: string; auditImage: ImageAuditor; requestTiming?: RequestTiming },
): Promise<CandidateRecord> {
  const images = [];
  for (const image of candidate.images) {
    const result = await coordinateHostRequest(
      image.sourceUrl,
      options.requestTiming ?? {},
      () => options.auditImage(image, options.destination),
    );
    if (result.status !== "accepted" || !result.localPath || !result.dimensions) continue;
    images.push({
      ...image,
      localPath: result.localPath,
      dimensions: result.dimensions,
      audit: { status: "accepted" as const, results: result.reasons },
    });
  }
  if (images.length > 0) return { ...candidate, images };
  return {
    ...candidate,
    images: candidate.images,
    audit: {
      ...candidate.audit,
      reviewStatus: "rejected",
      rejectionReasons: [...new Set([...candidate.audit.rejectionReasons, "no-accepted-images"])],
    },
  };
}

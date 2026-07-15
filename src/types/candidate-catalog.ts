import type { z } from "zod";

import type {
  candidateAuditSchema,
  candidateImageSchema,
  candidateRecordSchema,
  rawCandidateProductSchema,
  rawCandidateVariantSchema,
} from "../../scripts/candidate-catalog/schema";

export type RawCandidateProduct = z.infer<typeof rawCandidateProductSchema>;
export type RawCandidateVariant = z.infer<typeof rawCandidateVariantSchema>;
export type CandidateImage = z.infer<typeof candidateImageSchema>;
export type CandidateAudit = z.infer<typeof candidateAuditSchema>;
export type CandidateRecord = z.infer<typeof candidateRecordSchema>;

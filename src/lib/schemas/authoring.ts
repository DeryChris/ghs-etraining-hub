import { z } from "zod";

/**
 * Input shapes for what is left of the material pipeline.
 *
 * The authoring actions went with the workspace (ADR-0031); the one that remains
 * is the review decision, because versions sent for review before the retirement
 * still sit in the queue and somebody has to decide them. Kept out of the action
 * module so the shape can be unit-tested without a database.
 */

const uuid = z.string().uuid();

export const reviewDecisionInput = z
  .object({
    materialId: uuid,
    versionId: uuid,
    decision: z.enum(["APPROVED", "REJECTED"]),
    comment: z.string().trim().max(1000).optional(),
  })
  .strict();

export type ReviewDecision = "APPROVED" | "REJECTED";

export function field(formData: FormData, name: string): string | undefined {
  const value = formData.get(name);
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : undefined;
}

"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/index";
import { materialVersions, materials, reviewAssignments } from "@/db/schema";
import { field, reviewDecisionInput, type ReviewDecision } from "@/lib/schemas/authoring";
import { areaIdForMaterial } from "@/lib/server/authoring-queries";
import { logAudit } from "@/lib/server/audit";
import { log } from "@/lib/server/logger";
import { checkCapability } from "@/lib/server/rbac";
import { getSession } from "@/lib/server/session";
import type { Scope } from "@/lib/rbac/capabilities";

/**
 * What is left of the material pipeline: the review decision.
 *
 * The authoring workspace, the draft, the upload, the submission and the publish
 * were retired in ADR-0031 — a file now belongs to the training it was used at,
 * and a training carries its own review. This action survives because versions
 * sent for review before that decision are still in the queue, and leaving them
 * there undecidable would be worse than deciding them.
 *
 * A decision therefore closes the item rather than publishing anything:
 *
 * - **Rejected** returns the version to draft, as it always did, and the queue
 *   stops listing it.
 * - **Approved** records the decision against the version and the reviewer. It
 *   publishes nothing, because there is no longer a library to publish into.
 *
 * The queue hides a version once a decision exists (see `listReviewQueue`), so an
 * approval leaves it as surely as a refusal does. Before this change an approved
 * version stayed in review forever — publish was what took it out, and publish
 * went with the workspace.
 */

export interface AuthoringActionState {
  ok: boolean;
  message: string | null;
}

const GENERIC_FAILURE = "We could not save that. Refresh the page and try again.";

type Guarded =
  | { ok: false; message: string }
  | { ok: true; session: NonNullable<Awaited<ReturnType<typeof getSession>>> };

/** Session + area scope for a material, before the material row is trusted. */
async function guardForMaterial(action: "material.review", materialId: string): Promise<Guarded> {
  const areaId = await areaIdForMaterial(materialId);
  if (!areaId) return { ok: false, message: "That material no longer exists." };
  const scope: Scope = { areaId };
  return checkCapability(action, scope);
}

type LoadedVersion =
  | { ok: false; message: string }
  | {
      ok: true;
      material: typeof materials.$inferSelect;
      version: typeof materialVersions.$inferSelect;
    };

async function loadVersion(materialId: string, versionId: string): Promise<LoadedVersion> {
  const [row] = await db
    .select({ material: materials, version: materialVersions })
    .from(materialVersions)
    .innerJoin(materials, eq(materials.id, materialVersions.materialId))
    .where(and(eq(materialVersions.id, versionId), eq(materialVersions.materialId, materialId)))
    .limit(1);
  if (!row) return { ok: false, message: "That version no longer exists." };
  return { ok: true, ...row };
}

export async function recordReviewDecisionAction(
  _previous: AuthoringActionState,
  formData: FormData,
): Promise<AuthoringActionState> {
  const parsed = reviewDecisionInput.safeParse({
    materialId: field(formData, "materialId"),
    versionId: field(formData, "versionId"),
    decision: field(formData, "decision"),
    comment: field(formData, "comment"),
  });
  if (!parsed.success) return { ok: false, message: GENERIC_FAILURE };

  const guard = await guardForMaterial("material.review", parsed.data.materialId);
  if (!guard.ok) return { ok: false, message: guard.message };
  const { session } = guard;

  const loaded = await loadVersion(parsed.data.materialId, parsed.data.versionId);
  if (!loaded.ok) return { ok: false, message: loaded.message };
  if (loaded.version.state !== "IN_REVIEW") {
    return { ok: false, message: "Only a version that is in review can be decided." };
  }
  if (loaded.version.uploadedById === session.sub) {
    return { ok: false, message: "You uploaded this version. A different reviewer must decide on it." };
  }
  if (parsed.data.decision === "REJECTED" && !parsed.data.comment) {
    return { ok: false, message: "Tell the author what needs to change before you reject it." };
  }

  const decision: ReviewDecision = parsed.data.decision;

  try {
    await db.transaction(async (tx) => {
      const [assigned] = await tx
        .select({ id: reviewAssignments.id })
        .from(reviewAssignments)
        .where(
          and(
            eq(reviewAssignments.materialVersionId, parsed.data.versionId),
            eq(reviewAssignments.reviewerId, session.sub),
          ),
        )
        .limit(1);

      if (assigned) {
        await tx
          .update(reviewAssignments)
          .set({ decision, comment: parsed.data.comment ?? null })
          .where(eq(reviewAssignments.id, assigned.id));
      } else {
        await tx.insert(reviewAssignments).values({
          materialVersionId: parsed.data.versionId,
          reviewerId: session.sub,
          decision,
          comment: parsed.data.comment ?? null,
        });
      }

      if (decision === "REJECTED") {
        await tx.update(materialVersions).set({ state: "DRAFT" }).where(eq(materialVersions.id, parsed.data.versionId));
        await tx
          .update(materials)
          .set({ state: "DRAFT", updatedAt: new Date() })
          .where(eq(materials.id, parsed.data.materialId));
      } else {
        await tx
          .update(materialVersions)
          .set({ reviewedById: session.sub })
          .where(eq(materialVersions.id, parsed.data.versionId));
      }

      await logAudit(
        {
          actor: { sub: session.sub, role: session.role, name: session.name, staffId: session.staffId },
          action: decision === "APPROVED" ? "MATERIAL_REVIEW_APPROVED" : "MATERIAL_REVIEW_REJECTED",
          entity: "material_version",
          entityId: parsed.data.versionId,
          metadata: {
            materialId: parsed.data.materialId,
            comment: parsed.data.comment ?? null,
            pipelineRetired: true,
          },
        },
        tx,
      );
    });
  } catch (error) {
    log.error({ event: "material.review_failed", versionId: parsed.data.versionId, err: String(error) });
    return { ok: false, message: "The decision was not saved. Try again." };
  }

  revalidatePath("/review");
  return {
    ok: true,
    message:
      decision === "APPROVED"
        ? "Approved and recorded. Nothing is published: the authoring workspace was retired in favour of attaching files to the training they were used at."
        : "Returned to the author with your comment.",
  };
}

"use server";

import { can } from "@/lib/rbac/capabilities";
import { log } from "@/lib/server/logger";
import { logAudit, verifyAuditChain } from "@/lib/server/audit";
import { requireSession } from "@/lib/server/rbac";
import { getAuditEntry } from "@/lib/server/audit-queries";

export interface ChainState {
  error: string | null;
  result?: { valid: boolean; checked: number; breaks: number };
}

/**
 * Recompute the hash chain and report.
 *
 * Reading is not enough: a trail whose hashes still agree with itself is the
 * whole claim, so the check runs against the same rows the page shows and its
 * own outcome is written as an entry — a verification nobody can see is a
 * verification nobody can trust.
 */
export async function verifyChainAction(): Promise<ChainState> {
  const session = await requireSession();
  if (!can(session.role, "audit_log.read")) {
    return { error: "Only an administrator can verify the audit chain." };
  }

  try {
    const result = await verifyAuditChain();
    await logAudit({
      actor: { sub: session.sub, role: session.role, name: session.name, staffId: session.staffId },
      action: "AUDIT_CHAIN_VERIFIED",
      entity: "audit_log",
      entityId: "chain",
      metadata: { checked: result.checked, breaks: result.breaks, valid: result.valid },
    });
    return { error: null, result };
  } catch (error) {
    log.error({ event: "audit.verify_failed", error });
    return { error: "The chain could not be verified in time. Nothing was changed; try again." };
  }
}

export interface EntryState {
  error: string | null;
  entry?: {
    id: string;
    action: string;
    entity: string;
    entityId: string;
    createdAt: Date;
    actorName: string | null;
    actorStaffId: string | null;
    metadata: Record<string, unknown> | null;
    ipAddress: string | null;
    userAgent: string | null;
    hash: string | null;
    prevHash: string | null;
  };
}

/** One entry, for the detail panel. Reading a row is itself recorded. */
export async function loadAuditEntryAction(id: string): Promise<EntryState> {
  const session = await requireSession();
  if (!can(session.role, "audit_log.read")) return { error: "Only an administrator can read the audit trail." };

  const entry = await getAuditEntry(id);
  if (!entry) return { error: "That entry is no longer in the trail." };

  await logAudit({
    actor: { sub: session.sub, role: session.role, name: session.name, staffId: session.staffId },
    action: "AUDIT_ENTRY_VIEWED",
    entity: "audit_log",
    entityId: entry.id,
    metadata: { action: entry.action, entity: entry.entity },
  });

  return { error: null, entry };
}

import 'server-only';
import crypto from 'crypto';
import { headers } from 'next/headers';
import { db, type Tx } from './db';
import type { Actor } from './auth';
import { redactSensitiveData } from './audit-meta';

async function readRequestIp(): Promise<string | null> {
  try {
    const h = await headers();
    const cf = h.get('cf-connecting-ip')?.trim();
    const real = h.get('x-real-ip')?.trim();
    const fwd = h.get('x-forwarded-for')?.split(',')[0]?.trim();
    return cf || real || fwd || null;
  } catch {
    return null;
  }
}

function inferEntityFromAction(action: string): string {
  const parts = action.split('.');
  if (parts.length >= 2) {
    return parts[1] ?? '';
  }
  return parts[0] ?? '';
}

function inferEntityId(after: unknown): string {
  if (!after || typeof after !== 'object' || Array.isArray(after)) return '';
  const rec = after as Record<string, unknown>;
  for (const key of ['id', 'orderId', 'roleId', 'staffUserId', 'productId', 'variantId', 'publicId', 'number']) {
    const val = rec[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return '';
}

export async function writeAudit(
  actor: Actor,
  action: string,
  meta?: {
    entity?: string;
    entityId?: string;
    before?: unknown;
    after?: unknown;
    roleName?: string;
  },
  tx: Tx = db
) {
  try {
    const ip = await readRequestIp();
    const roleName =
      meta?.roleName ??
      (actor.type === 'staff'
        ? actor.roleName
        : actor.type === 'customer'
          ? 'Customer'
          : 'Anonymous');

    const sanitizedBefore = meta?.before ? redactSensitiveData(meta.before) : undefined;
    const sanitizedResult = meta?.after ? redactSensitiveData(meta.after) : undefined;
    const afterPayload = {
      _meta: {
        roleName,
        ...(actor.type !== 'anonymous' ? { email: actor.email } : {}),
      },
      ...(sanitizedResult !== undefined ? { result: sanitizedResult } : {}),
    };

    const entity = meta?.entity || inferEntityFromAction(action);
    const entityId = meta?.entityId || inferEntityId(meta?.after);

    await tx.auditLog.create({
      data: {
        actorType: actor.type.toUpperCase(),
        actorId: actor.id,
        actorName: actor.type === 'anonymous' ? 'Anonymous' : actor.name,
        action,
        entity,
        entityId,
        beforeJson: sanitizedBefore
          ? (JSON.parse(JSON.stringify(sanitizedBefore)) as object)
          : undefined,
        afterJson: JSON.parse(JSON.stringify(afterPayload)) as object,
        ip,
        requestId: crypto.randomBytes(6).toString('hex'),
      },
    });
  } catch (err) {
    console.error('[AuditLog] Failed to write audit entry:', err);
  }
}

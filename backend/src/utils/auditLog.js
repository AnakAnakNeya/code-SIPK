import AuditLog from '../models/AuditLog.js';

/**
 * Mencatat aktivitas ke AuditLog secara konsisten lintas seluruh modul (Sprint 1, 2, dan 3).
 * Mendukung pemanggilan gaya Sprint 1 ({ actorId, action, entity, entityId, meta, ip })
 * maupun gaya Sprint 2/3 ({ userId, action, resource, resourceId, details, ip }).
 */
export async function write({
  actorId = null,
  userId = null,
  action,
  entity,
  resource,
  entityId,
  resourceId,
  meta,
  details,
  ip,
}) {
  try {
    const resolvedActor = actorId ?? userId ?? null;
    const resolvedEntity = entity ?? resource ?? undefined;
    const rawId = entityId ?? resourceId;
    const resolvedMeta = meta ?? details ?? undefined;

    await AuditLog.create({
      actorId: resolvedActor,
      action,
      entity: resolvedEntity,
      entityId: rawId != null ? String(rawId) : undefined,
      meta: resolvedMeta,
      ip,
    });
  } catch (err) {
    console.error('[auditLog] gagal menulis:', err.message);
  }
}

export const auditLog = { write };
export default auditLog;

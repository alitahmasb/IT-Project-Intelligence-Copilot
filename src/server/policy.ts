import crypto from 'node:crypto';
import { db } from '../db/index.ts';
import { auditLogs } from '../db/schema.ts';
import type { DbUser } from '../db/users.ts';

export type AccessScope =
  | 'Personal'
  | 'Project'
  | 'Department'
  | 'Organization'
  | 'System';

/**
 * Authorization First RBAC + ABAC evaluator (ADR-009).
 * Fails closed whenever principal or scope attributes are missing.
 */
export function canAccessScope(params: {
  actor: DbUser | undefined;
  resourceScope: string;
  resourceOwnerUid: string;
  resourceDepartment: string;
  isProjectMember: boolean;
}): boolean {
  const { actor, resourceScope, resourceOwnerUid, resourceDepartment, isProjectMember } = params;
  if (!actor || !actor.uid) return false;

  switch (resourceScope) {
    case 'Personal':
      return actor.uid === resourceOwnerUid;
    case 'Project':
      return (
        isProjectMember ||
        actor.uid === resourceOwnerUid ||
        actor.role === 'Executive' ||
        actor.role === 'SystemAdmin'
      );
    case 'Department':
      return (
        actor.department.toLowerCase() === resourceDepartment.toLowerCase() &&
        (actor.role === 'DepartmentManager' ||
          actor.role === 'Executive' ||
          actor.role === 'SystemAdmin')
      );
    case 'Organization':
      return actor.role === 'Executive' || actor.role === 'SystemAdmin';
    case 'System':
      return actor.role === 'SystemAdmin';
    default:
      return false;
  }
}

export async function recordAudit(params: {
  actorUid: string;
  operation: string;
  targetType: string;
  targetId: string | number;
  outcome: 'Allowed' | 'Denied' | 'Error';
  correlationId?: string;
}): Promise<string> {
  const correlationId = params.correlationId || crypto.randomBytes(6).toString('hex');
  try {
    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      operation: params.operation,
      targetType: params.targetType,
      targetId: String(params.targetId),
      outcome: params.outcome,
      correlationId,
    });
  } catch (error) {
    console.error('Audit log insert failed:', error);
  }
  return correlationId;
}

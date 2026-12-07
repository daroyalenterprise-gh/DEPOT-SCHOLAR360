import { NextFunction, Request, Response } from 'express';
import { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getUserEffectiveProfile } from '../db/seed.ts';
import { db } from '../db/index.ts';
import { auditLogs } from '../db/schema.ts';

export type AppRole = 'super_admin' | 'school_admin' | 'teacher' | 'student' | 'parent';

export interface AuthRequest extends Request {
  authUser?: {
    token: DecodedIdToken;
    profileId: string;
    email: string;
    fullName: string;
    roles: AppRole[];
    effectiveRole: AppRole;
    isPreviewMode: boolean;
    status: string;
  };
}

const VALID_ROLES: AppRole[] = ['super_admin', 'school_admin', 'teacher', 'student', 'parent'];

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
  }

  const idToken = authHeader.split('Bearer ')[1];
  try {
    const decodedToken = await adminAuth.verifyIdToken(idToken);
    if (!decodedToken.email) {
      return res.status(401).json({ error: 'Unauthorized: Verified email required' });
    }

    const { profile, roles } = await getUserEffectiveProfile(
      decodedToken.uid,
      decodedToken.email,
      decodedToken.name
    );

    if (profile.status === 'suspended') {
      return res.status(403).json({
        error: 'Account suspended. Contact the School Administrator at Police Depot 1 JHS.',
      });
    }

    const typedRoles = roles.filter((r): r is AppRole => VALID_ROLES.includes(r as AppRole));
    const primaryRole: AppRole =
      typedRoles.includes('super_admin')
        ? 'super_admin'
        : typedRoles.includes('school_admin')
          ? 'school_admin'
          : typedRoles[0] ?? 'teacher';

    // Strictly allow role preview ONLY for verified super_admin
    const previewHeader = req.headers['x-preview-role'] as string | undefined;
    let effectiveRole: AppRole = primaryRole;
    let isPreviewMode = false;

    if (
      previewHeader &&
      typedRoles.includes('super_admin') &&
      VALID_ROLES.includes(previewHeader as AppRole)
    ) {
      effectiveRole = previewHeader as AppRole;
      isPreviewMode = effectiveRole !== primaryRole;
    }

    req.authUser = {
      token: decodedToken,
      profileId: profile.id,
      email: profile.email,
      fullName: profile.fullName,
      roles: typedRoles,
      effectiveRole,
      isPreviewMode,
      status: profile.status,
    };

    next();
  } catch (error) {
    console.error('Authentication verification failed:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired session token' });
  }
};

export const requireRole = (...allowed: AppRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const role = req.authUser.effectiveRole;
    if (!allowed.includes(role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowed.join(' or ')}.`,
      });
    }
    next();
  };
};

export async function recordAuditLog(params: {
  actorProfileId?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, any>;
  ipAddress?: string | null;
}) {
  try {
    await db.insert(auditLogs).values({
      actorProfileId: params.actorProfileId ?? null,
      actorEmail: params.actorEmail ?? null,
      actorRole: params.actorRole ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      details: params.details ?? {},
      ipAddress: params.ipAddress ?? null,
    });
  } catch (err) {
    console.error('Failed to record audit log:', err);
  }
}

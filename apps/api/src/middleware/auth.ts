import type { NextFunction, Request, Response } from 'express';
import {
  UuidSchema,
  type AuthenticatedUser,
  type MandalMembershipSummary,
  type MandalRole,
  type Permission,
  type PlatformRole,
} from '@baps-sabha/shared';
import {
  getPermissionsForMandalRole,
  getPermissionsForPlatformRoles,
  getSupportAccessPermissions,
  type AuthRepository,
} from '../services/authService.js';
import { AppError } from './errorHandler.js';

export interface RequestAuthContext {
  user: AuthenticatedUser;
  platformRoles: PlatformRole[];
  platformPermissions: Permission[];
}

export interface RequestMandalContext {
  mandalId: string;
  accessType: 'MEMBERSHIP' | 'SUPPORT_SESSION';
  membership: MandalMembershipSummary | null;
  role: MandalRole | null;
  permissions: Permission[];
}

declare global {
  namespace Express {
    interface Request {
      auth?: RequestAuthContext;
      mandalContext?: RequestMandalContext;
    }
  }
}

export function authenticateUser(authRepo: AuthRepository) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const header = req.header('authorization');
      if (!header || !header.startsWith('Bearer ')) {
        throw new AppError(401, 'UNAUTHENTICATED', 'Missing or malformed Bearer token');
      }

      const token = header.slice('Bearer '.length).trim();
      if (!token) {
        throw new AppError(401, 'UNAUTHENTICATED', 'Empty authentication token');
      }

      const identity = await authRepo.verifyAccessToken(token);
      const [user, platformRoles] = await Promise.all([
        authRepo.getApplicationUser(identity.authUid),
        authRepo.getPlatformRoles(identity.authUid),
      ]);

      if (!user) {
        throw new AppError(401, 'USER_NOT_PROVISIONED', 'Application user record not found');
      }
      if (!user.isActive) {
        throw new AppError(403, 'USER_INACTIVE', 'Your user account has been deactivated');
      }

      req.auth = {
        user,
        platformRoles,
        platformPermissions: getPermissionsForPlatformRoles(platformRoles),
      };

      next();
    } catch (err) {
      next(err);
    }
  };
}

export function resolveMandalContext(authRepo: AuthRepository) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
      }

      const rawParamMandalId = req.params.mandalId;
      const paramMandalId = Array.isArray(rawParamMandalId)
        ? rawParamMandalId[0]
        : rawParamMandalId;
      const headerMandalId = req.header('x-mandal-id');
      const bodyMandalId =
        req.body && typeof req.body === 'object'
          ? (req.body.mandalId ?? req.body.mandal_id)
          : undefined;

      if (paramMandalId && headerMandalId && paramMandalId !== headerMandalId) {
        throw new AppError(
          409,
          'MANDAL_CONTEXT_CONFLICT',
          'Mandal ID in route parameter conflicts with X-Mandal-Id header'
        );
      }

      const targetMandalId = paramMandalId ?? headerMandalId;
      if (!targetMandalId) {
        throw new AppError(409, 'MANDAL_CONTEXT_REQUIRED', 'Mandal context is required');
      }

      if (!UuidSchema.safeParse(targetMandalId).success) {
        throw new AppError(400, 'INVALID_MANDAL_ID', 'Invalid Mandal ID format');
      }

      if (typeof bodyMandalId === 'string' && bodyMandalId !== targetMandalId) {
        throw new AppError(
          409,
          'MANDAL_ID_TAMPERING',
          'Request body mandalId does not match active Mandal context'
        );
      }

      const memberships = await authRepo.getMandalMemberships(req.auth.user.id);
      const membership = memberships.find((m) => m.mandalId === targetMandalId);

      if (membership) {
        if (membership.membershipStatus !== 'ACTIVE') {
          throw new AppError(403, 'MEMBERSHIP_INACTIVE', 'Your Mandal membership is inactive');
        }
        if (membership.mandalStatus !== 'ACTIVE') {
          throw new AppError(
            403,
            'MANDAL_NOT_ACTIVE',
            `Mandal access denied because Mandal is ${membership.mandalStatus}`
          );
        }

        req.mandalContext = {
          mandalId: targetMandalId,
          accessType: 'MEMBERSHIP',
          membership,
          role: membership.role,
          permissions: getPermissionsForMandalRole(membership.role),
        };
        next();
        return;
      }

      if (req.auth.platformRoles.includes('SUPER_ADMIN')) {
        const hasSupport = await authRepo.hasActiveSupportAccess(
          req.auth.user.id,
          targetMandalId
        );
        if (hasSupport) {
          req.mandalContext = {
            mandalId: targetMandalId,
            accessType: 'SUPPORT_SESSION',
            membership: null,
            role: null,
            permissions: getSupportAccessPermissions(),
          };
          next();
          return;
        }
        throw new AppError(
          403,
          'SUPPORT_ACCESS_REQUIRED',
          'Platform Super Admin requires an active audited support session to access Mandal operational data'
        );
      }

      throw new AppError(403, 'MANDAL_ACCESS_DENIED', 'You do not have access to this Mandal');
    } catch (err) {
      next(err);
    }
  };
}

export function requirePlatformRole(...allowedRoles: PlatformRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError(401, 'UNAUTHENTICATED', 'Authentication required'));
      return;
    }
    const hasRole = allowedRoles.some((r) => req.auth!.platformRoles.includes(r));
    if (!hasRole) {
      next(new AppError(403, 'PLATFORM_ROLE_REQUIRED', 'Insufficient platform role'));
      return;
    }
    next();
  };
}

export function requireMandalRole(...allowedRoles: MandalRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError(401, 'UNAUTHENTICATED', 'Authentication required'));
      return;
    }
    if (!req.mandalContext) {
      next(new AppError(409, 'MANDAL_CONTEXT_REQUIRED', 'Mandal context not resolved'));
      return;
    }
    if (!req.mandalContext.role || !allowedRoles.includes(req.mandalContext.role)) {
      next(new AppError(403, 'MANDAL_ROLE_REQUIRED', 'Insufficient Mandal role'));
      return;
    }
    next();
  };
}

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError(401, 'UNAUTHENTICATED', 'Authentication required'));
      return;
    }
    const granted = new Set<Permission>([
      ...req.auth.platformPermissions,
      ...(req.mandalContext?.permissions ?? []),
    ]);
    if (!granted.has(permission)) {
      next(new AppError(403, 'PERMISSION_DENIED', `Missing required permission: ${permission}`));
      return;
    }
    next();
  };
}

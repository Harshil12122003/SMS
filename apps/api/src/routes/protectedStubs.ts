import { Router } from 'express';
import type { AuthRepository } from '../services/authService.js';
import {
  authenticateUser,
  requireMandalRole,
  requirePermission,
  requirePlatformRole,
  resolveMandalContext,
} from '../middleware/auth.js';

export function createProtectedStubsRouter(authRepo: AuthRepository): Router {
  const router = Router();
  const requireAuth = authenticateUser(authRepo);
  const withMandal = resolveMandalContext(authRepo);

  router.get(
    '/platform/overview',
    requireAuth,
    requirePlatformRole('SUPER_ADMIN'),
    requirePermission('platform:mandals:manage'),
    (req, res) => {
      res.status(200).json({
        scope: 'PLATFORM',
        userId: req.auth!.user.id,
        roles: req.auth!.platformRoles,
      });
    }
  );

  router.get(
    '/mandals/:mandalId/nirikshak/overview',
    requireAuth,
    withMandal,
    requireMandalRole('NIRIKSHAK'),
    requirePermission('mandal:settings:manage'),
    (req, res) => {
      res.status(200).json({
        scope: 'MANDAL_NIRIKSHAK',
        mandalId: req.mandalContext!.mandalId,
        role: req.mandalContext!.role,
      });
    }
  );

  router.get(
    '/mandals/:mandalId/karyakar/overview',
    requireAuth,
    withMandal,
    requireMandalRole('SAMPARK_KARYAKAR', 'NIRIKSHAK'),
    requirePermission('reports:team:read'),
    (req, res) => {
      res.status(200).json({
        scope: 'MANDAL_KARYAKAR',
        mandalId: req.mandalContext!.mandalId,
        role: req.mandalContext!.role,
      });
    }
  );

  router.get(
    '/mandals/:mandalId/members',
    requireAuth,
    withMandal,
    requirePermission('members:read'),
    (req, res) => {
      res.status(200).json({
        mandalId: req.mandalContext!.mandalId,
        accessType: req.mandalContext!.accessType,
        members: [],
      });
    }
  );

  return router;
}

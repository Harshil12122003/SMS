import { Router } from 'express';
import {
  AssignNirikshakSchema,
  CreateMandalWorkflowSchema,
  CreateSupportAccessSchema,
  MandalLifecycleReasonSchema,
  MandalStatusSchema,
  ToggleMembershipStatusSchema,
  ToggleUserActiveSchema,
  UpdatePlatformMandalSchema,
  UpdatePlatformSettingsSchema,
  UuidSchema,
} from '@baps-sabha/shared';
import type { AuthRepository } from '../services/authService.js';
import type { PlatformRepository } from '../services/platformService.js';
import {
  authenticateUser,
  requirePermission,
  requirePlatformRole,
} from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

function singleParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
}

export function createPlatformRouter(
  authRepo: AuthRepository,
  platformRepo: PlatformRepository
): Router {
  const router = Router();
  router.use(authenticateUser(authRepo), requirePlatformRole('SUPER_ADMIN'));

  router.get('/overview', requirePermission('platform:mandals:manage'), async (_req, res, next) => {
    try {
      const overview = await platformRepo.getOverview();
      res.status(200).json(overview);
    } catch (err) {
      next(err);
    }
  });

  router.get('/mandals', requirePermission('platform:mandals:manage'), async (req, res, next) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const location = typeof req.query.location === 'string' ? req.query.location : undefined;
      const statusRaw = typeof req.query.status === 'string' ? req.query.status : undefined;
      const status = statusRaw ? MandalStatusSchema.parse(statusRaw) : undefined;
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 10) || 10));

      const result = await platformRepo.listMandals({ search, status, location, page, pageSize });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/mandals', requirePermission('platform:mandals:manage'), async (req, res, next) => {
    try {
      const parsed = CreateMandalWorkflowSchema.parse(req.body);
      const created = await platformRepo.createMandalWithNirikshak(req.auth!.user.id, parsed);
      res.status(201).json({ mandal: created });
    } catch (err) {
      next(err);
    }
  });

  router.get('/mandals/:mandalId', requirePermission('platform:mandals:manage'), async (req, res, next) => {
    try {
      const mandalId = UuidSchema.parse(singleParam(req.params.mandalId));
      const mandal = await platformRepo.getMandalById(mandalId);
      if (!mandal) {
        throw new AppError(404, 'MANDAL_NOT_FOUND', 'Mandal not found');
      }
      res.status(200).json({ mandal });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/mandals/:mandalId', requirePermission('platform:mandals:manage'), async (req, res, next) => {
    try {
      const mandalId = UuidSchema.parse(singleParam(req.params.mandalId));
      const parsed = UpdatePlatformMandalSchema.parse(req.body);
      const updated = await platformRepo.updateMandal(req.auth!.user.id, mandalId, parsed);
      res.status(200).json({ mandal: updated });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/mandals/:mandalId/activate',
    requirePermission('platform:mandals:manage'),
    async (req, res, next) => {
      try {
        const mandalId = UuidSchema.parse(singleParam(req.params.mandalId));
        const updated = await platformRepo.changeMandalStatus(
          req.auth!.user.id,
          mandalId,
          'ACTIVE'
        );
        res.status(200).json({ mandal: updated });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/mandals/:mandalId/suspend',
    requirePermission('platform:mandals:manage'),
    async (req, res, next) => {
      try {
        const mandalId = UuidSchema.parse(singleParam(req.params.mandalId));
        const { reason } = MandalLifecycleReasonSchema.parse(req.body);
        const updated = await platformRepo.changeMandalStatus(
          req.auth!.user.id,
          mandalId,
          'SUSPENDED',
          reason
        );
        res.status(200).json({ mandal: updated });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/mandals/:mandalId/archive',
    requirePermission('platform:mandals:manage'),
    async (req, res, next) => {
      try {
        const mandalId = UuidSchema.parse(singleParam(req.params.mandalId));
        const { reason } = MandalLifecycleReasonSchema.parse(req.body);
        const updated = await platformRepo.changeMandalStatus(
          req.auth!.user.id,
          mandalId,
          'ARCHIVED',
          reason
        );
        res.status(200).json({ mandal: updated });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/nirikshaks', requirePermission('platform:mandals:manage'), async (req, res, next) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const items = await platformRepo.listNirikshaks(search);
      res.status(200).json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/mandals/:mandalId/nirikshak',
    requirePermission('platform:mandals:manage'),
    async (req, res, next) => {
      try {
        const mandalId = UuidSchema.parse(singleParam(req.params.mandalId));
        const parsed = AssignNirikshakSchema.parse(req.body);
        const nirikshak = await platformRepo.assignOrReplaceNirikshak(
          req.auth!.user.id,
          mandalId,
          parsed
        );
        res.status(200).json({ nirikshak });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/nirikshaks/:membershipId/status',
    requirePermission('platform:mandals:manage'),
    async (req, res, next) => {
      try {
        const membershipId = UuidSchema.parse(singleParam(req.params.membershipId));
        const { status } = ToggleMembershipStatusSchema.parse(req.body);
        const nirikshak = await platformRepo.setMembershipStatus(
          req.auth!.user.id,
          membershipId,
          status
        );
        res.status(200).json({ nirikshak });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/users', requirePermission('platform:mandals:manage'), async (req, res, next) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const items = await platformRepo.listUsers(search);
      res.status(200).json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/users/:userId/status',
    requirePermission('platform:mandals:manage'),
    async (req, res, next) => {
      try {
        const targetUserId = UuidSchema.parse(singleParam(req.params.userId));
        const { isActive } = ToggleUserActiveSchema.parse(req.body);
        const user = await platformRepo.setUserActive(req.auth!.user.id, targetUserId, isActive);
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/support-access', requirePermission('platform:support:manage'), async (_req, res, next) => {
    try {
      const items = await platformRepo.listSupportAccess();
      res.status(200).json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.post('/support-access', requirePermission('platform:support:manage'), async (req, res, next) => {
    try {
      const parsed = CreateSupportAccessSchema.parse(req.body);
      const session = await platformRepo.createSupportAccess(req.auth!.user.id, parsed);
      res.status(201).json({ session });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/support-access/:id/revoke',
    requirePermission('platform:support:manage'),
    async (req, res, next) => {
      try {
        const sessionId = UuidSchema.parse(singleParam(req.params.id));
        const session = await platformRepo.revokeSupportAccess(req.auth!.user.id, sessionId);
        res.status(200).json({ session });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/activity-logs', requirePermission('platform:audit:read'), async (req, res, next) => {
    try {
      const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 100) || 100));
      const items = await platformRepo.listActivityLogs(limit);
      res.status(200).json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.get('/settings', requirePermission('platform:mandals:manage'), async (_req, res, next) => {
    try {
      const settings = await platformRepo.getSettings();
      res.status(200).json({ settings });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/settings', requirePermission('platform:mandals:manage'), async (req, res, next) => {
    try {
      const parsed = UpdatePlatformSettingsSchema.parse(req.body);
      const settings = await platformRepo.updateSettings(req.auth!.user.id, parsed);
      res.status(200).json({ settings });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

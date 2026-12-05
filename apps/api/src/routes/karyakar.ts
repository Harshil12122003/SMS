import { Router } from 'express';
import {
  CreateMemberSchema,
  KaryakarMarkAttendanceSchema,
  UpdateMemberSchema,
  UuidSchema,
} from '@baps-sabha/shared';
import type { AuthRepository } from '../services/authService.js';
import type { KaryakarRepository } from '../services/karyakarService.js';
import {
  authenticateUser,
  requireMandalRole,
  requirePermission,
  resolveMandalContext,
} from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

function singleParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
}

export function createKaryakarRouter(
  authRepo: AuthRepository,
  karyakarRepo: KaryakarRepository
): Router {
  const router = Router({ mergeParams: true });

  router.use(
    authenticateUser(authRepo),
    resolveMandalContext(authRepo),
    requireMandalRole('SAMPARK_KARYAKAR')
  );

  router.get('/dashboard', requirePermission('reports:team:read'), async (req, res, next) => {
    try {
      const data = await karyakarRepo.getDashboard(
        req.mandalContext!.mandalId,
        req.auth!.user.id
      );
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  });

  router.get('/members', requirePermission('members:read'), async (req, res, next) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const items = await karyakarRepo.listAssignedMembers(
        req.mandalContext!.mandalId,
        req.auth!.user.id,
        search
      );
      res.status(200).json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.post('/members', requirePermission('members:create'), async (req, res, next) => {
    try {
      const parsed = CreateMemberSchema.parse(req.body);
      const member = await karyakarRepo.createAssignedMember(
        req.mandalContext!.mandalId,
        req.auth!.user.id,
        {
          fullName: parsed.fullName,
          phone: parsed.phone,
          email: parsed.email,
          address: parsed.address,
          joiningDate: parsed.joiningDate,
        }
      );
      res.status(201).json({ member });
    } catch (err) {
      next(err);
    }
  });

  router.get('/members/:memberId', requirePermission('members:read'), async (req, res, next) => {
    try {
      const memberId = UuidSchema.parse(singleParam(req.params.memberId));
      const profile = await karyakarRepo.getAssignedMemberProfile(
        req.mandalContext!.mandalId,
        req.auth!.user.id,
        memberId
      );
      if (!profile) {
        throw new AppError(403, 'TEAM_ACCESS_DENIED', 'Member not found in your assigned team');
      }
      res.status(200).json(profile);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/members/:memberId', requirePermission('members:update'), async (req, res, next) => {
    try {
      const memberId = UuidSchema.parse(singleParam(req.params.memberId));
      const parsed = UpdateMemberSchema.parse(req.body);
      const member = await karyakarRepo.updateAssignedMember(
        req.mandalContext!.mandalId,
        req.auth!.user.id,
        memberId,
        {
          fullName: parsed.fullName,
          phone: parsed.phone,
          email: parsed.email,
          address: parsed.address,
        }
      );
      res.status(200).json({ member });
    } catch (err) {
      next(err);
    }
  });

  router.get('/sabha-events', requirePermission('sabha:read'), async (req, res, next) => {
    try {
      const items = await karyakarRepo.listSabhaEvents(req.mandalContext!.mandalId);
      res.status(200).json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/attendance/:eventId',
    requirePermission('attendance:mark_team'),
    async (req, res, next) => {
      try {
        const eventId = UuidSchema.parse(singleParam(req.params.eventId));
        const data = await karyakarRepo.getSabhaAttendance(
          req.mandalContext!.mandalId,
          req.auth!.user.id,
          eventId
        );
        res.status(200).json(data);
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/attendance/:eventId',
    requirePermission('attendance:mark_team'),
    async (req, res, next) => {
      try {
        const eventId = UuidSchema.parse(singleParam(req.params.eventId));
        const parsed = KaryakarMarkAttendanceSchema.parse(req.body);
        const data = await karyakarRepo.markSabhaAttendance(
          req.mandalContext!.mandalId,
          req.auth!.user.id,
          eventId,
          parsed.records
        );
        res.status(200).json(data);
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/history', requirePermission('reports:team:read'), async (req, res, next) => {
    try {
      const items = await karyakarRepo.getHistory(
        req.mandalContext!.mandalId,
        req.auth!.user.id
      );
      res.status(200).json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.get('/performance', requirePermission('reports:team:read'), async (req, res, next) => {
    try {
      const data = await karyakarRepo.getPerformance(
        req.mandalContext!.mandalId,
        req.auth!.user.id
      );
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/absence-warnings',
    requirePermission('reports:team:read'),
    async (req, res, next) => {
      try {
        const items = await karyakarRepo.getAbsenceWarnings(
          req.mandalContext!.mandalId,
          req.auth!.user.id
        );
        res.status(200).json({ items });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}

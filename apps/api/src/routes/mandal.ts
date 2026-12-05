import { Router } from 'express';
import {
  CreateKaryakarSchema,
  CreateMemberSchema,
  CreateSabhaEventSchema,
  MandalAttendanceUpdateSchema,
  ReactivateMemberSchema,
  ToggleMembershipStatusSchema,
  TransferMemberSchema,
  UpdateKaryakarSchema,
  UpdateMandalSettingsSchema,
  UpdateMemberSchema,
  UpdateSabhaEventSchema,
  UpdateSabhaStatusSchema,
  UpsertSabhaVisitorsSchema,
  UuidSchema,
} from '@baps-sabha/shared';
import type { AuthRepository } from '../services/authService.js';
import type { MandalRepository } from '../services/mandalService.js';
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

export function createMandalRouter(
  authRepo: AuthRepository,
  mandalRepo: MandalRepository
): Router {
  const router = Router({ mergeParams: true });

  router.use(
    authenticateUser(authRepo),
    resolveMandalContext(authRepo),
    requireMandalRole('NIRIKSHAK')
  );

  // Dashboard
  router.get('/dashboard', requirePermission('reports:mandal:read'), async (req, res, next) => {
    try {
      const data = await mandalRepo.getDashboard(req.mandalContext!.mandalId);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  });

  // Haribhakto / Members
  router.get('/members', requirePermission('members:read'), async (req, res, next) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const statusRaw = typeof req.query.status === 'string' ? req.query.status : undefined;
      const status =
        statusRaw === 'ACTIVE' || statusRaw === 'DEACTIVATED' ? statusRaw : undefined;
      const karyakarId =
        typeof req.query.karyakarId === 'string' && req.query.karyakarId
          ? UuidSchema.parse(req.query.karyakarId)
          : undefined;
      const unassignedOnly = req.query.unassignedOnly === 'true';
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 15) || 15));

      const result = await mandalRepo.listMembers(req.mandalContext!.mandalId, {
        search,
        status,
        karyakarId,
        unassignedOnly,
        page,
        pageSize,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/members', requirePermission('members:create'), async (req, res, next) => {
    try {
      const parsed = CreateMemberSchema.parse(req.body);
      const optionalId =
        req.body && typeof req.body === 'object' && typeof req.body.id === 'string'
          ? UuidSchema.parse(req.body.id)
          : undefined;

      const member = await mandalRepo.createMember(
        req.mandalContext!.mandalId,
        req.auth!.user.id,
        { ...parsed, id: optionalId }
      );
      res.status(201).json({ member });
    } catch (err) {
      next(err);
    }
  });

  router.get('/members/:memberId', requirePermission('members:read'), async (req, res, next) => {
    try {
      const memberId = UuidSchema.parse(singleParam(req.params.memberId));
      const profile = await mandalRepo.getMemberProfile(req.mandalContext!.mandalId, memberId);
      if (!profile) throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found');
      res.status(200).json(profile);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/members/:memberId', requirePermission('members:update'), async (req, res, next) => {
    try {
      const memberId = UuidSchema.parse(singleParam(req.params.memberId));
      const parsed = UpdateMemberSchema.parse(req.body);
      const member = await mandalRepo.updateMember(
        req.mandalContext!.mandalId,
        req.auth!.user.id,
        memberId,
        parsed
      );
      res.status(200).json({ member });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/members/:memberId/transfer',
    requirePermission('members:transfer'),
    async (req, res, next) => {
      try {
        const memberId = UuidSchema.parse(singleParam(req.params.memberId));
        const parsed = TransferMemberSchema.parse(req.body);
        const member = await mandalRepo.transferMember(
          req.mandalContext!.mandalId,
          req.auth!.user.id,
          memberId,
          parsed.newKaryakarId,
          parsed.reason
        );
        res.status(200).json({ member });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/members/:memberId/reactivate',
    requirePermission('members:reactivate'),
    async (req, res, next) => {
      try {
        const memberId = UuidSchema.parse(singleParam(req.params.memberId));
        const { reason } = ReactivateMemberSchema.parse(req.body);
        const member = await mandalRepo.reactivateMember(
          req.mandalContext!.mandalId,
          req.auth!.user.id,
          memberId,
          reason
        );
        res.status(200).json({ member });
      } catch (err) {
        next(err);
      }
    }
  );

  // Sampark Karyakars
  router.get('/karyakars', requirePermission('mandal:karyakars:manage'), async (req, res, next) => {
    try {
      const items = await mandalRepo.listKaryakars(req.mandalContext!.mandalId);
      res.status(200).json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.post('/karyakars', requirePermission('mandal:karyakars:manage'), async (req, res, next) => {
    try {
      const parsed = CreateKaryakarSchema.parse(req.body);
      const karyakar = await mandalRepo.createKaryakar(
        req.mandalContext!.mandalId,
        req.auth!.user.id,
        parsed
      );
      res.status(201).json({ karyakar });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/karyakars/:karyakarId',
    requirePermission('mandal:karyakars:manage'),
    async (req, res, next) => {
      try {
        const karyakarId = UuidSchema.parse(singleParam(req.params.karyakarId));
        const profile = await mandalRepo.getKaryakarProfile(
          req.mandalContext!.mandalId,
          karyakarId
        );
        if (!profile) throw new AppError(404, 'KARYAKAR_NOT_FOUND', 'Karyakar not found');
        res.status(200).json(profile);
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/karyakars/:karyakarId',
    requirePermission('mandal:karyakars:manage'),
    async (req, res, next) => {
      try {
        const karyakarId = UuidSchema.parse(singleParam(req.params.karyakarId));
        const parsed = UpdateKaryakarSchema.parse(req.body);
        const karyakar = await mandalRepo.updateKaryakar(
          req.mandalContext!.mandalId,
          req.auth!.user.id,
          karyakarId,
          parsed
        );
        res.status(200).json({ karyakar });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/karyakars/:karyakarId/status',
    requirePermission('mandal:karyakars:manage'),
    async (req, res, next) => {
      try {
        const karyakarId = UuidSchema.parse(singleParam(req.params.karyakarId));
        const { status } = ToggleMembershipStatusSchema.parse(req.body);
        const karyakar = await mandalRepo.setKaryakarStatus(
          req.mandalContext!.mandalId,
          req.auth!.user.id,
          karyakarId,
          status
        );
        res.status(200).json({ karyakar });
      } catch (err) {
        next(err);
      }
    }
  );

  // Sabha Events
  router.get('/sabha-events', requirePermission('sabha:read'), async (req, res, next) => {
    try {
      const items = await mandalRepo.listSabhaEvents(req.mandalContext!.mandalId);
      res.status(200).json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.post('/sabha-events', requirePermission('sabha:manage'), async (req, res, next) => {
    try {
      const parsed = CreateSabhaEventSchema.parse(req.body);
      const sabha = await mandalRepo.createSabhaEvent(
        req.mandalContext!.mandalId,
        req.auth!.user.id,
        parsed
      );
      res.status(201).json({ sabha });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/sabha-events/:sabhaEventId',
    requirePermission('sabha:manage'),
    async (req, res, next) => {
      try {
        const sabhaEventId = UuidSchema.parse(singleParam(req.params.sabhaEventId));
        const parsed = UpdateSabhaEventSchema.parse(req.body);
        const sabha = await mandalRepo.updateSabhaEvent(
          req.mandalContext!.mandalId,
          req.auth!.user.id,
          sabhaEventId,
          parsed
        );
        res.status(200).json({ sabha });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/sabha-events/:sabhaEventId/status',
    requirePermission('sabha:manage'),
    async (req, res, next) => {
      try {
        const sabhaEventId = UuidSchema.parse(singleParam(req.params.sabhaEventId));
        const { status } = UpdateSabhaStatusSchema.parse(req.body);
        const sabha = await mandalRepo.changeSabhaStatus(
          req.mandalContext!.mandalId,
          req.auth!.user.id,
          sabhaEventId,
          status
        );
        res.status(200).json({ sabha });
      } catch (err) {
        next(err);
      }
    }
  );

  // Attendance Monitoring
  router.get(
    '/attendance/:sabhaEventId',
    requirePermission('attendance:manage_all'),
    async (req, res, next) => {
      try {
        const sabhaEventId = UuidSchema.parse(singleParam(req.params.sabhaEventId));
        const detail = await mandalRepo.getSabhaAttendance(
          req.mandalContext!.mandalId,
          sabhaEventId
        );
        res.status(200).json(detail);
      } catch (err) {
        next(err);
      }
    }
  );

  router.put(
    '/attendance',
    requirePermission('attendance:manage_all'),
    async (req, res, next) => {
      try {
        const parsed = MandalAttendanceUpdateSchema.parse(req.body);
        const detail = await mandalRepo.updateSabhaAttendance(
          req.mandalContext!.mandalId,
          req.auth!.user.id,
          parsed.sabhaEventId,
          parsed.records,
          parsed.correctionReason
        );
        res.status(200).json(detail);
      } catch (err) {
        next(err);
      }
    }
  );

  // Session-Only Visitors
  router.get('/visitors', requirePermission('visitors:manage'), async (req, res, next) => {
    try {
      const items = await mandalRepo.listVisitors(req.mandalContext!.mandalId);
      res.status(200).json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.put(
    '/visitors/:sabhaEventId',
    requirePermission('visitors:manage'),
    async (req, res, next) => {
      try {
        const sabhaEventId = UuidSchema.parse(singleParam(req.params.sabhaEventId));
        const parsed = UpsertSabhaVisitorsSchema.parse(req.body);
        const visitor = await mandalRepo.upsertVisitors(
          req.mandalContext!.mandalId,
          req.auth!.user.id,
          sabhaEventId,
          parsed.visitorCount,
          parsed.notes
        );
        res.status(200).json({ visitor });
      } catch (err) {
        next(err);
      }
    }
  );

  // Rankings & Reports
  router.get('/reports', requirePermission('reports:mandal:read'), async (req, res, next) => {
    try {
      const reports = await mandalRepo.getReports(req.mandalContext!.mandalId);
      res.status(200).json(reports);
    } catch (err) {
      next(err);
    }
  });

  // Read-only Audit Logs
  router.get('/audit-logs', requirePermission('reports:mandal:read'), async (req, res, next) => {
    try {
      const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 100) || 100));
      const items = await mandalRepo.listAuditLogs(req.mandalContext!.mandalId, limit);
      res.status(200).json({ items });
    } catch (err) {
      next(err);
    }
  });

  // Mandal Settings
  router.get('/settings', requirePermission('mandal:settings:manage'), async (req, res, next) => {
    try {
      const settings = await mandalRepo.getSettings(req.mandalContext!.mandalId);
      res.status(200).json({ settings });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/settings', requirePermission('mandal:settings:manage'), async (req, res, next) => {
    try {
      const parsed = UpdateMandalSettingsSchema.parse(req.body);
      const settings = await mandalRepo.updateSettings(
        req.mandalContext!.mandalId,
        req.auth!.user.id,
        parsed
      );
      res.status(200).json({ settings });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

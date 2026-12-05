import { Router } from 'express';
import { SelectMandalRequestSchema } from '@baps-sabha/shared';
import {
  computeRecommendedLanding,
  getPermissionsForMandalRole,
  type AuthRepository,
} from '../services/authService.js';
import { authenticateUser } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

export function createMeRouter(authRepo: AuthRepository): Router {
  const router = Router();
  router.use(authenticateUser(authRepo));

  router.get('/me', async (req, res, next) => {
    try {
      const memberships = await authRepo.getMandalMemberships(req.auth!.user.id);
      const landing = computeRecommendedLanding(req.auth!.platformRoles, memberships);
      const defaultMandal = landing.defaultMandalId
        ? memberships.find((m) => m.mandalId === landing.defaultMandalId) ?? null
        : null;
      const defaultMandalPermissions = defaultMandal
        ? getPermissionsForMandalRole(defaultMandal.role)
        : undefined;

      res.status(200).json({
        user: req.auth!.user,
        platformRoles: req.auth!.platformRoles,
        mandalMemberships: memberships,
        ...landing,
        defaultMandal,
        defaultMandalPermissions,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me/mandals', async (req, res, next) => {
    try {
      const memberships = await authRepo.getMandalMemberships(req.auth!.user.id);
      res.status(200).json({ mandals: memberships });
    } catch (err) {
      next(err);
    }
  });

  router.post('/me/select-mandal', async (req, res, next) => {
    try {
      const parsed = SelectMandalRequestSchema.parse(req.body);
      const memberships = await authRepo.getMandalMemberships(req.auth!.user.id);
      const target = memberships.find((m) => m.mandalId === parsed.mandalId);

      if (!target) {
        throw new AppError(403, 'MANDAL_ACCESS_DENIED', 'You do not belong to the selected Mandal');
      }
      if (target.membershipStatus !== 'ACTIVE') {
        throw new AppError(403, 'MEMBERSHIP_INACTIVE', 'Your membership in this Mandal is inactive');
      }
      if (target.mandalStatus !== 'ACTIVE') {
        throw new AppError(
          403,
          'MANDAL_NOT_ACTIVE',
          `Cannot select Mandal because its status is ${target.mandalStatus}`
        );
      }

      const permissions = getPermissionsForMandalRole(target.role);
      const redirectTo = target.role === 'NIRIKSHAK' ? '/mandal' : '/karyakar';

      res.status(200).json({
        mandal: target,
        permissions,
        redirectTo,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

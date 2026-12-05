import { Router } from 'express';
import {
  invalidateTokenCache,
  invalidateUserAuthCache,
  type AuthRepository,
} from '../services/authService.js';
import { authenticateUser } from '../middleware/auth.js';

export function createAuthRouter(authRepo: AuthRepository): Router {
  const router = Router();

  router.post('/auth/logout', authenticateUser(authRepo), async (req, res, next) => {
    try {
      const header = req.header('authorization') ?? '';
      const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
      if (token) invalidateTokenCache(token);
      invalidateUserAuthCache(req.auth!.user.id);

      await authRepo.writeAuditLog({
        mandalId: null,
        actorUserId: req.auth!.user.id,
        action: 'AUTH_LOGOUT',
        entityType: 'USER',
        entityId: req.auth!.user.id,
      });

      res.status(200).json({ success: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

import { trafficSignIdSchema, trafficSignInputSchema, trafficSignsAlongRouteSchema } from '@routetwin/shared';
import { Router, type Request, type RequestHandler } from 'express';
import { AppError } from '../../shared/errors/AppError.js';
import type { AuthenticatedRequest } from '../../shared/http/authenticatedRequest.js';
import { requireAuth } from '../../shared/http/requireAuth.js';
import type { TrafficSignRepository } from './SupabaseTrafficSignRepository.js';

function requireToken(req: Request): string {
  const auth = (req as AuthenticatedRequest).auth;
  if (!auth) throw new AppError(401, 'AUTH_REQUIRED', 'Vui lòng đăng nhập để dùng tính năng biển báo');
  return auth.accessToken;
}

/** Biển báo là tính năng thành viên: cả đọc dọc tuyến lẫn thêm/xóa đều cần đăng nhập. */
export function createTrafficSignsRouter(
  repository: TrafficSignRepository,
  limitReads: RequestHandler,
): Router {
  const router = Router();
  router.post('/along-route', limitReads, requireAuth(), async (req, res) => {
    const { path } = trafficSignsAlongRouteSchema.parse(req.body);
    res.json({ data: await repository.listAlongRoute(path, requireToken(req)) });
  });
  router.post('/', requireAuth(), async (req, res) => {
    const input = trafficSignInputSchema.parse(req.body);
    res.status(201).json({ data: await repository.create(input, requireToken(req)) });
  });
  router.post('/:id/delete', requireAuth(), async (req, res) => {
    const id = trafficSignIdSchema.parse(String(req.params.id));
    await repository.remove(id, requireToken(req));
    res.json({ data: { id } });
  });
  router.post('/:id/report', requireAuth(), async (req, res) => {
    const id = trafficSignIdSchema.parse(String(req.params.id));
    await repository.report(id, requireToken(req));
    res.json({ data: { id } });
  });
  return router;
}

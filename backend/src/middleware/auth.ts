import { NextFunction, Request, Response } from 'express';
import { Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { verifySession } from '../utils/security';

export interface AuthUser {
  id: number;
  role: Role;
  name: string;
  login_id: string;
  must_change_password: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.session;
  const payload = verifySession(token);
  if (!payload) {
    next(new AppError(401, 'Authentication required'));
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      role: true,
      name: true,
      login_id: true,
      must_change_password: true,
    },
  });
  if (!user) {
    next(new AppError(401, 'Invalid session'));
    return;
  }

  req.user = user;
  next();
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      next(new AppError(401, 'Authentication required'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new AppError(403, 'Forbidden'));
      return;
    }
    next();
  };
}

export function requireCsrf(req: Request, _res: Response, next: NextFunction) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  const cookieToken = req.cookies?.csrf_token;
  const headerToken = req.headers['x-csrf-token'];
  if (!cookieToken || typeof headerToken !== 'string' || cookieToken !== headerToken) {
    next(new AppError(403, 'Invalid CSRF token'));
    return;
  }
  next();
}

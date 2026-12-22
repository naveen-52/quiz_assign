import { Request, Response } from 'express';
import { env } from '../config/env';
import * as authService from '../services/auth.service';
import { generateCsrfToken, signSession } from '../utils/security';
import { changePasswordSchema, loginSchema, registerSchema } from '../validators/auth.validator';

function setAuthCookies(res: Response, userId: number, role: 'ADMIN' | 'TEACHER' | 'STUDENT') {
  const token = signSession({ userId, role });
  const csrfToken = generateCsrfToken();

  res.cookie('session', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    maxAge: env.sessionTtlMs,
    path: '/',
  });
  res.cookie('csrf_token', csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    secure: env.isProd,
    maxAge: env.sessionTtlMs,
    path: '/',
  });
}

export async function login(req: Request, res: Response) {
  const parsed = loginSchema.parse(req.body);
  const user = await authService.loginUser(parsed.login_id, parsed.password);
  setAuthCookies(res, user.id, user.role);
  res.json({ user });
}

export async function register(req: Request, res: Response) {
  const parsed = registerSchema.parse(req.body);
  const user = await authService.registerUser(
    parsed.role,
    parsed.name,
    parsed.login_id,
    parsed.password
  );
  setAuthCookies(res, user.id, user.role);
  res.status(201).json({ user });
}

export async function me(req: Request, res: Response) {
  if (!req.cookies?.csrf_token) {
    res.cookie('csrf_token', generateCsrfToken(), {
      httpOnly: false,
      sameSite: 'lax',
      secure: env.isProd,
      maxAge: env.sessionTtlMs,
      path: '/',
    });
  }
  res.json({ user: req.user });
}

export async function logout(_req: Request, res: Response) {
  res.clearCookie('session', { path: '/' });
  res.clearCookie('csrf_token', { path: '/' });
  res.json({ ok: true });
}

export async function changePassword(req: Request, res: Response) {
  const parsed = changePasswordSchema.parse(req.body);
  const user = await authService.changeUserPassword(
    req.user!.id,
    parsed.current_password,
    parsed.new_password
  );
  res.json({ user });
}

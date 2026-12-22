import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { prisma } from '../src/config/prisma';
import { hashPassword } from '../src/utils/security';

export function extractCookies(setCookieHeader: string[] | string | undefined) {
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const cookieHeader = list.map((c) => c.split(';')[0]).join('; ');
  const csrfMatch = cookieHeader.match(/csrf_token=([^;]+)/);
  return {
    cookieHeader,
    csrfToken: csrfMatch ? decodeURIComponent(csrfMatch[1]) : '',
  };
}

describe('Milestone 1: Authentication & Role Guards', () => {
  const suffix = Date.now().toString();
  const tempLogin = `temp_${suffix}`;

  beforeAll(async () => {
    const hash = await hashPassword('temp1234');
    await prisma.user.create({
      data: {
        role: 'STUDENT',
        name: 'Temp Student',
        login_id: tempLogin,
        password_hash: hash,
        must_change_password: true,
      },
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { login_id: tempLogin } });
    await prisma.$disconnect();
  });

  it('rejects unauthenticated /api/auth/me and wrong password', async () => {
    const me = await request(app).get('/api/auth/me');
    expect(me.status).toBe(401);

    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ login_id: 'admin1', password: 'wrong' });
    expect(badLogin.status).toBe(401);
  });

  it('logs in seeded ADMIN, enforces CSRF on logout, and clears session', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ login_id: 'admin1', password: process.env.SEED_ADMIN_PASSWORD || 'admin123' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.role).toBe('ADMIN');

    const auth = extractCookies(loginRes.headers['set-cookie']);
    const meRes = await request(app).get('/api/auth/me').set('Cookie', auth.cookieHeader);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.login_id).toBe('admin1');

    const noCsrf = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', auth.cookieHeader);
    expect(noCsrf.status).toBe(403);

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', auth.cookieHeader)
      .set('X-CSRF-Token', auth.csrfToken);
    expect(logoutRes.status).toBe(200);
  });

  it('forces password change when must_change_password is true', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ login_id: tempLogin, password: 'temp1234' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.must_change_password).toBe(true);

    const auth = extractCookies(loginRes.headers['set-cookie']);
    const changeRes = await request(app)
      .post('/api/auth/change-password')
      .set('Cookie', auth.cookieHeader)
      .set('X-CSRF-Token', auth.csrfToken)
      .send({ current_password: 'temp1234', new_password: 'newpass123' });
    expect(changeRes.status).toBe(200);
    expect(changeRes.body.user.must_change_password).toBe(false);
  });

  it('registers TEACHER and STUDENT accounts, blocks duplicate login_id and ADMIN signup', async () => {
    const regEmail = `reg_${suffix}@school.edu`;
    const regRes = await request(app)
      .post('/api/auth/register')
      .send({ role: 'TEACHER', name: 'New Teacher', login_id: regEmail, password: 'password123' });
    expect(regRes.status).toBe(201);
    expect(regRes.body.user.role).toBe('TEACHER');

    const dupRes = await request(app)
      .post('/api/auth/register')
      .send({ role: 'STUDENT', name: 'Dup', login_id: regEmail, password: 'password123' });
    expect(dupRes.status).toBe(409);

    const adminReg = await request(app)
      .post('/api/auth/register')
      .send({ role: 'ADMIN', name: 'Fake Admin', login_id: `adm_${suffix}`, password: 'password123' });
    expect(adminReg.status).toBe(400);

    await prisma.user.delete({ where: { login_id: regEmail } });
  });
});

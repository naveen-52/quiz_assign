import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { prisma } from '../src/config/prisma';
import { extractCookies } from './auth.test';

describe('Milestone 2: Admin Teacher Management & Student Import', () => {
  const suffix = Date.now().toString();
  const teacherLogin = `t_${suffix}`;
  const student1Login = `s1_${suffix}`;
  const student2Login = `s2_${suffix}`;

  let adminAuth = { cookieHeader: '', csrfToken: '' };
  let teacherAuth = { cookieHeader: '', csrfToken: '' };
  let teacherId = 0;

  beforeAll(async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ login_id: 'admin1', password: process.env.SEED_ADMIN_PASSWORD || 'admin123' });
    adminAuth = extractCookies(res.headers['set-cookie']);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { login_id: { in: [teacherLogin, student1Login, student2Login] } },
    });
    await prisma.$disconnect();
  });

  it('allows ADMIN to create, list, reset password, and blocks non-ADMIN', async () => {
    const createRes = await request(app)
      .post('/api/admin/teachers')
      .set('Cookie', adminAuth.cookieHeader)
      .set('X-CSRF-Token', adminAuth.csrfToken)
      .send({ name: 'Prof. Ada', login_id: teacherLogin });
    expect(createRes.status).toBe(201);
    expect(createRes.body.temp_password).toHaveLength(8);
    teacherId = createRes.body.teacher.id;

    // Teacher logs in with temp password and changes it
    const tLogin = await request(app)
      .post('/api/auth/login')
      .send({ login_id: teacherLogin, password: createRes.body.temp_password });
    expect(tLogin.status).toBe(200);
    expect(tLogin.body.user.must_change_password).toBe(true);
    teacherAuth = extractCookies(tLogin.headers['set-cookie']);

    // Teacher cannot access admin routes
    const forbiddenAdmin = await request(app)
      .get('/api/admin/teachers')
      .set('Cookie', teacherAuth.cookieHeader);
    expect(forbiddenAdmin.status).toBe(403);

    // Admin lists and resets teacher password
    const listRes = await request(app)
      .get('/api/admin/teachers')
      .set('Cookie', adminAuth.cookieHeader);
    expect(listRes.status).toBe(200);
    expect(listRes.body.teachers.some((t: any) => t.id === teacherId)).toBe(true);

    const resetRes = await request(app)
      .patch(`/api/admin/teachers/${teacherId}`)
      .set('Cookie', adminAuth.cookieHeader)
      .set('X-CSRF-Token', adminAuth.csrfToken)
      .send({ reset_password: true });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.temp_password).toHaveLength(8);
  });

  it('previews, detects duplicates, and confirms student CSV/Excel import', async () => {
    const csvBad = Buffer.from(
      `name,login_id\nAlice,${student1Login}\nDup,${student1Login}\n,missing\n`
    );
    const previewRes = await request(app)
      .post('/api/students/import')
      .set('Cookie', teacherAuth.cookieHeader)
      .set('X-CSRF-Token', teacherAuth.csrfToken)
      .attach('file', csvBad, { filename: 'students.csv', contentType: 'text/csv' });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.validRows).toHaveLength(1);
    expect(previewRes.body.errors).toHaveLength(2);
    expect(previewRes.body.savedCount).toBe(0);

    // Confirm with errors -> 400
    const badConfirm = await request(app)
      .post('/api/students/import?confirm=true')
      .set('Cookie', teacherAuth.cookieHeader)
      .set('X-CSRF-Token', teacherAuth.csrfToken)
      .attach('file', csvBad, { filename: 'students.csv', contentType: 'text/csv' });
    expect(badConfirm.status).toBe(400);

    // Confirm valid CSV
    const csvGood = Buffer.from(`name,login_id\nAlice,${student1Login}\nBob,${student2Login}\n`);
    const goodConfirm = await request(app)
      .post('/api/students/import?confirm=true')
      .set('Cookie', teacherAuth.cookieHeader)
      .set('X-CSRF-Token', teacherAuth.csrfToken)
      .attach('file', csvGood, { filename: 'students.csv', contentType: 'text/csv' });
    expect(goodConfirm.status).toBe(201);
    expect(goodConfirm.body.created).toHaveLength(2);
    expect(goodConfirm.body.created[0].temp_password).toHaveLength(8);
  });
});

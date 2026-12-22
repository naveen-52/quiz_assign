import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { prisma } from '../src/config/prisma';
import { scoreExpiredAttempts } from '../src/services/scoring.service';
import { extractCookies } from './auth.test';

describe('Milestones 4–6: Full E2E QuizRoom Workflow', () => {
  const suffix = Date.now().toString();
  const teacherLogin = `e2e_t_${suffix}`;
  const s1Login = `e2e_s1_${suffix}`;
  const s2Login = `e2e_s2_${suffix}`;
  const formulaLogin = `=cmd_${suffix}`;

  let adminAuth = { cookieHeader: '', csrfToken: '' };
  let teacherAuth = { cookieHeader: '', csrfToken: '' };
  let s1Auth = { cookieHeader: '', csrfToken: '' };
  let s2Auth = { cookieHeader: '', csrfToken: '' };

  beforeAll(async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ login_id: 'admin1', password: process.env.SEED_ADMIN_PASSWORD || 'admin123' });
    adminAuth = extractCookies(res.headers['set-cookie']);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { login_id: { in: [teacherLogin, s1Login, s2Login, formulaLogin] } },
    });
    await prisma.$disconnect();
  });

  it('executes complete end-to-end flow from ADMIN -> TEACHER -> STUDENT -> CSV export', async () => {
    // 1. Admin creates teacher
    const tCreate = await request(app)
      .post('/api/admin/teachers')
      .set('Cookie', adminAuth.cookieHeader)
      .set('X-CSRF-Token', adminAuth.csrfToken)
      .send({ name: 'E2E Teacher', login_id: teacherLogin });
    expect(tCreate.status).toBe(201);
    const tLoginRes = await request(app)
      .post('/api/auth/login')
      .send({ login_id: teacherLogin, password: tCreate.body.temp_password });
    teacherAuth = extractCookies(tLoginRes.headers['set-cookie']);

    // Teacher changes temp password
    await request(app)
      .post('/api/auth/change-password')
      .set('Cookie', teacherAuth.cookieHeader)
      .set('X-CSRF-Token', teacherAuth.csrfToken)
      .send({ current_password: tCreate.body.temp_password, new_password: 'teacherpass1' });

    // 2. Teacher imports students
    const sImp = await request(app)
      .post('/api/students/import?confirm=true')
      .set('Cookie', teacherAuth.cookieHeader)
      .set('X-CSRF-Token', teacherAuth.csrfToken)
      .send({
        students: [
          { name: '=1+1', login_id: s1Login },
          { name: 'Student Two', login_id: s2Login },
        ],
      });
    expect(sImp.status).toBe(201);
    const s1TempPw = sImp.body.created.find((c: any) => c.login_id === s1Login).temp_password;
    const s2TempPw = sImp.body.created.find((c: any) => c.login_id === s2Login).temp_password;

    s1Auth = extractCookies(
      (await request(app).post('/api/auth/login').send({ login_id: s1Login, password: s1TempPw }))
        .headers['set-cookie']
    );
    s2Auth = extractCookies(
      (await request(app).post('/api/auth/login').send({ login_id: s2Login, password: s2TempPw }))
        .headers['set-cookie']
    );

    // 3. Teacher creates quiz (AFTER_RELEASE + PUBLIC) and imports questions
    const qzRes = await request(app)
      .post('/api/quizzes')
      .set('Cookie', teacherAuth.cookieHeader)
      .set('X-CSRF-Token', teacherAuth.csrfToken)
      .send({
        title: 'Final Exam',
        duration_min: 15,
        shuffle: true,
        visibility: 'PUBLIC',
        score_visibility: 'AFTER_RELEASE',
      });
    expect(qzRes.status).toBe(201);
    const quizId = qzRes.body.quiz.id;

    const mcqRes = await request(app)
      .post(`/api/quizzes/${quizId}/import?confirm=true`)
      .set('Cookie', teacherAuth.cookieHeader)
      .set('X-CSRF-Token', teacherAuth.csrfToken)
      .send({
        rows: [
          { question: '2+2?', option_a: '3', option_b: '4', correct: 'B', marks: 3 },
          { question: '3+3?', option_a: '6', option_b: '7', correct: 'A', marks: 2 },
        ],
      });
    expect(mcqRes.status).toBe(201);

    // 4. Teacher publishes quiz
    const pubRes = await request(app)
      .post(`/api/quizzes/${quizId}/publish`)
      .set('Cookie', teacherAuth.cookieHeader)
      .set('X-CSRF-Token', teacherAuth.csrfToken);
    expect(pubRes.status).toBe(200);
    const { room_code, room_password } = pubRes.body;

    // 5. Wrong room password rejected
    const badJoin = await request(app)
      .post('/api/rooms/join')
      .set('Cookie', s1Auth.cookieHeader)
      .set('X-CSRF-Token', s1Auth.csrfToken)
      .send({ room_code, room_password: 'WRONG1' });
    expect(badJoin.status).toBe(403);

    // 6. Student 1 joins, sees no is_correct, shuffle stable across refresh
    const join1 = await request(app)
      .post('/api/rooms/join')
      .set('Cookie', s1Auth.cookieHeader)
      .set('X-CSRF-Token', s1Auth.csrfToken)
      .send({ room_code, room_password });
    expect(join1.status).toBe(201);
    const attempt1Id = join1.body.attempt_id;

    const viewA = await request(app).get(`/api/attempts/${attempt1Id}`).set('Cookie', s1Auth.cookieHeader);
    const viewB = await request(app).get(`/api/attempts/${attempt1Id}`).set('Cookie', s1Auth.cookieHeader);
    expect(viewA.body.questions.map((q: any) => q.id)).toEqual(viewB.body.questions.map((q: any) => q.id));
    for (const q of viewA.body.questions) {
      for (const opt of q.options) {
        expect(opt).not.toHaveProperty('is_correct');
      }
    }

    // Rejoin resumes same attempt
    const rejoin = await request(app)
      .post('/api/rooms/join')
      .set('Cookie', s1Auth.cookieHeader)
      .set('X-CSRF-Token', s1Auth.csrfToken)
      .send({ room_code, room_password });
    expect(rejoin.status).toBe(200);
    expect(rejoin.body.attempt_id).toBe(attempt1Id);

    // 7. Student saves answer -> refresh preserves it -> submits (idempotent)
    const targetQ = viewA.body.questions.find((q: any) => q.text === '2+2?');
    const targetOpt = targetQ.options.find((o: any) => o.text === '4');
    await request(app)
      .put(`/api/attempts/${attempt1Id}/answers/${targetQ.id}`)
      .set('Cookie', s1Auth.cookieHeader)
      .set('X-CSRF-Token', s1Auth.csrfToken)
      .send({ option_id: targetOpt.id });

    const refresh = await request(app).get(`/api/attempts/${attempt1Id}`).set('Cookie', s1Auth.cookieHeader);
    expect(refresh.body.answers[targetQ.id]).toBe(targetOpt.id);

    const sub1 = await request(app)
      .post(`/api/attempts/${attempt1Id}/submit`)
      .set('Cookie', s1Auth.cookieHeader)
      .set('X-CSRF-Token', s1Auth.csrfToken);
    const sub2 = await request(app)
      .post(`/api/attempts/${attempt1Id}/submit`)
      .set('Cookie', s1Auth.cookieHeader)
      .set('X-CSRF-Token', s1Auth.csrfToken);
    expect(sub1.status).toBe(200);
    expect(sub1.body.score).toBeNull(); // AFTER_RELEASE not released yet
    expect(sub2.body.submitted_at).toBe(sub1.body.submitted_at);

    // Late answer after submit -> 409
    const lateSave = await request(app)
      .put(`/api/attempts/${attempt1Id}/answers/${targetQ.id}`)
      .set('Cookie', s1Auth.cookieHeader)
      .set('X-CSRF-Token', s1Auth.csrfToken)
      .send({ option_id: targetOpt.id });
    expect(lateSave.status).toBe(409);

    // 8. Student 2 joins and expires -> background scorer scores it
    const join2 = await request(app)
      .post('/api/rooms/join')
      .set('Cookie', s2Auth.cookieHeader)
      .set('X-CSRF-Token', s2Auth.csrfToken)
      .send({ room_code, room_password });
    const attempt2Id = join2.body.attempt_id;
    await prisma.attempt.update({
      where: { id: attempt2Id },
      data: { expires_at: new Date(Date.now() - 5000) },
    });
    const scoredCount = await scoreExpiredAttempts();
    expect(scoredCount).toBeGreaterThanOrEqual(1);

    // 9. Live teacher status
    const statusRes = await request(app)
      .get(`/api/quizzes/${quizId}/status`)
      .set('Cookie', teacherAuth.cookieHeader);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.submitted).toBe(2);

    // 10. Teacher releases results -> student sees score (3/5) and public leaderboard
    await request(app)
      .patch(`/api/quizzes/${quizId}`)
      .set('Cookie', teacherAuth.cookieHeader)
      .set('X-CSRF-Token', teacherAuth.csrfToken)
      .send({ results_released: true });

    const resAfterRelease = await request(app)
      .get(`/api/attempts/${attempt1Id}/result`)
      .set('Cookie', s1Auth.cookieHeader);
    expect(resAfterRelease.status).toBe(200);
    expect(resAfterRelease.body.score).toBe(3);
    expect(resAfterRelease.body.total_marks).toBe(5);

    const lbRes = await request(app)
      .get(`/api/quizzes/${quizId}/leaderboard`)
      .set('Cookie', s1Auth.cookieHeader);
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.leaderboard).toHaveLength(2);

    // 11. CSV export is formula-safe
    const csvRes = await request(app)
      .get(`/api/quizzes/${quizId}/results?format=csv`)
      .set('Cookie', teacherAuth.cookieHeader);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain(`"'=1+1"`);
  });
});

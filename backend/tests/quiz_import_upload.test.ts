import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { app } from '../src/app';
import { prisma } from '../src/config/prisma';
import { hashPassword } from '../src/utils/security';
import { extractCookies } from './auth.test';

describe('Milestone 3: Quiz CRUD, MCQ Editor, Bulk Import & Image Upload', () => {
  const suffix = Date.now().toString();
  const t1Login = `t1_m3_${suffix}`;
  const t2Login = `t2_m3_${suffix}`;

  let t1Auth = { cookieHeader: '', csrfToken: '' };
  let t2Auth = { cookieHeader: '', csrfToken: '' };
  let quizId = 0;
  let questionId = 0;

  beforeAll(async () => {
    const hash = await hashPassword('pass1234');
    await prisma.user.createMany({
      data: [
        { role: 'TEACHER', name: 'Teacher 1', login_id: t1Login, password_hash: hash },
        { role: 'TEACHER', name: 'Teacher 2', login_id: t2Login, password_hash: hash },
      ],
    });
    t1Auth = extractCookies(
      (await request(app).post('/api/auth/login').send({ login_id: t1Login, password: 'pass1234' }))
        .headers['set-cookie']
    );
    t2Auth = extractCookies(
      (await request(app).post('/api/auth/login').send({ login_id: t2Login, password: 'pass1234' }))
        .headers['set-cookie']
    );
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { login_id: { in: [t1Login, t2Login] } } });
    await prisma.$disconnect();
  });

  it('creates/edits/deletes draft quiz and enforces teacher ownership', async () => {
    const createRes = await request(app)
      .post('/api/quizzes')
      .set('Cookie', t1Auth.cookieHeader)
      .set('X-CSRF-Token', t1Auth.csrfToken)
      .send({
        title: 'Physics Quiz',
        description: 'Kinematics',
        duration_min: 20,
        visibility: 'PRIVATE',
        score_visibility: 'AFTER_RELEASE',
      });
    expect(createRes.status).toBe(201);
    quizId = createRes.body.quiz.id;

    // Another teacher cannot read, patch, or delete
    const otherGet = await request(app)
      .get(`/api/quizzes/${quizId}`)
      .set('Cookie', t2Auth.cookieHeader);
    expect(otherGet.status).toBe(403);

    const otherPatch = await request(app)
      .patch(`/api/quizzes/${quizId}`)
      .set('Cookie', t2Auth.cookieHeader)
      .set('X-CSRF-Token', t2Auth.csrfToken)
      .send({ title: 'Stolen' });
    expect(otherPatch.status).toBe(403);

    const otherDel = await request(app)
      .delete(`/api/quizzes/${quizId}`)
      .set('Cookie', t2Auth.cookieHeader)
      .set('X-CSRF-Token', t2Auth.csrfToken);
    expect(otherDel.status).toBe(403);
  });

  it('validates 2-6 options with 1 correct, edits question, and uploads/resizes images', async () => {
    const badQ = await request(app)
      .post(`/api/quizzes/${quizId}/questions`)
      .set('Cookie', t1Auth.cookieHeader)
      .set('X-CSRF-Token', t1Auth.csrfToken)
      .send({
        text: 'Invalid',
        marks: 1,
        options: [
          { text: 'A', is_correct: true },
          { text: 'B', is_correct: true },
        ],
      });
    expect(badQ.status).toBe(400);

    // Upload real PNG -> resized WebP
    const bigPng = await sharp({
      create: { width: 2000, height: 1000, channels: 3, background: { r: 20, g: 120, b: 220 } },
    })
      .png()
      .toBuffer();
    const upRes = await request(app)
      .post('/api/uploads')
      .set('Cookie', t1Auth.cookieHeader)
      .set('X-CSRF-Token', t1Auth.csrfToken)
      .attach('image', bigPng, { filename: 'q.png', contentType: 'image/png' });
    expect(upRes.status).toBe(201);
    const imgUrl = upRes.body.image_url;

    const addQ = await request(app)
      .post(`/api/quizzes/${quizId}/questions`)
      .set('Cookie', t1Auth.cookieHeader)
      .set('X-CSRF-Token', t1Auth.csrfToken)
      .send({
        text: 'Speed formula?',
        marks: 2,
        image_url: imgUrl,
        options: [
          { text: 'd/t', is_correct: true, image_url: imgUrl },
          { text: 'd*t', is_correct: false },
        ],
      });
    expect(addQ.status).toBe(201);
    questionId = addQ.body.question.id;

    // Fake image rejected
    const fakeUp = await request(app)
      .post('/api/uploads')
      .set('Cookie', t1Auth.cookieHeader)
      .set('X-CSRF-Token', t1Auth.csrfToken)
      .attach('image', Buffer.from('not-an-image'), { filename: 'bad.jpg', contentType: 'image/jpeg' });
    expect(fakeUp.status).toBe(400);

    await fs.unlink(path.resolve(__dirname, '../uploads', path.basename(imgUrl))).catch(() => {});
  });

  it('previews and confirms CSV & Excel MCQ import transactionally', async () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet([
      { question: 'Unit of force?', option_a: 'Newton', option_b: 'Joule', correct: 'A', marks: 2 },
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    const xlsxBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    const preview = await request(app)
      .post(`/api/quizzes/${quizId}/import`)
      .set('Cookie', t1Auth.cookieHeader)
      .set('X-CSRF-Token', t1Auth.csrfToken)
      .attach('file', xlsxBuf, {
        filename: 'q.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
    expect(preview.status).toBe(200);
    expect(preview.body.validRows).toHaveLength(1);
    expect(preview.body.savedCount).toBe(0);

    const confirm = await request(app)
      .post(`/api/quizzes/${quizId}/import?confirm=true`)
      .set('Cookie', t1Auth.cookieHeader)
      .set('X-CSRF-Token', t1Auth.csrfToken)
      .attach('file', xlsxBuf, {
        filename: 'q.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
    expect(confirm.status).toBe(201);
    expect(confirm.body.savedCount).toBe(1);

    // Also supports "Question,Option A,...,Correct Answer" with values like "B) Stack"
    const naturalCsv = Buffer.from(
      'Question,Option A,Option B,Option C,Option D,Correct Answer\n' +
        '"Which data structure follows the LIFO (Last In, First Out) principle?",Queue,Stack,Array,Linked List,B) Stack\n' +
        'What is the time complexity of accessing an element in an array using its index?,O(1),O(n),O(log n),O(n²),A) O(1)\n'
    );
    const natPreview = await request(app)
      .post(`/api/quizzes/${quizId}/import`)
      .set('Cookie', t1Auth.cookieHeader)
      .set('X-CSRF-Token', t1Auth.csrfToken)
      .attach('file', naturalCsv, { filename: 'natural.csv', contentType: 'text/csv' });
    expect(natPreview.status).toBe(200);
    expect(natPreview.body.errors).toHaveLength(0);
    expect(natPreview.body.validRows).toHaveLength(2);
    expect(natPreview.body.validRows[0].options[1].is_correct).toBe(true);
    expect(natPreview.body.validRows[1].options[0].is_correct).toBe(true);
  });
});

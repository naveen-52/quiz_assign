# QuizRoom

QuizRoom is a full-stack MCQ examination platform built with React, TypeScript, Vite, Tailwind CSS, Express, Zod, Prisma, and PostgreSQL.

## Structure

- `backend/`: Express + TypeScript REST API (`routes`, `controllers`, `services`, `middleware`, `validators`, `utils`, `config`), Prisma schema/migrations, seed script, and Vitest + Supertest integration tests.
- `frontend/`: React + TypeScript + Vite + Tailwind CSS + React Router application with Admin, Teacher, and Student dashboards.

## Setup

### 1. Backend
```bash
cd backend
cp .env.example .env
npm install
npx prisma migrate deploy
npm run seed
npm run dev
```

Default seeded Admin credentials (configured in `.env`): `admin1` / `admin123`.

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## Testing

```bash
cd backend
npm test
```

## API Overview (`/api`)

- **Auth:** `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`, `POST /auth/change-password`
- **Admin (`ADMIN`):** `GET/POST /admin/teachers`, `PATCH/DELETE /admin/teachers/:id`
- **Students (`TEACHER`):** `GET /students`, `GET /students/template`, `POST /students/import`
- **Quizzes (`TEACHER`):** `GET/POST /quizzes`, `GET/PATCH/DELETE /quizzes/:id`, `POST /quizzes/:id/questions`, `PATCH/DELETE /questions/:id`, `GET /quizzes/import-template`, `POST /quizzes/:id/import`, `POST /quizzes/:id/publish`, `POST /quizzes/:id/regenerate-password`, `POST /quizzes/:id/close`, `GET /quizzes/:id/status`, `GET /quizzes/:id/results`
- **Uploads (`TEACHER`):** `POST /uploads`
- **Exams (`STUDENT`):** `POST /rooms/join`, `GET /attempts`, `GET /attempts/:id`, `PUT /attempts/:id/answers/:questionId`, `POST /attempts/:id/submit`, `GET /attempts/:id/result`, `GET /quizzes/:id/leaderboard`

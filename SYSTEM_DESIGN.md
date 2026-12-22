# ROLE: Senior Full-Stack Software Engineer

Act as an experienced full-stack engineer responsible for developing a complete, usable web application called **QuizRoom**.

Your task is to develop the application based on the system design and requirements provided below.

## 1. Project objective

Build a web-based MCQ examination platform where teachers can create and publish quizzes, students can join using a Room ID and password, attend examinations, and receive scores based on teacher-defined visibility settings.

This is a functional MVP for actual classroom usage.

Do not overengineer it. Prioritize working features, simple architecture, maintainable code and reliability.

## 2. Mandatory technology stack

Frontend:
- React
- TypeScript
- Vite
- Tailwind CSS
- React Router
- Axios or Fetch API

Backend:
- Node.js
- Express.js
- TypeScript
- Zod validation
- Prisma ORM

Database:
- PostgreSQL

Authentication:
- Session-based authentication
- HTTP-only cookies
- bcrypt or Argon2 password hashing
- Role-based authorization

Testing:
- Vitest
- Supertest

File handling:
- Multer
- Local image storage for development
- CSV and Excel import support

Do not introduce microservices, Redis, Kafka, WebSockets or unnecessary infrastructure.

## 3. User roles

Implement three roles:

ADMIN:
- Login.
- Create teacher accounts.
- View and manage teacher accounts.
- Seed the initial admin account using a script.

TEACHER:
- Login.
- Change temporary password.
- Upload student class lists.
- Create and manage quizzes.
- Add MCQs manually.
- Import MCQs through CSV/Excel.
- Attach images to questions and options.
- Configure quiz duration and availability.
- Publish and close quizzes.
- View live attendance.
- Release scores.
- Export results as CSV.

STUDENT:
- Login using assigned credentials.
- Change temporary password on first login.
- Join quizzes using Room ID and room password.
- Attend quizzes.
- Navigate between questions.
- Save answers automatically.
- Resume an existing attempt after refresh or network interruption.
- Submit the examination.
- View results only when permitted.

## 4. Main modules

### Module A: Authentication
- Implement login and logout.
- Maintain authenticated sessions.
- Protect frontend routes.
- Enforce backend role permissions.
- Force password changes when must_change_password is true.
- Never store plain-text passwords.
- Rate-limit login attempts.

### Module B: Student management
- Teacher uploads CSV or Excel files.
- Validate required columns.
- Detect duplicate student login IDs.
- Preview valid and invalid rows before importing.
- Generate random temporary passwords.
- Hash passwords before database storage.
- Set must_change_password = true.
- Allow downloading generated credentials securely.

### Module C: Quiz management
Teachers must be able to:
- Create quizzes.
- Edit and delete draft quizzes.
- Set title and description.
- Configure duration.
- Set start and end dates.
- Enable question shuffling.
- Configure score visibility.
- Add, edit and delete questions.
- Add between 2 and 6 options.
- Set exactly one correct option.
- Assign marks.
- Upload question and option images.

Lock questions and quiz configuration once an attempt has started.

### Module D: Bulk question import
Support CSV and Excel files.

Requirements:
- Provide downloadable import templates.
- Parse uploaded files.
- Validate every row.
- Detect invalid questions and options.
- Preview the import before confirmation.
- Display row-specific errors.
- Import valid questions in a database transaction.
- Never silently discard invalid data.

### Module E: Quiz publishing
When publishing:
- Validate all questions.
- Generate a unique random six-character Room ID.
- Generate a secure random room password.
- Store only the room password hash.
- Display the room password to the teacher once.
- Allow password regeneration.
- Support draft, published and closed statuses.

### Module F: Student examination
Implement a clean, mobile-first examination interface.

Features:
- Join using Room ID and password.
- Create an attempt or resume the existing attempt.
- Display questions and options.
- Support question navigation.
- Display a countdown timer.
- Save answers automatically through the backend.
- Show saving, saved and failed-save states.
- Retry failed saves.
- Recover saved answers after refresh.
- Submit with confirmation.

Important:
The server must be the authority for examination timing. Never trust the browser timer.

Calculate expiry using the earlier of:
- Attempt start time + quiz duration.
- Quiz end time.

### Module G: Scoring and results
- Calculate scores on the backend.
- Never expose correct answers during an active examination.
- Score submissions transactionally.
- Make submission idempotent.
- Automatically score expired attempts.
- Allow teachers to release results.
- Respect score visibility settings.
- Generate CSV exports.
- Show student results only when permitted.

### Module H: Live teacher dashboard
- Show total enrolled students.
- Show students who joined.
- Show students currently attempting.
- Show submitted attempts.
- Show expired attempts.
- Poll the backend every five seconds.
- Display results and attendance clearly.

## 5. Database design

Use Prisma with PostgreSQL.

Create models for:

- User
- Quiz
- Question
- Option
- Attempt
- Answer

Include the required relationships, unique constraints, timestamps, indexes and enums.

Additional requirements:
- User roles: ADMIN, TEACHER, STUDENT.
- Quiz statuses: DRAFT, PUBLISHED, CLOSED.
- Quiz visibility: HIDDEN, PRIVATE, PUBLIC.
- Score visibility: IMMEDIATE, AFTER_RELEASE, HIDDEN.
- Unique room codes.
- Unique quiz/student attempts.
- Unique attempt/question answers.
- Correct foreign key relationships.

Ensure an option selected in an answer belongs to the corresponding question.

Use database transactions for operations requiring multiple related writes.

## 6. API development

Implement REST APIs under /api.

Follow the API endpoints and access permissions in the supplied QuizRoom system design.

Requirements:
- Zod validation for request bodies and parameters.
- Centralized error handling.
- Consistent JSON responses.
- Authentication middleware.
- Role authorization middleware.
- Resource ownership verification.
- Pagination for lists where appropriate.
- No business logic inside route handlers.

Organize the backend into:
- routes
- controllers
- services
- middleware
- validators
- utils
- config

## 7. Frontend development

Create separate dashboards for:
- Admin
- Teacher
- Student

UI requirements:
- Clean, modern educational SaaS interface.
- Responsive design.
- Mobile-first student examination interface.
- Clear navigation.
- Reusable components.
- Loading indicators.
- Empty states.
- Error handling.
- Toast notifications.
- Confirmation dialogs.
- Form validation.

Do not build a generic landing page and stop there. The actual dashboards and examination workflow are the priority.

## 8. Security and reliability

Implement:
- Secure password hashing.
- HTTP-only session cookies.
- CSRF protection.
- Role and ownership checks.
- Login and room-join rate limiting.
- File type and file size validation.
- Image resizing and compression.
- Protection against unauthorized score access.
- Server-side timer validation.
- Answer ownership validation.
- Idempotent submission.
- Automatic recovery of existing attempts.

Do not trust any score, correct answer, role or timer value sent by the frontend.

## 9. Project structure

Use a simple monorepo:

quizroom/
  frontend/
  backend/
  README.md
  .gitignore

Keep frontend and backend responsibilities separate.

Create:
- .env.example
- Prisma schema
- Database migration files
- Admin seed script
- API documentation
- Setup instructions

Never commit secrets or real student passwords.

## 10. Development workflow

IMPORTANT: Follow this workflow strictly.

STEP 1: Inspect the existing repository.

- Identify existing files and project structure.
- Check installed dependencies.
- Identify existing functionality.
- Do not overwrite working code unnecessarily.
- If the repository is empty, initialize the project.

STEP 2: Create an implementation plan.

- Break the work into milestones.
- Identify database dependencies.
- Identify API dependencies.
- Identify frontend dependencies.

STEP 3: Implement one milestone at a time.

For every milestone:
- Implement the backend.
- Implement the frontend.
- Connect frontend and backend.
- Run database migrations.
- Run tests.
- Fix errors before continuing.
- Update README documentation.

STEP 4: Verify actual functionality.

Do not consider a feature complete merely because its UI exists.

Verify the complete workflow using real database records and actual API requests.

STEP 5: Final validation.

Test:
- Admin creates a teacher.
- Teacher imports students.
- Teacher creates a quiz.
- Teacher imports questions.
- Teacher publishes the quiz.
- Student joins with correct credentials.
- Incorrect room password is rejected.
- Student saves answers.
- Refresh preserves answers.
- Timer continues correctly.
- Student submits.
- Server calculates the score.
- Teacher releases results.
- Student views permitted results.
- Teacher exports CSV.

## 11. Important restrictions

- Do not use mock data for actual application functionality.
- Do not use localStorage as the database.
- Do not hardcode login credentials.
- Do not create fake API responses.
- Do not skip backend implementation.
- Do not leave placeholder buttons.
- Do not introduce unnecessary technologies.
- Do not modify unrelated files.
- Do not rebuild existing working modules without a reason.
- Do not claim tests passed without running them.
- Do not proceed to the next milestone while the current milestone has unresolved critical errors.

## 12. First task

Start by inspecting the repository.

Then provide:
1. Current project structure.
2. Missing components.
3. Proposed implementation milestones.
4. Database schema plan.
5. Dependencies required.

After that, begin implementing Milestone 1.

Do not attempt to generate the entire application in one response. Work directly in the repository using the available development tools.

The final objective is a fully functional QuizRoom MVP that can be used by real teachers and students.
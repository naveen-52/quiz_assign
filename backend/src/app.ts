import path from 'path';
import cookieParser from 'cookie-parser';
import express from 'express';
import { errorHandler } from './middleware/errorHandler';
import { adminRouter } from './routes/admin.routes';
import { attemptRouter } from './routes/attempt.routes';
import { authRouter } from './routes/auth.routes';
import { questionRouter } from './routes/question.routes';
import { quizRouter } from './routes/quiz.routes';
import { roomRouter } from './routes/room.routes';
import { studentRouter } from './routes/student.routes';
import { uploadRouter } from './routes/upload.routes';

export const app = express();

app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

const UPLOAD_DIR = path.resolve(__dirname, '../uploads');
app.use('/uploads', express.static(UPLOAD_DIR));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);
app.use('/api/students', studentRouter);
app.use('/api/quizzes', quizRouter);
app.use('/api/questions', questionRouter);
app.use('/api/uploads', uploadRouter);
app.use('/api/rooms', roomRouter);
app.use('/api/attempts', attemptRouter);

app.use(errorHandler);

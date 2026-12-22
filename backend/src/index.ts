import { app } from './app';
import { env } from './config/env';
import { scoreExpiredAttempts } from './services/scoring.service';

const server = app.listen(env.port, () => {
  console.log(`QuizRoom API listening on http://localhost:${env.port}`);
});

const expiryInterval = setInterval(() => {
  scoreExpiredAttempts().catch((err) => {
    console.error('Failed to score expired attempts:', err);
  });
}, 60 * 1000);

expiryInterval.unref();

process.on('SIGTERM', () => {
  clearInterval(expiryInterval);
  server.close();
});

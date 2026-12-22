export const env = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test',
  sessionSecret: process.env.SESSION_SECRET || 'dev-change-this-secret-in-production-32chars',
  sessionTtlMs: 1000 * 60 * 60 * 12,
};

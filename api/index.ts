import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { migrate, validateSchema } from './db.js';
import authRoutes from './routes/auth.js';
import usersRoutes from './routes/users.js';
import friendsRoutes from './routes/friends.js';
import notificationsRoutes from './routes/notifications.js';
import messagesRoutes from './routes/messages.js';

const app = express();

const allowedOrigins = (process.env.CORS_ORIGIN || 'https://universal-chat-area.vercel.app').split(',').map(s => s.trim());

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
}));
app.use(cors({
  origin: allowedOrigins,
  credentials: true,
}));
app.use(express.json({ limit: '16kb' }));
app.use(cookieParser());
app.set('trust proxy', true);

const dbInitPromise = migrate()
  .then(() => {
    console.log('Database schema migration completed successfully');
  })
  .catch((err) => {
    console.error('Database schema migration failed at startup:', err);
    throw err;
  });

app.use(async (_req, res, next) => {
  try {
    await dbInitPromise;
    next();
  } catch (err) {
    console.error('Request blocked because DB initialization failed:', err);
    res.status(500).json({ error: 'Server initialization failed' });
  }
});

// Per-user rate limiting: 200 requests per minute per user or IP fallback
const userRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  keyGenerator: (req) => (req as any).user?.userId || ipKeyGenerator(req.ip || 'unknown'),
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(userRateLimiter);

app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/friends', friendsRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/messages', messagesRoutes);

app.get('/api/health', async (_req, res) => {
  const schema = await validateSchema().catch(() => null);
  res.json({ status: 'ok', timestamp: new Date().toISOString(), schema });
});

app.post('/api/migrate', async (_req, res) => {
  try {
    await migrate();
    const schema = await validateSchema();
    res.json({ success: true, schema });
  } catch (err) {
    console.error('Manual migration failed:', err);
    res.status(500).json({ error: 'Migration failed' });
  }
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

export default app;

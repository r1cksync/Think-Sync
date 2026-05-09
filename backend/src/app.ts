import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import { authRouter } from './api/routes/auth';
import { meetingsRouter } from './api/routes/meetings';
import { reportsRouter } from './api/routes/reports';
import { agentsRouter } from './api/routes/agents';
import { integrationsRouter } from './api/routes/integrations';
import { analyticsRouter } from './api/routes/analytics';
import { settingsRouter } from './api/routes/settings';
import { billingRouter } from './api/routes/billing';
import { webhooksRouter } from './api/routes/webhooks';
import { notificationsRouter } from './api/routes/notifications';
import { internalRouter } from './api/routes/internal';
import { commentsRouter } from './api/routes/comments';
import { shareLinksRouter, publicShareRouter } from './api/routes/share-links';
import { searchRouter } from './api/routes/search';
import { exportsRouter } from './api/routes/exports';
import { actionItemsRouter } from './api/routes/action-items';
import { v1Router } from './api/routes/v1';
import { errorHandler } from './api/middleware/error-handler';
import { requestId } from './api/middleware/request-id';
import { requireAuth } from './api/middleware/auth';

export const app = express();

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: process.env.APP_URL ?? '*', credentials: true }));
app.use(compression());
app.use(requestId);
app.use(morgan('combined'));

// Stripe webhook needs raw body — mount BEFORE json parser.
app.use('/webhooks/stripe', express.raw({ type: 'application/json' }), webhooksRouter);

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

app.use(rateLimit({ windowMs: 60_000, max: 300, standardHeaders: true, legacyHeaders: false }));

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'thinksync-backend' }));
app.get('/version', (_req, res) =>
  res.json({ version: process.env.npm_package_version, commit: process.env.GIT_SHA ?? 'dev' }),
);

app.use('/api/auth', authRouter);
app.use('/api/meetings', requireAuth, meetingsRouter);
app.use('/api/reports', requireAuth, reportsRouter);
app.use('/api/agents', requireAuth, agentsRouter);
app.use('/api/integrations', requireAuth, integrationsRouter);
app.use('/api/analytics', requireAuth, analyticsRouter);
app.use('/api/settings', requireAuth, settingsRouter);
app.use('/api/billing', requireAuth, billingRouter);
app.use('/api/notifications', requireAuth, notificationsRouter);
app.use('/api/meetings', requireAuth, commentsRouter);
app.use('/api/meetings', requireAuth, shareLinksRouter);
app.use('/api/meetings', requireAuth, exportsRouter);
app.use('/api/action-items', requireAuth, actionItemsRouter);
app.use('/v1', v1Router);
app.use('/api/search', requireAuth, searchRouter);
app.use('/api/share', publicShareRouter);
app.use('/internal', internalRouter);

app.use(errorHandler);

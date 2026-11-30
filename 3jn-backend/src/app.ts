
// backend/src/app.ts
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { config } from 'dotenv';
import apiRouter from '@/routes/api';
import { errorHandler } from '@/middleware/error.middleware';
import { version } from '../package.json';

config();

const app = express();
const PORT = process.env.PORT || 8080;

/**
 * @fileOverview Core Intelligence OS Backend Entry.
 * Express server orchestrating multi-agent decision support.
 */

// This must be configured to the deployed frontend URL in production
const frontendUrl = process.env.APP_URL || process.env.FRONTEND_URL || 'http://localhost:3000';

app.use(cors({
  origin: frontendUrl,
  credentials: true,
}));

// Standard parsers must be applied before the router
app.use(express.json());
app.use(cookieParser());

// Health and version check endpoints
app.get('/healthz', (req, res) => {
  res.status(200).json({ status: 'ok', version: version });
});

app.get('/version', (req, res) => {
    res.status(200).json({ version: version });
});

// The main API router handles the /api/v1 prefix internally.
app.use('/api/v1', apiRouter);

// Error handling middleware
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`🚀 Intelligence Layer active on port ${PORT}`);
});

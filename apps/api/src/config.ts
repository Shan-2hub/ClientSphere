import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  DATABASE_URL: z.string().min(1), REDIS_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32), JWT_REFRESH_SECRET: z.string().min(32),
  API_PORT: z.coerce.number().int().positive().default(4000),
  WEB_ORIGIN: z.string().default('http://localhost:3010'),
  INTEGRATION_WEBHOOK_SECRET: z.string().min(24),
  INTELLIGENCE_URL: z.string().transform(value => value.startsWith('http://') || value.startsWith('https://') ? value : `http://${value}`).pipe(z.string().url()).default('http://localhost:8010'),
  INTELLIGENCE_TOKEN: z.string().min(24),
  AI_ENABLED: z.string().default('false'), AI_PROVIDER: z.string().default('mock'),
  AI_MODEL: z.string().optional(), AI_BASE_URL: z.preprocess(value => value === '' ? undefined : value, z.string().url().optional()), AI_API_KEY: z.string().optional(),
  AI_TIMEOUT_MS: z.coerce.number().positive().default(12000), AI_MAX_TOKENS: z.coerce.number().positive().default(700)
});
export const env = schema.parse(process.env);

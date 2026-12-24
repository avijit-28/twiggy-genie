import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  BASE_URL: z
    .string()
    .transform((v) => (v === '/' ? 'http://localhost:3000' : v))
    .default('http://localhost:3000')
    .refine((v) => {
      try {
        new URL(v);
        return true;
      } catch {
        return false;
      }
    }, 'BASE_URL must be a valid URL'),
  SESSION_SECRET: z.string().min(16, 'SESSION_SECRET must be at least 16 characters'),
  ALLOWED_ORIGINS: z.string().default('http://localhost:3000,http://localhost:5173'),
  LLM_PROVIDER: z.enum(['google', 'groq']).default('google'),
  LLM_MODEL: z.string().default('gemini-3.1-flash-lite'),
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),
  FALLBACK_MODEL: z.string().default('openai/gpt-oss-20b'),
  CONFIRMATION_TTL_SECONDS: z.coerce.number().int().positive().default(300),
  HIGH_VALUE_LIMIT: z.coerce.number().int().positive().default(2000),
  SIM_SPEED: z.coerce.number().positive().default(30),
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = EnvSchema.parse(raw);
  if (parsed.NODE_ENV === 'production' && parsed.SESSION_SECRET.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters in production');
  }
  return parsed;
}

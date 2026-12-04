import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_APP_NAME: z.string().default("Abide"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

  AUTH_MODE: z.enum(["workos", "stub"]).default("stub"),
  WORKOS_API_KEY: z.string().optional().default(""),
  WORKOS_CLIENT_ID: z.string().optional().default(""),
  WORKOS_REDIRECT_URI: z.string().optional().default(""),
  WORKOS_COOKIE_PASSWORD: z.string().optional().default(""),
});

export const env = schema.parse(process.env);
export type Env = typeof env;

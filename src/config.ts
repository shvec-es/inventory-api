import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_PATH: z.string().min(1).default("./data/inventory.db"),
  COOKIE_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
});

export interface Config {
  port: number;
  databasePath: string;
  /** Whether browsers send the session cookie over HTTPS only. */
  cookieSecure: boolean;
}

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(result.error)}`);
  }
  return {
    port: result.data.PORT,
    databasePath: result.data.DATABASE_PATH,
    cookieSecure: result.data.COOKIE_SECURE,
  };
}

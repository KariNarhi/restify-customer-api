/**
 * @file Collects the settings used across the app.
 */

/** Application settings, read from environment variables. */
export interface AppConfig {
  /** Port the server listens on (PORT, default 3000) */
  readonly PORT: number;
  /** MongoDB connection string (MONGODB_URI) */
  readonly MONGODB_URI: string;
  /** Secret used to sign and verify tokens (JWT_SECRET, 32+ characters) */
  readonly JWT_SECRET: string;
  /** Logins and registrations per minute per client, 0 for no limit */
  readonly AUTH_RATE_LIMIT: number;
  /** Whether a reverse proxy sets X-Forwarded-For (TRUST_PROXY=true) */
  readonly TRUST_PROXY: boolean;
  /** Origins that browsers may call the API from (CORS_ORIGINS), none if empty */
  readonly CORS_ORIGINS: readonly string[];
  /** Lowest level that is logged (LOG_LEVEL, default "info") */
  readonly LOG_LEVEL: string;
}

/**
 * @param name Name of the environment variable
 * @returns Its value
 * @throws {Error} If the variable is missing or empty
 */
const requireEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Set it in .env or in the environment`
    );
  }
  return value;
};

/** Shortest accepted JWT_SECRET, in characters. */
const MIN_SECRET_LENGTH = 32;

/**
 * @returns JWT_SECRET
 * @throws {Error} If it's missing or too short to be safe
 */
const jwtSecret = (): string => {
  const secret = requireEnv("JWT_SECRET");
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET must be at least ${MIN_SECRET_LENGTH} characters long`
    );
  }
  return secret;
};

/**
 * @returns AUTH_RATE_LIMIT, default 10
 * @throws {Error} If it isn't a whole number of 0 or more
 */
const authRateLimit = (): number => {
  const limit = Number(process.env.AUTH_RATE_LIMIT || 10);
  if (!Number.isInteger(limit) || limit < 0) {
    throw new Error("AUTH_RATE_LIMIT must be 0 or a positive whole number");
  }
  return limit;
};

const config: AppConfig = {
  PORT: Number(process.env.PORT || 3000),
  MONGODB_URI: requireEnv("MONGODB_URI"),
  JWT_SECRET: jwtSecret(),
  AUTH_RATE_LIMIT: authRateLimit(),
  TRUST_PROXY: process.env.TRUST_PROXY === "true",
  // Comma-separated list
  CORS_ORIGINS: (process.env.CORS_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  LOG_LEVEL: process.env.LOG_LEVEL || "info",
};

export default config;

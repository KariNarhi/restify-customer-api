/**
 * @file Collects the settings used across the app.
 */

/** Application settings, read from environment variables. */
export interface AppConfig {
  /** Port the server listens on (PORT, default 3000) */
  readonly PORT: number;
  /** MongoDB connection string (MONGODB_URI) */
  readonly MONGODB_URI: string;
  /** Secret used to sign and verify tokens (JWT_SECRET) */
  readonly JWT_SECRET: string;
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

const config: AppConfig = {
  PORT: Number(process.env.PORT || 3000),
  MONGODB_URI: requireEnv("MONGODB_URI"),
  JWT_SECRET: requireEnv("JWT_SECRET"),
};

export default config;

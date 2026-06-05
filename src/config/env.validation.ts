type Env = Record<string, string | undefined>;

const required = [
  'DATABASE_URL',
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET'
] as const;

export function validateEnv(config: Env) {
  const missing = required.filter((key) => !config[key]);

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  return {
    ...config,
    PORT: Number(config.PORT ?? 3000),
    API_PREFIX: config.API_PREFIX ?? 'api/v1',
    JWT_ACCESS_TTL: config.JWT_ACCESS_TTL ?? '15m',
    JWT_REFRESH_TTL_DAYS: Number(config.JWT_REFRESH_TTL_DAYS ?? 30),
    BCRYPT_ROUNDS: Number(config.BCRYPT_ROUNDS ?? 12),
    STRIPE_CURRENCY: config.STRIPE_CURRENCY ?? 'usd',
    LOW_STOCK_ALERT_CHANNEL: config.LOW_STOCK_ALERT_CHANNEL ?? 'inventory:low-stock'
  };
}

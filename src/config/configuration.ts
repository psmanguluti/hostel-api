const bool = (v: string | undefined, d: boolean) =>
  v === undefined || v === '' ? d : ['true', '1', 'yes'].includes(v.toLowerCase());
const int = (v: string | undefined, d: number) => (v ? parseInt(v, 10) : d);

/** Typed application configuration. Every value comes from the environment (see .env.example). */
const configuration = () => ({
  env: process.env.NODE_ENV ?? 'development',
  port: int(process.env.PORT, 3001),
  publicUrl: process.env.API_PUBLIC_URL ?? 'http://localhost:3001',
  cors: {
    origins: (process.env.CORS_ORIGINS ?? 'http://localhost:3000')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  },
  swagger: {
    enabled: bool(process.env.SWAGGER_ENABLED, true),
    exportPath: process.env.SWAGGER_EXPORT_PATH || '',
  },
  database: {
    uri: process.env.MONGODB_URI ?? 'mongodb://localhost:27017/hostel',
    autoMigrate: bool(process.env.MIGRATIONS_AUTO_RUN, true),
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET ?? '',
    accessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
    refreshTtlDays: int(process.env.JWT_REFRESH_TTL_DAYS, 30),
  },
  throttle: {
    ttlMs: int(process.env.THROTTLE_TTL_MS, 60000),
    limit: int(process.env.THROTTLE_LIMIT, 120),
  },
  storage: {
    driver: (process.env.STORAGE_DRIVER ?? 'local') as 'local' | 's3',
    localDir: process.env.STORAGE_LOCAL_DIR ?? './storage',
    signedUrlTtlSeconds: int(process.env.SIGNED_URL_TTL_SECONDS, 900),
    s3: {
      endpoint: process.env.S3_ENDPOINT ?? '',
      publicEndpoint: process.env.S3_PUBLIC_ENDPOINT || process.env.S3_ENDPOINT || '',
      region: process.env.S3_REGION ?? 'us-east-1',
      bucket: process.env.S3_BUCKET ?? '',
      accessKeyId: process.env.S3_ACCESS_KEY_ID ?? '',
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? '',
      forcePathStyle: bool(process.env.S3_FORCE_PATH_STYLE, true),
      publicBaseUrl: process.env.S3_PUBLIC_BASE_URL ?? '',
    },
  },
  seed: {
    adminEmail: process.env.ADMIN_EMAIL ?? 'admin@hostel.local',
    adminPassword: process.env.ADMIN_PASSWORD ?? 'ChangeMe123!',
    adminName: process.env.ADMIN_NAME ?? 'System Administrator',
  },
  settingsCacheTtlMs: int(process.env.SETTINGS_CACHE_TTL_MS, 30000),
  security: {
    /** Key for encrypting 2FA secrets. Falls back to the JWT secret; set a separate one in production. */
    encryptionKey: process.env.ENCRYPTION_KEY || process.env.JWT_ACCESS_SECRET || '',
    twoFactorIssuer: process.env.TWO_FACTOR_ISSUER ?? 'Hostel Management',
  },
  jobs: { enabled: bool(process.env.JOBS_ENABLED, true) },
  payments: {
    provider: (process.env.PAYMENT_PROVIDER ?? 'mock') as 'mock' | 'khusa',
    /** Where the payer is sent after the gateway page (the web app). */
    returnUrl: process.env.PAYMENT_RETURN_URL ?? 'http://localhost:3000/payments/complete',
    khusa: {
      baseUrl: process.env.KHUSA_BASE_URL ?? '',
      apiKey: process.env.KHUSA_API_KEY ?? '',
      webhookSecret: process.env.KHUSA_WEBHOOK_SECRET ?? '',
      timeoutMs: int(process.env.KHUSA_TIMEOUT_MS, 15000),
    },
  },
  mail: {
    host: process.env.SMTP_HOST ?? '',
    port: int(process.env.SMTP_PORT, 587),
    secure: bool(process.env.SMTP_SECURE, false),
    user: process.env.SMTP_USER ?? '',
    pass: process.env.SMTP_PASS ?? '',
    from: process.env.MAIL_FROM ?? 'Hostel <no-reply@hostel.local>',
  },
  sms: {
    /** Generic HTTP SMS gateway: POST { to, message, sender } with Bearer apiKey. Empty = log only. */
    url: process.env.SMS_GATEWAY_URL ?? '',
    apiKey: process.env.SMS_GATEWAY_KEY ?? '',
    sender: process.env.SMS_SENDER ?? 'HOSTEL',
  },
});

export type AppConfig = ReturnType<typeof configuration>;
export default configuration;

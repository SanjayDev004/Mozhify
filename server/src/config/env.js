import 'dotenv/config';

const nodeEnv = process.env.NODE_ENV || 'development';

const parseClientUrls = (rawValue) => {
  if (!rawValue) {
    return ['http://localhost:5173'];
  }
  const origins = rawValue
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return origins.length > 0 ? origins : ['http://localhost:5173'];
};

export const env = {
  nodeEnv,
  port: Number.parseInt(process.env.PORT || '5000', 10),
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret:
    process.env.JWT_SECRET ||
    (nodeEnv === 'test' ? 'test-only-jwt-secret-change-in-prod' : ''),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientUrls: parseClientUrls(process.env.CLIENT_URL),
  groqApiKey: process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
};

/**
 * Shared CORS configuration used by both Express and Socket.io.
 */
export const corsOptions = {
  origin(origin, callback) {
    const allowedOrigins = parseClientUrls(process.env.CLIENT_URL);
    const normalizedOrigin = origin ? origin.replace(/\/+$/, '') : '';
    if (
      !origin ||
      allowedOrigins.includes('*') ||
      allowedOrigins.includes(normalizedOrigin)
    ) {
      return callback(null, true);
    }
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
};

/**
 * Ensures required runtime environment variables are configured before booting.
 */
export const validateRequiredEnv = () => {
  const missing = [];
  if (!env.mongodbUri) missing.push('MONGODB_URI');
  if (!env.jwtSecret) missing.push('JWT_SECRET');

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}`
    );
  }
};

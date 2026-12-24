import { ZodError } from 'zod';
import { AppError } from './errorHandler.js';

/**
 * Validates req.body, req.params, and req.query against provided Zod schemas.
 */
export const validate = (schemas) => (req, _res, next) => {
  try {
    if (schemas.body) {
      req.body = schemas.body.parse(req.body ?? {});
    }
    if (schemas.params) {
      req.params = schemas.params.parse(req.params ?? {});
    }
    if (schemas.query) {
      req.validatedQuery = schemas.query.parse(req.query ?? {});
    }
    next();
  } catch (err) {
    if (err instanceof ZodError) {
      const details = err.errors.map((issue) => ({
        field: issue.path.join('.') || 'root',
        message: issue.message,
      }));
      return next(new AppError('Validation failed', 400, details));
    }
    next(err);
  }
};

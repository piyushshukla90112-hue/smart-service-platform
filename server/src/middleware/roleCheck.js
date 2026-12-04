import { ApiError } from '../utils/apiError.js';

export const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(
        new ApiError(
          403,
          `Role (${req.user?.role || 'guest'}) is not authorized to access this resource`
        )
      );
    }
    next();
  };
};

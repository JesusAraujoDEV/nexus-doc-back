const boom = require('@hapi/boom');
const passport = require('passport');
const jwt = require('jsonwebtoken');
const { config } = require('../config/config');

const PDF_SCOPE = 'pdf';

const authenticateJwt = passport.authenticate('jwt', { session: false });

/**
 * Para abrir PDFs directo en una pestaña (y que el navegador use el nombre del archivo):
 * acepta `?access=` con un token corto de alcance 'pdf'; si no viene, exige el Bearer normal.
 */
function authenticatePdf(req, res, next) {
  const access = req.query.access;
  if (!access) return authenticateJwt(req, res, next);
  try {
    const payload = jwt.verify(access, config.jwtSecret);
    if (payload.scope !== PDF_SCOPE) return next(boom.unauthorized('Invalid PDF token.'));
    req.user = payload;
    return next();
  } catch {
    return next(boom.unauthorized('Invalid PDF token.'));
  }
}

function checkRoles(...roles) {
  return (req, res, next) => {
    const user = req.user;
    if (!user) {
      return next(boom.unauthorized('Authentication required.'));
    }
    if (roles.includes(user.role)) {
      return next();
    }
    return next(boom.forbidden('Access denied. Insufficient role.'));
  };
}

module.exports = {
  authenticateJwt,
  authenticatePdf,
  checkRoles,
  PDF_SCOPE,
};

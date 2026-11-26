const { Strategy, ExtractJwt } = require('passport-jwt');
const { config } = require('./../../../config/config');

const options = {
  jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
  secretOrKey: config.jwtSecret,
};

const JwtStrategy = new Strategy(options, (payload, done) => {
  // Los tokens de PDF (?access=) solo sirven en las rutas de PDF, nunca como sesión.
  if (payload.scope) return done(null, false);
  return done(null, payload);
});

module.exports = JwtStrategy;

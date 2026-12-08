/**
 * Express middleware factory that validates a request against Zod schemas.
 *
 * Usage:
 *   router.post('/', validate({ body: createSchema }), handler)
 *   router.get('/', validate({ query: listQuerySchema }), handler)
 *
 * Parsed (and coerced) values replace req.body / req.params and are stored on
 * req.validatedQuery (req.query is read-only on some Express versions). On a
 * validation failure the ZodError is forwarded to the centralised error
 * handler, which returns a 400 with field-level details.
 */
const validate = (schemas = {}) => (req, res, next) => {
  try {
    if (schemas.params) {
      req.params = schemas.params.parse(req.params);
    }
    if (schemas.body) {
      req.body = schemas.body.parse(req.body);
    }
    if (schemas.query) {
      req.validatedQuery = schemas.query.parse(req.query);
    }
    next();
  } catch (err) {
    next(err);
  }
};

module.exports = validate;

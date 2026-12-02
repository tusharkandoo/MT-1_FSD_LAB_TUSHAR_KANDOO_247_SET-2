function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof SyntaxError && error.status === 400 && Object.hasOwn(error, 'body')) {
    return res.status(400).json({ error: { message: 'Request body contains malformed JSON.' } });
  }

  if (error.type === 'entity.too.large') {
    return res.status(413).json({ error: { message: 'Request body is too large.' } });
  }

  return res.status(500).json({ error: { message: 'An internal server error occurred.' } });
}

module.exports = { errorHandler };

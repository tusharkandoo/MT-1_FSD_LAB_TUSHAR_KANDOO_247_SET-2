const express = require('express');
const { createProductController } = require('../controllers/productController');

function createProductRoutes(store) {
  const router = express.Router();
  const controller = createProductController(store);

  router.get('/', controller.getAll);
  router.post('/', controller.create);

  // Keep the fixed filter path before /:id so "filter" is never parsed as an ID.
  router.get('/filter', controller.filterByCategory);
  router.get('/:id', controller.getById);
  router.put('/:id', controller.update);
  router.delete('/:id', controller.delete);

  return router;
}

module.exports = { createProductRoutes };

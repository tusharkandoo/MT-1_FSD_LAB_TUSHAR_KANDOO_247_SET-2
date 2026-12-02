const path = require('node:path');
const express = require('express');
const { createProductStore } = require('./data/products');
const { createProductRoutes } = require('./routes/productRoutes');
const { errorHandler } = require('./middleware/errorHandler');

function createApp() {
  const app = express();
  const productStore = createProductStore();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));
  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use('/api/products', createProductRoutes(productStore));
  app.use((req, res) => {
    res.status(404).json({ error: { message: 'Route not found.' } });
  });
  app.use(errorHandler);

  app.locals.productStore = productStore;
  return app;
}

module.exports = { createApp };

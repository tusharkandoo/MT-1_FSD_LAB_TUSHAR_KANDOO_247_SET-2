const { validateProductPayload, parseProductId } = require('../utils/validation');

function validationError(res, errors) {
  return res.status(400).json({
    error: {
      message: 'Invalid product data.',
      details: errors,
    },
  });
}

function findProductId(req, res) {
  const id = parseProductId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: { message: 'Product id must be a non-negative safe integer.' } });
    return null;
  }
  return id;
}

function createProductController(store) {
  return {
    getAll(req, res) {
      res.status(200).json(store.products);
    },

    filterByCategory(req, res) {
      const { category } = req.query;
      if (typeof category !== 'string' || !category.trim()) {
        return res.status(400).json({ error: { message: 'A non-empty category query parameter is required.' } });
      }

      const normalizedCategory = category.trim().toLocaleLowerCase();
      const matches = store.products.filter(
        (product) => product.category.toLocaleLowerCase() === normalizedCategory,
      );
      return res.status(200).json(matches);
    },

    getById(req, res) {
      const id = findProductId(req, res);
      if (id === null) return undefined;

      const product = store.products.find((item) => item.id === id);
      if (!product) {
        return res.status(404).json({ error: { message: `Product ${id} was not found.` } });
      }
      return res.status(200).json(product);
    },

    create(req, res) {
      const { errors, value } = validateProductPayload(req.body, { operation: 'create' });
      if (errors.length) return validationError(res, errors);

      const product = { id: store.createId(), ...value };
      store.products.push(product);
      return res.status(201).json(product);
    },

    update(req, res) {
      const id = findProductId(req, res);
      if (id === null) return undefined;

      const product = store.products.find((item) => item.id === id);
      if (!product) {
        return res.status(404).json({ error: { message: `Product ${id} was not found.` } });
      }

      const { errors, value } = validateProductPayload(req.body, { operation: 'update', expectedId: id });
      if (errors.length) return validationError(res, errors);

      Object.assign(product, value);
      return res.status(200).json(product);
    },

    delete(req, res) {
      const id = findProductId(req, res);
      if (id === null) return undefined;

      const index = store.products.findIndex((item) => item.id === id);
      if (index === -1) {
        return res.status(404).json({ error: { message: `Product ${id} was not found.` } });
      }

      const [deleted] = store.products.splice(index, 1);
      return res.status(200).json({ message: `Product ${deleted.name} (ID ${id}) was deleted.` });
    },
  };
}

module.exports = { createProductController };

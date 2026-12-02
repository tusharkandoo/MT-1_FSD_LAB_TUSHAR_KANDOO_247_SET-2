const requiredFields = ['name', 'category', 'price', 'quantity', 'inStock'];
const allowedFields = new Set([...requiredFields, 'id']);

function validateProductPayload(payload, { operation, expectedId } = {}) {
  const errors = [];

  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    return { errors: ['Request body must be a JSON object.'] };
  }

  for (const key of Object.keys(payload)) {
    if (!allowedFields.has(key)) {
      errors.push(`Unexpected field "${key}".`);
    }
  }

  if (operation === 'create' && Object.hasOwn(payload, 'id')) {
    errors.push('The id is assigned by the server and must not be provided.');
  }

  if (operation === 'update' && Object.hasOwn(payload, 'id')) {
    if (!Number.isSafeInteger(payload.id) || payload.id !== expectedId) {
      errors.push('The id cannot be changed during an update.');
    }
  }

  for (const field of requiredFields) {
    if (!Object.hasOwn(payload, field)) {
      errors.push(`The ${field} field is required.`);
    }
  }

  if (Object.hasOwn(payload, 'name') && (typeof payload.name !== 'string' || !payload.name.trim())) {
    errors.push('The name must be a non-empty string.');
  }

  if (Object.hasOwn(payload, 'category') && (typeof payload.category !== 'string' || !payload.category.trim())) {
    errors.push('The category must be a non-empty string.');
  }

  if (Object.hasOwn(payload, 'price') && (typeof payload.price !== 'number' || !Number.isFinite(payload.price) || payload.price < 0)) {
    errors.push('The price must be a finite, non-negative number.');
  }

  if (Object.hasOwn(payload, 'quantity') && (!Number.isInteger(payload.quantity) || payload.quantity < 0)) {
    errors.push('The quantity must be a non-negative integer.');
  }

  if (Object.hasOwn(payload, 'inStock') && typeof payload.inStock !== 'boolean') {
    errors.push('The inStock field must be a Boolean.');
  }

  if (Number.isInteger(payload.quantity) && payload.quantity >= 0 && typeof payload.inStock === 'boolean') {
    const expectedInStock = payload.quantity > 0;
    if (payload.inStock !== expectedInStock) {
      errors.push('The inStock value must be true when quantity is above zero and false when quantity is zero.');
    }
  }

  if (errors.length > 0) {
    return { errors };
  }

  return {
    errors: [],
    value: {
      name: payload.name.trim(),
      category: payload.category.trim(),
      price: payload.price,
      quantity: payload.quantity,
      inStock: payload.inStock,
    },
  };
}

function parseProductId(rawId) {
  if (typeof rawId !== 'string' || !/^\d+$/.test(rawId)) {
    return null;
  }

  const id = Number(rawId);
  return Number.isSafeInteger(id) ? id : null;
}

module.exports = { validateProductPayload, parseProductId };

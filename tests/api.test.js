const assert = require('node:assert/strict');
const { once } = require('node:events');
const test = require('node:test');
const { createApp } = require('../src/app');
const { validateProductPayload } = require('../src/utils/validation');
const inventorySummary = require('../public/inventory-summary');

const initialProducts = [
  { id: 301, name: 'Wireless Mouse', category: 'Electronics', price: 799, quantity: 25, inStock: true },
  { id: 302, name: 'Notebook', category: 'Stationery', price: 60, quantity: 100, inStock: true },
  { id: 303, name: 'USB Keyboard', category: 'Electronics', price: 999, quantity: 0, inStock: false },
];

const validProduct = {
  name: 'Desk Lamp',
  category: 'Home',
  price: 1200,
  quantity: 3,
  inStock: true,
};

async function withServer(callback) {
  const server = createApp().listen(0);
  await once(server, 'listening');
  const { port } = server.address();
  try {
    await callback(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

async function send(base, path, { method = 'GET', body, rawBody } = {}) {
  const options = { method, headers: {} };
  if (rawBody !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = rawBody;
  } else if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const response = await fetch(`${base}${path}`, options);
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null, headers: response.headers };
}

test('GET all returns the exact three required initial products', async () => {
  await withServer(async (base) => {
    const response = await send(base, '/api/products');
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /application\/json/);
    assert.deepEqual(response.body, initialProducts);
    assert.deepEqual(response.body.map((product) => Object.keys(product)), [
      ['id', 'name', 'category', 'price', 'quantity', 'inStock'],
      ['id', 'name', 'category', 'price', 'quantity', 'inStock'],
      ['id', 'name', 'category', 'price', 'quantity', 'inStock'],
    ]);
  });
});

test('GET by ID returns a product, 404 for an unknown ID, and 400 for malformed IDs', async () => {
  await withServer(async (base) => {
    const existing = await send(base, '/api/products/302');
    assert.equal(existing.status, 200);
    assert.deepEqual(existing.body, initialProducts[1]);

    const missing = await send(base, '/api/products/9999');
    assert.equal(missing.status, 404);
    assert.equal(typeof missing.body.error.message, 'string');

    for (const id of ['abc', '-1', '1.5', '9007199254740992']) {
      const malformed = await send(base, `/api/products/${id}`);
      assert.equal(malformed.status, 400, `expected ${id} to be rejected as malformed`);
      assert.equal(typeof malformed.body.error.message, 'string');
    }
  });
});

test('POST creates a product with an automatically assigned unique ID', async () => {
  await withServer(async (base) => {
    const first = await send(base, '/api/products', { method: 'POST', body: validProduct });
    const second = await send(base, '/api/products', {
      method: 'POST',
      body: { ...validProduct, name: 'Second Lamp' },
    });
    assert.equal(first.status, 201);
    assert.equal(first.body.id, 304);
    assert.deepEqual(first.body, { id: 304, ...validProduct });
    assert.equal(second.status, 201);
    assert.equal(second.body.id, 305);
    assert.deepEqual((await send(base, '/api/products')).body.slice(-2), [first.body, second.body]);
  });
});

test('POST rejects each missing required field', async () => {
  await withServer(async (base) => {
    for (const field of ['name', 'category', 'price', 'quantity', 'inStock']) {
      const payload = { ...validProduct };
      delete payload[field];
      const response = await send(base, '/api/products', { method: 'POST', body: payload });
      assert.equal(response.status, 400, `${field} must be required`);
      assert.ok(response.body.error.details.some((detail) => detail.includes(field)));
    }
  });
});

test('POST rejects invalid types, ranges, stock combinations, and client IDs', async () => {
  await withServer(async (base) => {
    const invalidProducts = [
      { ...validProduct, name: '' },
      { ...validProduct, name: '   ' },
      { ...validProduct, category: ' ' },
      { ...validProduct, price: '1200' },
      { ...validProduct, price: -1 },
      { ...validProduct, price: null },
      { ...validProduct, quantity: '3' },
      { ...validProduct, quantity: -1, inStock: false },
      { ...validProduct, quantity: 1.5 },
      { ...validProduct, quantity: null },
      { ...validProduct, inStock: 'true' },
      { ...validProduct, quantity: 0, inStock: true },
      { ...validProduct, quantity: 3, inStock: false },
      { ...validProduct, id: 777 },
      { ...validProduct, extra: 'not allowed' },
      null,
      [],
    ];

    for (const payload of invalidProducts) {
      const response = await send(base, '/api/products', { method: 'POST', body: payload });
      assert.equal(response.status, 400, `expected invalid payload to be rejected: ${JSON.stringify(payload)}`);
      assert.equal(typeof response.body.error.message, 'string');
    }
    assert.equal((await send(base, '/api/products')).body.length, 3);

    const noBody = await send(base, '/api/products', { method: 'POST' });
    assert.equal(noBody.status, 400);
  });
});

test('validation rejects non-finite JavaScript numbers', () => {
  for (const price of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    assert.ok(validateProductPayload({ ...validProduct, price }, { operation: 'create' }).errors.length > 0);
  }
  assert.ok(validateProductPayload({ ...validProduct, quantity: Number.POSITIVE_INFINITY }, { operation: 'create' }).errors.length > 0);
});

test('PUT updates a product and preserves its original ID', async () => {
  await withServer(async (base) => {
    const payload = {
      id: 301,
      name: 'Wireless Mouse Pro',
      category: 'Electronics',
      price: 1499,
      quantity: 8,
      inStock: true,
    };
    const response = await send(base, '/api/products/301', { method: 'PUT', body: payload });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, payload);
    assert.deepEqual(await send(base, '/api/products/301').then((result) => result.body), payload);
  });
});

test('PUT rejects missing fields, invalid data, and attempts to change an ID', async () => {
  await withServer(async (base) => {
    const invalidPayloads = [
      (() => { const value = { ...validProduct }; delete value.quantity; return value; })(),
      { ...validProduct, price: -10 },
      { ...validProduct, price: '20' },
      { ...validProduct, quantity: 2.2 },
      { ...validProduct, inStock: 'false' },
      { ...validProduct, quantity: 0, inStock: true },
      { ...validProduct, id: 302 },
    ];

    for (const payload of invalidPayloads) {
      const response = await send(base, '/api/products/301', { method: 'PUT', body: payload });
      assert.equal(response.status, 400, `expected invalid PUT payload to be rejected: ${JSON.stringify(payload)}`);
      assert.equal(typeof response.body.error.message, 'string');
    }

    assert.deepEqual(await send(base, '/api/products/301').then((result) => result.body), initialProducts[0]);
    assert.equal((await send(base, '/api/products/999', { method: 'PUT', body: validProduct })).status, 404);
    assert.equal((await send(base, '/api/products/nope', { method: 'PUT', body: validProduct })).status, 400);
  });
});

test('DELETE removes a product from the in-memory list and returns 404 on repeat', async () => {
  await withServer(async (base) => {
    const deleted = await send(base, '/api/products/302', { method: 'DELETE' });
    assert.equal(deleted.status, 200);
    assert.match(deleted.body.message, /Notebook/);
    const remaining = await send(base, '/api/products');
    assert.equal(remaining.body.length, 2);
    assert.equal(remaining.body.some((product) => product.id === 302), false);
    assert.equal((await send(base, '/api/products/302')).status, 404);
    assert.equal((await send(base, '/api/products/302', { method: 'DELETE' })).status, 404);
    assert.equal((await send(base, '/api/products/abc', { method: 'DELETE' })).status, 400);
  });
});

test('product IDs are not reused after deleting the highest allocated ID', async () => {
  await withServer(async (base) => {
    const created = await send(base, '/api/products', { method: 'POST', body: validProduct });
    assert.equal(created.body.id, 304);
    assert.equal((await send(base, '/api/products/304', { method: 'DELETE' })).status, 200);
    const next = await send(base, '/api/products', { method: 'POST', body: validProduct });
    assert.equal(next.body.id, 305);
  });
});

test('category filter supports expected categories and case-insensitive matching', async () => {
  await withServer(async (base) => {
    const electronics = await send(base, '/api/products/filter?category=Electronics');
    assert.equal(electronics.status, 200);
    assert.deepEqual(electronics.body.map((product) => product.id), [301, 303]);

    const stationery = await send(base, '/api/products/filter?category=Stationery');
    assert.equal(stationery.status, 200);
    assert.deepEqual(stationery.body.map((product) => product.id), [302]);

    const lowercase = await send(base, '/api/products/filter?category=electronics');
    assert.equal(lowercase.status, 200);
    assert.deepEqual(lowercase.body, electronics.body);

    const noMatches = await send(base, '/api/products/filter?category=Furniture');
    assert.equal(noMatches.status, 200);
    assert.deepEqual(noMatches.body, []);
  });
});

test('category filter requires one non-empty category parameter', async () => {
  await withServer(async (base) => {
    for (const path of [
      '/api/products/filter',
      '/api/products/filter?category=',
      '/api/products/filter?category=Electronics&category=Stationery',
    ]) {
      const response = await send(base, path);
      assert.equal(response.status, 400);
      assert.equal(typeof response.body.error.message, 'string');
    }
  });
});

test('inventory consistency and overview totals are derived from API records', async () => {
  await withServer(async (base) => {
    const products = (await send(base, '/api/products')).body;
    assert.ok(products.every((product) => product.inStock === (product.quantity > 0)));
    assert.equal(products.reduce((total, product) => total + product.quantity, 0), 125);
    assert.deepEqual(inventorySummary(products), {
      totalProducts: 3,
      totalUnits: 125,
      productsInStock: 2,
      productsOutOfStock: 1,
    });

    await send(base, '/api/products/301', {
      method: 'PUT',
      body: { ...initialProducts[0], quantity: 0, inStock: false },
    });
    const changedProducts = (await send(base, '/api/products')).body;
    assert.deepEqual(inventorySummary(changedProducts), {
      totalProducts: 3,
      totalUnits: 100,
      productsInStock: 1,
      productsOutOfStock: 2,
    });
  });
});

test('malformed JSON and unknown routes return consistent JSON errors', async () => {
  await withServer(async (base) => {
    const malformed = await send(base, '/api/products', { method: 'POST', rawBody: '{bad json' });
    assert.equal(malformed.status, 400);
    assert.match(malformed.body.error.message, /malformed JSON/i);

    const missingRoute = await send(base, '/api/unknown');
    assert.equal(missingRoute.status, 404);
    assert.equal(typeof missingRoute.body.error.message, 'string');
  });
});

test('GET / serves the custom inventory interface', async () => {
  await withServer(async (base) => {
    const response = await fetch(base);
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/html/);
    assert.match(html, /Product Inventory Management/);
    assert.match(html, /\/script\.js/);
  });
});

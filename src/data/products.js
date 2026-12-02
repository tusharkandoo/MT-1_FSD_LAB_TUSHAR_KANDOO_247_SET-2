const initialProducts = [
  {
    id: 301,
    name: 'Wireless Mouse',
    category: 'Electronics',
    price: 799,
    quantity: 25,
    inStock: true,
  },
  {
    id: 302,
    name: 'Notebook',
    category: 'Stationery',
    price: 60,
    quantity: 100,
    inStock: true,
  },
  {
    id: 303,
    name: 'USB Keyboard',
    category: 'Electronics',
    price: 999,
    quantity: 0,
    inStock: false,
  },
];

function createProductStore() {
  const products = initialProducts.map((product) => ({ ...product }));
  let nextProductId = Math.max(...products.map(({ id }) => id)) + 1;

  return {
    products,
    createId() {
      while (products.some(({ id }) => id === nextProductId)) {
        nextProductId += 1;
      }

      if (!Number.isSafeInteger(nextProductId)) {
        throw new Error('No safe numeric product IDs are available.');
      }

      const id = nextProductId;
      nextProductId += 1;
      return id;
    },
  };
}

module.exports = { initialProducts, createProductStore };

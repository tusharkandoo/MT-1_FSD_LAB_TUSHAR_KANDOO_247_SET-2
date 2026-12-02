(function exposeInventorySummary(root, factory) {
  const summarize = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = summarize;
  } else {
    root.inventorySummary = summarize;
  }
}(typeof globalThis === 'object' ? globalThis : this, function createInventorySummary() {
  return function inventorySummary(products) {
    return products.reduce((summary, product) => {
      summary.totalProducts += 1;
      summary.totalUnits += product.quantity;
      if (product.inStock) {
        summary.productsInStock += 1;
      } else {
        summary.productsOutOfStock += 1;
      }
      return summary;
    }, {
      totalProducts: 0,
      totalUnits: 0,
      productsInStock: 0,
      productsOutOfStock: 0,
    });
  };
}));

const state = {
  products: [],
  categoryProducts: [],
  selectedCategory: '',
  search: '',
  toastTimer: null,
};

const elements = {
  rows: document.querySelector('#product-rows'),
  tableFrame: document.querySelector('#table-frame'),
  tableCaption: document.querySelector('#table-caption'),
  visibleCount: document.querySelector('#visible-count'),
  updated: document.querySelector('#last-updated'),
  search: document.querySelector('#search-input'),
  category: document.querySelector('#category-filter'),
  clearFilters: document.querySelector('#clear-filters'),
  refresh: document.querySelector('#refresh-button'),
  addTop: document.querySelector('#add-product-top'),
  dialog: document.querySelector('#product-dialog'),
  form: document.querySelector('#product-form'),
  formError: document.querySelector('#form-error'),
  formTitle: document.querySelector('#dialog-title'),
  formEyebrow: document.querySelector('#dialog-eyebrow'),
  formIntro: document.querySelector('#dialog-intro'),
  save: document.querySelector('#save-product'),
  toast: document.querySelector('#toast'),
};

const priceFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

function makeElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const details = body?.error?.details;
    const message = details?.length
      ? details.join(' ')
      : body?.error?.message || 'The request could not be completed.';
    throw new Error(message);
  }
  return body;
}

function showToast(message, isError = false) {
  window.clearTimeout(state.toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.toggle('is-error', isError);
  elements.toast.classList.add('is-visible');
  state.toastTimer = window.setTimeout(() => elements.toast.classList.remove('is-visible'), 3300);
}

function setTableMessage(message, isError = false) {
  const row = makeElement('tr');
  const cell = makeElement('td', `table-message${isError ? ' error-message' : ''}`, message);
  cell.colSpan = 7;
  row.append(cell);
  elements.rows.replaceChildren(row);
  elements.visibleCount.textContent = '—';
}

function updateSummary() {
  const summary = window.inventorySummary(state.products);
  document.querySelector('#stat-products').textContent = String(summary.totalProducts);
  document.querySelector('#stat-units').textContent = String(summary.totalUnits);
  document.querySelector('#stat-available').textContent = String(summary.productsInStock);
  document.querySelector('#stat-out').textContent = String(summary.productsOutOfStock);
}

function updateCategoryOptions() {
  const currentValue = state.selectedCategory;
  const categoryNames = [...new Set(state.products.map((product) => product.category))]
    .sort((left, right) => left.localeCompare(right));
  const options = [new Option('All categories', '')];
  for (const category of categoryNames) options.push(new Option(category, category));
  elements.category.replaceChildren(...options);

  if (categoryNames.includes(currentValue)) {
    elements.category.value = currentValue;
  } else {
    state.selectedCategory = '';
    elements.category.value = '';
  }
}

function productRow(product) {
  const row = makeElement('tr');
  row.dataset.productId = String(product.id);

  const id = makeElement('td', 'id-column', `#${product.id}`);
  const productCell = makeElement('td');
  const productLayout = makeElement('div', 'product-cell');
  const initial = makeElement('span', 'product-initial', product.name.trim().charAt(0) || '?');
  initial.setAttribute('aria-hidden', 'true');
  const copy = makeElement('span', 'product-copy');
  copy.append(
    makeElement('span', 'product-name', product.name),
    makeElement('span', 'product-subtitle', `Product ID ${product.id}`),
  );
  productLayout.append(initial, copy);
  productCell.append(productLayout);

  const category = makeElement('td', 'category-label', product.category);
  const price = makeElement('td', 'number-column', priceFormatter.format(product.price));
  const quantity = makeElement('td', 'number-column', String(product.quantity));
  const availabilityCell = makeElement('td');
  const availability = makeElement(
    'span',
    `availability ${product.inStock ? 'is-available' : 'is-out'}`,
    product.inStock ? 'In stock' : 'Out of stock',
  );
  availabilityCell.append(availability);

  const actions = makeElement('td', 'actions-column');
  const actionGroup = makeElement('div', 'row-actions');
  const edit = makeElement('button', 'row-action', 'Edit');
  edit.type = 'button';
  edit.dataset.action = 'edit';
  edit.setAttribute('aria-label', `Edit ${product.name}`);
  const remove = makeElement('button', 'row-action delete-action', 'Delete');
  remove.type = 'button';
  remove.dataset.action = 'delete';
  remove.setAttribute('aria-label', `Delete ${product.name}`);
  actionGroup.append(edit, remove);
  actions.append(actionGroup);

  row.append(id, productCell, category, price, quantity, availabilityCell, actions);
  return row;
}

function renderProducts() {
  const source = state.selectedCategory ? state.categoryProducts : state.products;
  const searchText = state.search.trim().toLocaleLowerCase();
  const visible = source.filter((product) => product.name.toLocaleLowerCase().includes(searchText));
  elements.visibleCount.textContent = String(visible.length);

  if (visible.length === 0) {
    const message = state.products.length === 0
      ? 'Your inventory is empty. Add a product to get started.'
      : searchText || state.selectedCategory
        ? 'No products match these filters. Try another search or clear the filters.'
        : 'No products are available.';
    setTableMessage(message);
    elements.visibleCount.textContent = '0';
    elements.tableCaption.textContent = 'No matching product records.';
    return;
  }

  elements.rows.replaceChildren(...visible.map(productRow));
  elements.visibleCount.textContent = String(visible.length);
  elements.tableCaption.textContent = `Showing ${visible.length} ${visible.length === 1 ? 'record' : 'records'} from the inventory API.`;
}

function formatUpdatedAt(date) {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(date);
}

async function loadInventory({ quiet = false } = {}) {
  elements.tableFrame.setAttribute('aria-busy', 'true');
  if (!quiet) setTableMessage('Loading products from the API…');
  try {
    const products = await request('/api/products');
    if (!Array.isArray(products)) throw new Error('The API returned an unexpected product list.');
    state.products = products;
    updateSummary();
    updateCategoryOptions();
    state.categoryProducts = state.products;
    if (state.selectedCategory) {
      const query = encodeURIComponent(state.selectedCategory);
      state.categoryProducts = await request(`/api/products/filter?category=${query}`);
    }
    elements.updated.textContent = formatUpdatedAt(new Date());
    renderProducts();
    elements.tableFrame.setAttribute('aria-busy', 'false');
  } catch (error) {
    elements.tableFrame.setAttribute('aria-busy', 'false');
    setTableMessage(`Could not load inventory: ${error.message}`, true);
    elements.tableCaption.textContent = 'Check that the API server is running, then refresh.';
    showToast(error.message, true);
  }
}

async function applyCategoryFilter() {
  state.selectedCategory = elements.category.value;
  if (!state.selectedCategory) {
    state.categoryProducts = state.products;
    renderProducts();
    return;
  }

  elements.tableFrame.setAttribute('aria-busy', 'true');
  setTableMessage(`Filtering by ${state.selectedCategory}…`);
  try {
    const query = encodeURIComponent(state.selectedCategory);
    state.categoryProducts = await request(`/api/products/filter?category=${query}`);
    renderProducts();
  } catch (error) {
    setTableMessage(`Could not filter products: ${error.message}`, true);
    showToast(error.message, true);
  } finally {
    elements.tableFrame.setAttribute('aria-busy', 'false');
  }
}

function setFormError(message = '') {
  elements.formError.textContent = message;
}

function openProductForm(mode, product = null) {
  elements.form.reset();
  setFormError('');
  elements.form.dataset.mode = mode;
  elements.form.dataset.productId = product ? String(product.id) : '';
  elements.formTitle.textContent = mode === 'edit' ? 'Edit product' : 'Add a product';
  elements.formEyebrow.textContent = mode === 'edit' ? `RECORD #${product.id}` : 'NEW RECORD';
  elements.formIntro.textContent = mode === 'edit'
    ? 'Update the product details. Its original ID will remain unchanged.'
    : 'Add a product to the inventory. The API assigns its ID.';
  elements.save.textContent = mode === 'edit' ? 'Save changes' : 'Save product';

  if (product) {
    elements.form.elements.name.value = product.name;
    elements.form.elements.category.value = product.category;
    elements.form.elements.price.value = String(product.price);
    elements.form.elements.quantity.value = String(product.quantity);
    elements.form.elements.inStock.value = String(product.inStock);
  } else {
    elements.form.elements.quantity.value = '1';
    elements.form.elements.inStock.value = 'true';
  }
  elements.dialog.showModal();
  elements.form.elements.name.focus();
}

async function editProduct(id) {
  try {
    const product = await request(`/api/products/${id}`);
    openProductForm('edit', product);
  } catch (error) {
    showToast(error.message, true);
  }
}

async function deleteProduct(id) {
  const product = state.products.find((item) => item.id === id);
  if (!product) return;
  const confirmed = window.confirm(`Delete “${product.name}” from the inventory? This cannot be undone.`);
  if (!confirmed) return;

  try {
    const result = await request(`/api/products/${id}`, { method: 'DELETE' });
    await loadInventory({ quiet: true });
    showToast(result.message || 'Product deleted.');
  } catch (error) {
    showToast(error.message, true);
  }
}

async function saveProduct(event) {
  event.preventDefault();
  setFormError('');

  const formData = new FormData(elements.form);
  const quantity = Number(formData.get('quantity'));
  const payload = {
    name: String(formData.get('name') || '').trim(),
    category: String(formData.get('category') || '').trim(),
    price: Number(formData.get('price')),
    quantity,
    inStock: formData.get('inStock') === 'true',
  };

  if (payload.inStock !== (quantity > 0)) {
    setFormError('In-stock status must be on when quantity is above zero, and off when quantity is zero.');
    return;
  }

  const mode = elements.form.dataset.mode;
  const productId = elements.form.dataset.productId;
  const path = mode === 'edit' ? `/api/products/${productId}` : '/api/products';
  const method = mode === 'edit' ? 'PUT' : 'POST';
  elements.save.disabled = true;
  elements.save.textContent = mode === 'edit' ? 'Saving…' : 'Adding…';

  try {
    await request(path, { method, body: JSON.stringify(payload) });
    elements.dialog.close();
    await loadInventory({ quiet: true });
    showToast(mode === 'edit' ? 'Product changes saved.' : 'Product added to inventory.');
  } catch (error) {
    setFormError(error.message);
  } finally {
    elements.save.disabled = false;
    elements.save.textContent = mode === 'edit' ? 'Save changes' : 'Save product';
  }
}

elements.search.addEventListener('input', () => {
  state.search = elements.search.value;
  renderProducts();
});
elements.category.addEventListener('change', applyCategoryFilter);
elements.clearFilters.addEventListener('click', () => {
  elements.search.value = '';
  elements.category.value = '';
  state.search = '';
  state.selectedCategory = '';
  state.categoryProducts = state.products;
  renderProducts();
});
elements.refresh.addEventListener('click', () => loadInventory());
elements.addTop.addEventListener('click', () => openProductForm('create'));
elements.form.addEventListener('submit', saveProduct);
document.querySelector('#cancel-form').addEventListener('click', () => elements.dialog.close());
document.querySelector('#dialog-close').addEventListener('click', () => elements.dialog.close());
elements.dialog.addEventListener('click', (event) => {
  if (event.target === elements.dialog) elements.dialog.close();
});
document.querySelector('#product-quantity').addEventListener('input', (event) => {
  const quantity = Number(event.currentTarget.value);
  if (Number.isInteger(quantity) && quantity >= 0) {
    elements.form.elements.inStock.value = String(quantity > 0);
  }
});
elements.rows.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const row = button.closest('tr[data-product-id]');
  if (!row) return;
  const id = Number(row.dataset.productId);
  if (button.dataset.action === 'edit') editProduct(id);
  if (button.dataset.action === 'delete') deleteProduct(id);
});

loadInventory();

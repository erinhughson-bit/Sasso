import React, { useState } from 'react';
import './InventoryPage.css';

const createEmptyDraft = () => ({
  brandLine: '',
  product: '',
  category: 'Color',
  packageType: 'tube',
  packageSize: '',
  packageUnit: 'g',
  unopenedPackages: '0',
  openedRemainder: '0',
  reorderAt: '1',
});

const formatAmount = (amount, unit) => (
  `${Number(amount).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${unit}`
);

function InventoryPage({ items, history, onAddItem, onAdjustUnopenedPackages }) {
  const [query, setQuery] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [draft, setDraft] = useState(createEmptyDraft);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const filteredItems = items.filter((item) => (
    `${item.brandLine} ${item.product} ${item.category}`.toLowerCase().includes(query.trim().toLowerCase())
  ));
  const lowStockCount = items.filter((item) => item.unopenedPackages <= item.reorderAt).length;

  const openAddForm = () => {
    setDraft(createEmptyDraft());
    setError('');
    setFeedback('');
    setIsAdding(true);
  };

  const closeAddForm = () => {
    setIsAdding(false);
    setError('');
  };

  const addItem = async (event) => {
    event.preventDefault();
    const packageSize = Number(draft.packageSize);
    const unopenedPackages = Number(draft.unopenedPackages);
    const openedRemainder = Number(draft.openedRemainder);
    const reorderAt = Number(draft.reorderAt);
    const product = draft.product.trim();

    if (!product || !Number.isFinite(packageSize) || packageSize <= 0) {
      setError('Enter a product name and a valid package size.');
      return;
    }
    if (!Number.isInteger(unopenedPackages) || unopenedPackages < 0
      || !Number.isFinite(openedRemainder) || openedRemainder < 0
      || openedRemainder >= packageSize) {
      setError('Enter a whole package count and an opened amount smaller than one package.');
      return;
    }
    if (!Number.isInteger(reorderAt) || reorderAt < 0) {
      setError('The restock threshold must be a whole number of packages.');
      return;
    }

    const newItem = {
      brandLine: draft.brandLine.trim(),
      product,
      category: draft.category,
      packageType: draft.packageType,
      packageSize,
      packageUnit: draft.packageUnit,
      unopenedPackages,
      openedRemainder,
      reorderAt,
    };
    setError('');
    setFeedback('Saving...');
    const requestError = await onAddItem(newItem);
    if (requestError) {
      setError(requestError);
      setFeedback('');
      return;
    }
    setIsAdding(false);
    setQuery('');
    setDraft(createEmptyDraft());
    setFeedback('Inventory item added.');
  };

  const adjustUnopenedPackages = async (itemId, adjustment) => {
    setError('');
    setFeedback('Updating...');
    const requestError = await onAdjustUnopenedPackages(itemId, adjustment);
    if (requestError) {
      setError(requestError);
      setFeedback('');
      return;
    }
    setError('');
    setFeedback('Stock count updated.');
  };

  return (
    <div className="page-wrap inventory-page">
      <header className="inventory-heading">
        <div>
          <div className="eyebrow">COLOR &amp; SALON SUPPLIES</div>
          <h1>Know what’s on hand.</h1>
          <p className="welcome-copy">
            Enter current stock for color, developer, and other products—by package and opened amount.
          </p>
        </div>
        <div className="inventory-heading-actions">
          <span className="inventory-preview-label"><span /> PREVIEW — NOT SAVED</span>
          <button
            className="inventory-add-button"
            type="button"
            onClick={openAddForm}
            aria-expanded={isAdding}
            aria-controls={isAdding ? 'inventory-add-form' : undefined}
          >
            <span aria-hidden="true">+</span> Add product
          </button>
        </div>
      </header>

      <div className="inventory-summary" aria-label="Inventory summary">
        <div>
          <span>PRODUCTS ON FILE</span>
          <strong>{items.length}</strong>
        </div>
        <div>
          <span>NEEDS RESTOCKING</span>
          <strong>{lowStockCount}</strong>
        </div>
        <p>Stock belongs to your Sasso Pro preview and is not shared with other professionals.</p>
      </div>

      {feedback && <p className="inventory-feedback" role="status">{feedback}</p>}
      {error && <p className="inventory-error" role="alert">{error}</p>}

      {isAdding && (
        <section className="inventory-form-panel" id="inventory-add-form" aria-labelledby="inventory-form-title">
          <div className="inventory-form-heading">
            <div>
              <div className="eyebrow">CURRENT STOCK</div>
              <h2 id="inventory-form-title">Add a product</h2>
            </div>
            <button type="button" className="inventory-close-button" onClick={closeAddForm} aria-label="Close add product form">
              ×
            </button>
          </div>

          <form className="inventory-form" onSubmit={addItem}>
            <label>
              Brand / line <span>(optional)</span>
              <input
                type="text"
                value={draft.brandLine}
                onChange={(event) => setDraft({ ...draft, brandLine: event.target.value })}
                placeholder="e.g. IGORA"
              />
            </label>
            <label>
              Product / shade
              <input
                type="text"
                value={draft.product}
                onChange={(event) => setDraft({ ...draft, product: event.target.value })}
                placeholder="e.g. 7-8-0"
                required
              />
            </label>
            <label>
              Category
              <select value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })}>
                <option>Color</option>
                <option>Developer</option>
                <option>Styling</option>
                <option>Other</option>
              </select>
            </label>
            <label>
              Package type
              <select value={draft.packageType} onChange={(event) => setDraft({ ...draft, packageType: event.target.value })}>
                <option value="tube">Tube</option>
                <option value="bottle">Bottle</option>
                <option value="jar">Jar</option>
                <option value="box">Box</option>
                <option value="item">Other / individual item</option>
              </select>
            </label>
            <label>
              Package size
              <input
                type="number"
                min="0.01"
                step="any"
                value={draft.packageSize}
                onChange={(event) => setDraft({ ...draft, packageSize: event.target.value })}
                placeholder="Enter the size on the package"
                required
              />
            </label>
            <label>
              Size unit
              <select value={draft.packageUnit} onChange={(event) => setDraft({ ...draft, packageUnit: event.target.value })}>
                <option value="g">Grams (g)</option>
                <option value="ml">Milliliters (ml)</option>
                <option value="oz">Ounces (oz)</option>
                <option value="each">Each</option>
              </select>
            </label>
            <label>
              Unopened packages
              <input
                type="number"
                min="0"
                step="1"
                value={draft.unopenedPackages}
                onChange={(event) => setDraft({ ...draft, unopenedPackages: event.target.value })}
                required
              />
            </label>
            <label>
              Amount left in opened package ({draft.packageUnit})
              <input
                type="number"
                min="0"
                step="any"
                value={draft.openedRemainder}
                onChange={(event) => setDraft({ ...draft, openedRemainder: event.target.value })}
                required
              />
            </label>
            <label>
              Restock when unopened packages reach
              <input
                type="number"
                min="0"
                step="1"
                value={draft.reorderAt}
                onChange={(event) => setDraft({ ...draft, reorderAt: event.target.value })}
                required
              />
            </label>
            <div className="inventory-form-actions">
              <button type="button" className="inventory-cancel-button" onClick={closeAddForm}>Cancel</button>
              <button type="submit" className="inventory-save-button">Add to inventory</button>
            </div>
          </form>
          <p className="inventory-form-note">
            Enter the package size printed on the product. Verified brand presets can reduce this setup later.
          </p>
        </section>
      )}

      <section className="inventory-list-section" aria-label="Current inventory">
        <div className="inventory-list-heading">
          <div>
            <div className="eyebrow">YOUR PRODUCTS</div>
            <h2>Current inventory</h2>
          </div>
          {items.length > 0 && (
            <label className="inventory-search">
              <span className="visually-hidden">Search inventory</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search products"
              />
            </label>
          )}
        </div>

        {filteredItems.length > 0 ? (
          <div className="inventory-items">
            {filteredItems.map((item) => {
              const totalAmount = (item.unopenedPackages * item.packageSize) + item.openedRemainder;
              const isLow = item.unopenedPackages <= item.reorderAt;
              const isOut = totalAmount === 0;
              return (
                <article className="inventory-item-card" key={item.id}>
                  <div className="inventory-product-info">
                    <span className="inventory-category-mark" aria-hidden="true">{item.category.charAt(0)}</span>
                    <div>
                      <span className="inventory-brand">{item.brandLine || 'Independent product'} · {item.category}</span>
                      <h3>{item.product}</h3>
                      <p>{formatAmount(item.packageSize, item.packageUnit)} per {item.packageType}</p>
                    </div>
                  </div>
                  <div className="inventory-stock-detail">
                    <span>UNOPENED</span>
                    <div className="stock-adjuster">
                      <button
                        type="button"
                        onClick={() => adjustUnopenedPackages(item.id, -1)}
                        disabled={item.unopenedPackages === 0}
                        aria-label={`Remove one unopened ${item.packageType} of ${item.product}`}
                      >
                        −
                      </button>
                      <strong>{item.unopenedPackages}</strong>
                      <button
                        type="button"
                        onClick={() => adjustUnopenedPackages(item.id, 1)}
                        aria-label={`Add one unopened ${item.packageType} of ${item.product}`}
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div className="inventory-stock-detail">
                    <span>OPEN PACKAGE</span>
                    <strong>{formatAmount(item.openedRemainder, item.packageUnit)}</strong>
                  </div>
                  <div className="inventory-stock-detail inventory-total">
                    <span>TOTAL AVAILABLE</span>
                    <strong>{formatAmount(totalAmount, item.packageUnit)}</strong>
                    <span className={`inventory-stock-status ${isOut ? 'is-out' : isLow ? 'is-low' : ''}`}>
                      {isOut ? 'Out of stock' : isLow ? 'Restock soon' : 'In stock'}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="inventory-empty-state">
            <span className="inventory-empty-mark" aria-hidden="true">✳</span>
            <h3>{items.length ? 'No matching products' : 'Your inventory starts here'}</h3>
            <p>
              {items.length
                ? 'Try another product or brand name.'
                : 'Add current products, unopened package counts, and any amount left in an opened package.'}
            </p>
            {!items.length && (
              <button type="button" className="inventory-save-button" onClick={openAddForm}>
                Add your first product
              </button>
            )}
          </div>
        )}
      </section>

      <section className="inventory-history-section" aria-label="Inventory activity history">
        <div className="inventory-list-heading">
          <div>
            <div className="eyebrow">AUDIT TRAIL</div>
            <h2>Inventory activity</h2>
          </div>
          <span className="inventory-history-count">{history.length} {history.length === 1 ? 'entry' : 'entries'}</span>
        </div>
        {history.length ? (
          <ol className="inventory-history-list">
            {history.map((entry) => (
              <li className="inventory-history-entry" key={entry.id}>
                <span className={`inventory-history-marker is-${entry.type}`} aria-hidden="true" />
                <div className="inventory-history-copy">
                  <strong>
                    {entry.type === 'appointment' || entry.type === 'retail'
                      ? `${entry.service} · ${entry.clientName}`
                      : `${entry.productName} · ${entry.detail}`}
                  </strong>
                  {entry.type === 'appointment' || entry.type === 'retail' ? (
                    <>
                      <span>
                        {entry.type === 'retail' ? 'Retail sale' : 'Appointment date'}:
                        {' '}{new Date(`${entry.appointmentDate}T12:00:00`).toLocaleDateString()}
                      </span>
                      <ul>
                        {entry.items.map((item, index) => (
                          <li key={`${item.productName}-${index}`}>
                            {item.productName}: {formatAmount(item.amount, item.unit)}
                            {entry.type === 'retail'
                              ? ` sold · $${(item.amount * item.price).toFixed(2)}`
                              : ' used'}
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <span>
                      {entry.amount > 0
                        ? `${formatAmount(entry.amount, entry.unit)} recorded`
                        : 'No product amount was on hand'}
                    </span>
                  )}
                  <time dateTime={entry.at}>{new Date(entry.at).toLocaleString()}</time>
                </div>
                <span className={`inventory-history-type is-${entry.type}`}>
                  {entry.type === 'appointment'
                    ? 'APPOINTMENT'
                    : entry.type === 'retail'
                      ? 'RETAIL SALE'
                      : entry.type === 'added'
                        ? 'STOCK ADDED'
                        : 'ADJUSTMENT'}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="inventory-history-empty">
            Completed appointment formulas and manual stock changes will appear here with their dates.
          </p>
        )}
      </section>

      <section className="receipt-import-note">
        <div className="receipt-icon" aria-hidden="true">▧</div>
        <div>
          <div className="eyebrow">RECEIPT IMPORT</div>
          <h2>Receipt scanning can come next.</h2>
          <p>
            A future OCR flow can read receipt line items, match products, and ask you to confirm
            quantities before stock changes. Scanning is not connected in this preview.
          </p>
        </div>
        <span className="receipt-planned-tag">PLANNED</span>
      </section>

      <p className="inventory-disclaimer">
        Inventory entered here is held only in this preview. It is not saved, and product package
        sizes should be checked against the actual packaging.
      </p>
    </div>
  );
}

export default InventoryPage;

import React, { useState } from 'react';
import './RetailPage.css';

const getProductName = (item) => `${item.brandLine ? `${item.brandLine} · ` : ''}${item.product}`;

function RetailPage({
  items,
  retailProducts,
  getAvailableQuantity,
  onAddRetailProduct,
  onUpdateRetailProduct,
  onNavigate,
}) {
  const [draft, setDraft] = useState({ inventoryItemId: '', price: '', description: '' });
  const [editingProductId, setEditingProductId] = useState('');
  const [editDraft, setEditDraft] = useState({ price: '', description: '' });
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const listedInventoryIds = new Set(retailProducts.map((product) => product.inventoryItemId));
  const availableItems = items.filter((item) => !listedInventoryIds.has(item.id));
  const listedCount = retailProducts.filter((product) => product.isListed).length;

  const addProduct = async (event) => {
    event.preventDefault();
    const price = Number(draft.price);
    if (!draft.inventoryItemId || !Number.isFinite(price) || price <= 0) {
      setError('Choose an inventory product and enter a price greater than zero.');
      return;
    }
    try {
      const result = await onAddRetailProduct({
        inventoryItemId: draft.inventoryItemId,
        price,
        description: draft.description.trim(),
      });
      if (!result.created) {
        setError(result.message || 'Could not save this retail product.');
        return;
      }
      setDraft({ inventoryItemId: '', price: '', description: '' });
      setError('');
      setFeedback('Product added to the salon retail list.');
    } catch (saveError) {
      setError(saveError.message || 'Could not save this retail product.');
    }
  };

  const beginEdit = (product) => {
    setEditingProductId(product.inventoryItemId);
    setEditDraft({
      price: String(product.price),
      description: product.description || '',
    });
    setError('');
    setFeedback('');
  };

  const saveProduct = async (event, product) => {
    event.preventDefault();
    const price = Number(editDraft.price);
    if (!Number.isFinite(price) || price <= 0) {
      setError('Enter a price greater than zero.');
      return;
    }
    const saved = await onUpdateRetailProduct(product.inventoryItemId, {
      price,
      description: editDraft.description.trim(),
    });
    if (!saved) {
      setError('Could not save the retail listing. Please try again.');
      return;
    }
    setEditingProductId('');
    setError('');
    setFeedback('Retail listing updated.');
  };

  const toggleListing = async (product) => {
    const saved = await onUpdateRetailProduct(
      product.inventoryItemId,
      { isListed: !product.isListed }
    );
    if (!saved) {
      setError('Could not update this listing. Please try again.');
      return;
    }
    setError('');
    setFeedback(product.isListed
      ? 'Product is no longer offered for booking requests.'
      : 'Product is available for booking requests.');
  };

  return (
    <div className="page-wrap retail-page">
      <header className="retail-heading">
        <div>
          <div className="eyebrow">SALON RETAIL · APPOINTMENT ADD-ONS</div>
          <h1>Offer a little more to take home.</h1>
          <p className="welcome-copy">
            Choose products already in Inventory, set salon prices, and let clients reserve
            them when requesting an appointment.
          </p>
        </div>
        <span className="retail-preview-label"><span /> PREVIEW · NOT SAVED</span>
      </header>

      <section className="retail-policy-note">
        <span className="retail-policy-mark" aria-hidden="true">i</span>
        <p>
          Clients can reserve products for <strong>salon pickup</strong> and pay in person.
          Shipping is a future option; this preview does not accept online payments.
        </p>
      </section>

      <section className="retail-summary" aria-label="Retail summary">
        <div>
          <span>LISTED PRODUCTS</span>
          <strong>{listedCount}</strong>
        </div>
        <div>
          <span>UNRESERVED PACKAGES</span>
          <strong>
            {retailProducts.reduce((total, product) => (
              total + getAvailableQuantity(product.inventoryItemId)
            ), 0)}
          </strong>
        </div>
        <p>Product availability uses unopened packages in your shared preview Inventory.</p>
      </section>

      {feedback && <p className="retail-feedback" role="status">{feedback}</p>}

      {availableItems.length > 0 ? (
        <section className="retail-add-panel" aria-labelledby="retail-add-heading">
          <div>
            <div className="eyebrow">ADD FROM INVENTORY</div>
            <h2 id="retail-add-heading">Create a retail listing</h2>
            <p>Stock is managed in Inventory; this listing adds the client-facing price and description.</p>
          </div>
          <form onSubmit={addProduct}>
            <label>
              Inventory product
              <select
                value={draft.inventoryItemId}
                onChange={(event) => setDraft({ ...draft, inventoryItemId: event.target.value })}
                required
              >
                <option value="">Select a product</option>
                {availableItems.map((item) => (
                  <option value={item.id} key={item.id}>{getProductName(item)}</option>
                ))}
              </select>
            </label>
            <label>
              Retail price (USD)
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={draft.price}
                onChange={(event) => setDraft({ ...draft, price: event.target.value })}
                placeholder="e.g. 24.00"
                required
              />
            </label>
            <label className="retail-add-description">
              Client description <span>(optional)</span>
              <textarea
                value={draft.description}
                onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                rows="2"
                placeholder="A short note about the product"
              />
            </label>
            {error && <p className="retail-error" role="alert">{error}</p>}
            <button type="submit" className="retail-primary-button">Add to retail list</button>
          </form>
        </section>
      ) : (
        <section className="retail-empty-inventory">
          <div>
            <div className="eyebrow">NO UNLISTED INVENTORY PRODUCTS</div>
            <h2>
              {items.length
                ? 'Every inventory product already has a retail listing.'
                : 'Add salon stock before creating a retail listing.'}
            </h2>
            <p>
              Retail listings use Inventory quantities so products are not counted twice.
              Add another inventory product when you are ready to expand the list.
            </p>
          </div>
          <button type="button" className="retail-secondary-button" onClick={() => onNavigate('inventory')}>
            Open Inventory
          </button>
        </section>
      )}

      {error && availableItems.length === 0 && (
        <p className="retail-error" role="alert">{error}</p>
      )}

      <section className="retail-products-section" aria-labelledby="retail-products-heading">
        <div className="retail-section-heading">
          <div>
            <div className="eyebrow">SALON PRODUCT LIST</div>
            <h2 id="retail-products-heading">Retail products</h2>
          </div>
          <span>{retailProducts.length} {retailProducts.length === 1 ? 'product' : 'products'}</span>
        </div>

        {retailProducts.length ? (
          <div className="retail-product-list">
            {retailProducts.map((product) => {
              const inventoryItem = items.find((item) => item.id === product.inventoryItemId);
              if (!inventoryItem) {
                return null;
              }
              const isEditing = editingProductId === product.inventoryItemId;
              return (
                <article className="retail-product-card" key={product.inventoryItemId}>
                  <div className="retail-product-mark" aria-hidden="true">
                    {inventoryItem.product.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="retail-product-content">
                    <div className="retail-product-heading">
                      <div>
                        <h3>{getProductName(inventoryItem)}</h3>
                        <span>
                          {getAvailableQuantity(product.inventoryItemId)} available
                          {' · '}{inventoryItem.packageType === 'item' ? 'individual items' : 'unopened packages'}
                        </span>
                      </div>
                      <span className={`retail-listing-status ${product.isListed ? 'is-listed' : ''}`}>
                        {product.isListed ? 'Available to reserve' : 'Hidden from clients'}
                      </span>
                    </div>
                    {isEditing ? (
                      <form className="retail-edit-form" onSubmit={(event) => saveProduct(event, product)}>
                        <label>
                          Retail price (USD)
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={editDraft.price}
                            onChange={(event) => setEditDraft({ ...editDraft, price: event.target.value })}
                            required
                          />
                        </label>
                        <label>
                          Client description
                          <textarea
                            value={editDraft.description}
                            onChange={(event) => setEditDraft({ ...editDraft, description: event.target.value })}
                            rows="2"
                          />
                        </label>
                        {error && <p className="retail-error" role="alert">{error}</p>}
                        <div className="retail-card-actions">
                          <button
                            type="button"
                            className="retail-secondary-button"
                            onClick={() => {
                              setEditingProductId('');
                              setError('');
                            }}
                          >
                            Cancel
                          </button>
                          <button type="submit" className="retail-primary-button">Save listing</button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <strong className="retail-product-price">
                          ${Number(product.price).toFixed(2)}
                        </strong>
                        <p className="retail-product-description">
                          {product.description || 'No client description added.'}
                        </p>
                        <div className="retail-card-actions">
                          <button
                            type="button"
                            className="retail-secondary-button"
                            onClick={() => beginEdit(product)}
                          >
                            Edit listing
                          </button>
                          <button
                            type="button"
                            className="retail-secondary-button"
                            onClick={() => toggleListing(product)}
                          >
                            {product.isListed ? 'Hide from clients' : 'Offer to clients'}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="retail-empty-state">
            <h3>No retail listings yet</h3>
            <p>Add inventory above, then set the price and details clients will see with booking requests.</p>
          </div>
        )}
      </section>

      <section className="retail-shipping-card">
        <div className="retail-shipping-icon" aria-hidden="true">↗</div>
        <div>
          <div className="eyebrow">COMING LATER</div>
          <h2>Shipping</h2>
          <p>For now, reservations are for salon pickup and payment in person.</p>
        </div>
        <span>Not available yet</span>
      </section>

      <p className="retail-honesty-note">
        Retail catalog, reservations, and payment status are sample data held in this browser preview.
        No public storefront, online checkout, or shipping workflow is active.
      </p>
    </div>
  );
}

export default RetailPage;



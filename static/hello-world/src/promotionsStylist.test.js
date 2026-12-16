import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import React from 'react';
import ReactDOMServer from 'react-dom/server.js';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

let server;
let PromotionsPage;

before(async () => {
  server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    configFile: false,
    plugins: [react()],
    server: { middlewareMode: true },
    appType: 'custom',
  });
  ({ default: PromotionsPage } = await server.ssrLoadModule('/src/PromotionsPage.jsx'));
});

after(async () => {
  if (server) await server.close();
});

const renderPromotion = (stylistId, overrides = {}) => ReactDOMServer.renderToStaticMarkup(React.createElement(PromotionsPage, {
  salon: { name: 'Salon', location: 'Watertown, CT', about: 'Salon' },
  stylists: [{ id: 'dashboard-stylist', name: 'Dashboard Stylist' }],
  workspaceStorage: { mode: 'forge', role: 'owner' },
  promotions: [{
    id: 'promotion-1', title: 'Special', description: 'Details',
    stylistId, active: true,
  }],
  collaborationWorkspace: {
    directory: [], requests: [], offers: [], canCreateRequest: false,
  },
  bookingRequests: [],
  promotionUsage: [],
  inventoryItems: [],
  retailProducts: [],
  ...overrides,
}));

test('a dashboard stylist is bookable without a linked account', () => {
  const html = renderPromotion('dashboard-stylist');
  assert.match(html, /<strong>Stylist<\/strong>Dashboard Stylist/);
  assert.match(html, /<button[^>]*>Book This Promotion<\/button>/);
  assert.doesNotMatch(html, /<button[^>]*disabled[^>]*>Book This Promotion<\/button>/);
});

test('a missing dashboard stylist is identified and cannot be booked', () => {
  const html = renderPromotion('removed-stylist');
  assert.match(html, /assigned stylist is no longer on the Salon Dashboard/);
  assert.match(html, /<button[^>]*disabled[^>]*>Book This Promotion<\/button>/);
});

test('promotion cards show offers and dates before the future local discovery section, without a service catalog', () => {
  const html = renderPromotion('dashboard-stylist', {
    serviceCatalog: [{ id: 'service-1', name: 'Catalog-only service', price: 99, durationMinutes: 45 }],
    promotions: [
      { id: 'inactive', title: 'Inactive offer', description: 'Old details', stylistId: 'dashboard-stylist', active: false },
      { id: 'active', title: 'Spring offer', description: 'Offer details', stylistId: 'dashboard-stylist',
        discount: '20% OFF', promotionalPrice: 40, startDate: '2000-01-01', endDate: '2099-12-31', active: true },
    ],
  });
  const card = html.match(/<button class="promo-offer-card[^"]*"[^>]*>[\s\S]*?<\/button>/)[0];
  for (const text of ['Spring offer', '20% OFF', '$40.00', 'Offer details', 'Dashboard Stylist', '2000', '2099', 'Active']) {
    assert.ok(card.includes(text), `Card missing ${text}`);
  }
  assert.ok(html.indexOf('Spring offer') < html.indexOf('Explore Local Salon Promotions'));
  assert.match(html, /Future feature: discover your salon&#x27;s promotions/);
  assert.match(html, /Watertown, CT/);
  assert.doesNotMatch(html, /Salon service menu|Catalog-only service|PREWRITTEN/);
  assert.match(html, /Inactive offer/);
});

test('legacy discounts remain visible when a promotional price is absent', () => {
  const html = renderPromotion('dashboard-stylist', {
    promotions: [{ id: 'legacy', title: 'Legacy', description: 'Legacy details',
      stylistId: 'dashboard-stylist', discount: '$25 OFF', expiresAt: '2099-12-31', active: true }],
  });
  assert.match(html, /\$25 OFF/);
  assert.match(html, /2099/);
});

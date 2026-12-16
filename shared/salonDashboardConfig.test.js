import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDefaultSalonDashboardConfig,
  getEnabledSalonDashboardSectionIds,
  normalizeSalonDashboardConfig,
  SALON_DASHBOARD_SECTION_IDS,
  setSalonDashboardSectionEnabled,
  validateSalonDashboardConfig,
} from './salonDashboardConfig.js';

test('default dashboard enables every section in the existing order', () => {
  const config = createDefaultSalonDashboardConfig();

  assert.deepEqual(config.sectionOrder, SALON_DASHBOARD_SECTION_IDS);
  assert.ok(SALON_DASHBOARD_SECTION_IDS.every((sectionId) => (
    config.enabledSections[sectionId] === true
  )));
});

test('normalizes legacy module settings without changing other section defaults', () => {
  const config = normalizeSalonDashboardConfig({ inventory: false, retail: true });

  assert.equal(config.enabledSections.inventory, false);
  assert.equal(config.enabledSections.retail, true);
  assert.equal(config.enabledSections.clients, true);
  assert.deepEqual(config.sectionOrder, SALON_DASHBOARD_SECTION_IDS);
});

test('normalizes a saved order and appends sections added by a newer version', () => {
  const config = normalizeSalonDashboardConfig({
    enabledSections: { clients: false, inventory: true },
    sectionOrder: ['retail', 'clients', 'retail'],
  });

  assert.equal(config.enabledSections.clients, false);
  assert.equal(config.enabledSections.inventory, true);
  assert.equal(config.enabledSections.education, true);
  assert.deepEqual(config.sectionOrder, [
    'retail',
    'clients',
    'community',
    'promotions',
    'inventory',
    'education',
  ]);
});

test('module toggles update draft visibility for Inventory, Retail, and other sections', () => {
  let config = createDefaultSalonDashboardConfig();
  const originalOrder = [...config.sectionOrder];

  ['inventory', 'retail', 'community'].forEach((sectionId) => {
    config = setSalonDashboardSectionEnabled(config, sectionId, false);
    assert.equal(config.enabledSections[sectionId], false);
    assert.equal(getEnabledSalonDashboardSectionIds(config).includes(sectionId), false);
    assert.deepEqual(config.sectionOrder, originalOrder);

    config = setSalonDashboardSectionEnabled(config, sectionId, true);
    assert.equal(config.enabledSections[sectionId], true);
    assert.equal(getEnabledSalonDashboardSectionIds(config).includes(sectionId), true);
  });
});

test('validates complete reordered configurations and rejects incomplete layouts', () => {
  const config = createDefaultSalonDashboardConfig();
  config.enabledSections.retail = false;
  config.sectionOrder.reverse();

  assert.deepEqual(validateSalonDashboardConfig(config), config);
  assert.throws(
    () => validateSalonDashboardConfig({
      enabledSections: { inventory: true },
      sectionOrder: ['inventory'],
    }),
    /every dashboard section/
  );
});

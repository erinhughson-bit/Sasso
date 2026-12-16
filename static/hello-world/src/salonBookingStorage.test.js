import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultSalonDashboardConfig } from '../../../shared/salonDashboardConfig.js';
import {
  loadBrowserPreviewWorkspace,
  saveBrowserPreviewWorkspace,
} from './salonBookingStorage.js';

const withLocalStorage = (run) => {
  const originalWindow = globalThis.window;
  const savedValues = new Map();
  const localStorage = {
    getItem: (key) => savedValues.get(key) || null,
    setItem: (key, value) => savedValues.set(key, value),
  };
  globalThis.window = { localStorage };
  try {
    run(localStorage);
  } finally {
    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  }
};

const emptyPreviewWorkspace = (overrides = {}) => ({
  hasSavedServiceMenu: false,
  serviceMenu: [],
  bookingRequests: [],
  appointments: [],
  clients: [],
  ...overrides,
});

test('browser preview persists disabled sections and their custom order across reloads', () => {
  withLocalStorage(() => {
    const config = createDefaultSalonDashboardConfig();
    config.enabledSections.inventory = false;
    config.sectionOrder = ['retail', 'clients', 'community', 'promotions', 'inventory', 'education'];
    saveBrowserPreviewWorkspace(emptyPreviewWorkspace({ dashboardConfig: config }));

    const loadedWorkspace = loadBrowserPreviewWorkspace();
    assert.equal(loadedWorkspace.dashboardConfig.enabledSections.inventory, false);
    assert.deepEqual(loadedWorkspace.dashboardConfig.sectionOrder, config.sectionOrder);
    assert.equal(loadedWorkspace.activeModules.inventory, false);
  });
});

test('browser preview saves Inventory and Retail toggles and reordered sections across reloads', () => {
  withLocalStorage(() => {
    const config = createDefaultSalonDashboardConfig();
    config.enabledSections.inventory = false;
    config.enabledSections.retail = false;
    config.sectionOrder = [
      'retail',
      'inventory',
      'clients',
      'community',
      'promotions',
      'education',
    ];
    saveBrowserPreviewWorkspace(emptyPreviewWorkspace({ dashboardConfig: config }));

    const afterDisable = loadBrowserPreviewWorkspace();
    assert.equal(afterDisable.dashboardConfig.enabledSections.inventory, false);
    assert.equal(afterDisable.dashboardConfig.enabledSections.retail, false);
    assert.deepEqual(afterDisable.activeModules, { inventory: false, retail: false });
    assert.deepEqual(afterDisable.dashboardConfig.sectionOrder, config.sectionOrder);

    const enabledConfig = {
      ...afterDisable.dashboardConfig,
      enabledSections: {
        ...afterDisable.dashboardConfig.enabledSections,
        inventory: true,
        retail: true,
      },
      sectionOrder: [
        'inventory',
        'retail',
        'clients',
        'community',
        'promotions',
        'education',
      ],
    };
    saveBrowserPreviewWorkspace(emptyPreviewWorkspace({
      dashboardConfig: enabledConfig,
    }));

    const afterEnable = loadBrowserPreviewWorkspace();
    assert.equal(afterEnable.dashboardConfig.enabledSections.inventory, true);
    assert.equal(afterEnable.dashboardConfig.enabledSections.retail, true);
    assert.deepEqual(afterEnable.activeModules, { inventory: true, retail: true });
    assert.deepEqual(afterEnable.dashboardConfig.sectionOrder, enabledConfig.sectionOrder);
  });
});

test('browser preview restores and persists the default layout', () => {
  withLocalStorage(() => {
    const config = createDefaultSalonDashboardConfig();
    config.enabledSections.retail = false;
    config.sectionOrder.reverse();
    saveBrowserPreviewWorkspace(emptyPreviewWorkspace({ dashboardConfig: config }));

    saveBrowserPreviewWorkspace(emptyPreviewWorkspace({
      dashboardConfig: createDefaultSalonDashboardConfig(),
    }));

    const loadedWorkspace = loadBrowserPreviewWorkspace();
    assert.deepEqual(
      loadedWorkspace.dashboardConfig,
      createDefaultSalonDashboardConfig()
    );
  });
});

test('browser preview migrates legacy Inventory and Retail settings without losing records', () => {
  withLocalStorage((localStorage) => {
    localStorage.setItem('sasso-service-booking-preview-v1', JSON.stringify({
      version: 1,
      hasSavedServiceMenu: false,
      serviceMenu: [],
      bookingRequests: [],
      appointments: [{ id: 'preview-appointment' }],
      clients: [],
      activeModules: { inventory: false, retail: true },
    }));

    const loadedWorkspace = loadBrowserPreviewWorkspace();
    assert.equal(loadedWorkspace.dashboardConfig.enabledSections.inventory, false);
    assert.equal(loadedWorkspace.dashboardConfig.enabledSections.retail, true);
    assert.equal(loadedWorkspace.appointments[0].id, 'preview-appointment');
  });
});

test('browser preview migrates the stylist-specific menu into a shared catalog and assignments', () => {
  withLocalStorage((localStorage) => {
    localStorage.setItem('sasso-service-booking-preview-v1', JSON.stringify({
      version: 1,
      hasSavedServiceMenu: true,
      serviceMenu: [{
        id: 'legacy-cut',
        name: 'Haircut',
        price: 80,
        durationMinutes: 60,
        stylistId: 'stylist-maya',
        stylistName: 'Maya Chen',
      }],
      bookingRequests: [],
      appointments: [],
      clients: [],
    }));

    const migratedWorkspace = loadBrowserPreviewWorkspace();
    assert.deepEqual(migratedWorkspace.serviceCatalog, [{
      id: 'legacy-cut',
      name: 'Haircut',
      price: 80,
      durationMinutes: 60,
    }]);
    assert.deepEqual(migratedWorkspace.serviceAssignments, [{
      serviceId: 'legacy-cut',
      stylistId: 'stylist-maya',
      stylistName: 'Maya Chen',
    }]);

    saveBrowserPreviewWorkspace(migratedWorkspace);
    const refreshedWorkspace = loadBrowserPreviewWorkspace();
    assert.equal(refreshedWorkspace.serviceMenu[0].name, 'Haircut');
    assert.equal(refreshedWorkspace.serviceAssignments[0].stylistId, 'stylist-maya');
  });
});

test('browser preview persists dismissed prewritten service entries', () => {
  withLocalStorage(() => {
    saveBrowserPreviewWorkspace(emptyPreviewWorkspace({
      serviceCatalog: [],
      serviceAssignments: [],
      removedPrewrittenServiceIds: ['prewritten-makeup'],
    }));

    assert.deepEqual(
      loadBrowserPreviewWorkspace().removedPrewrittenServiceIds,
      ['prewritten-makeup']
    );
  });
});

test('browser preview persists stylist booking preferences separately from catalog data', () => {
  withLocalStorage(() => {
    const workspace = emptyPreviewWorkspace({
      serviceCatalog: [{ id: 'haircut', name: 'Haircut' }, { id: 'color', name: 'Color' }],
      serviceAssignments: [{ serviceId: 'color', stylistId: 'stylist-maya' }],
      serviceBookingProfiles: [{
        stylistId: 'stylist-maya',
        stylistName: 'Maya Chen',
        serviceIds: ['haircut'],
        hasSavedPreferences: true,
      }],
    });
    saveBrowserPreviewWorkspace(workspace);
    const refreshedWorkspace = loadBrowserPreviewWorkspace();

    assert.deepEqual(refreshedWorkspace.serviceCatalog.map((service) => service.id), [
      'haircut',
      'color',
    ]);
    assert.deepEqual(refreshedWorkspace.serviceAssignments, workspace.serviceAssignments);
    assert.deepEqual(
      refreshedWorkspace.serviceBookingProfiles[0].serviceIds,
      ['haircut']
    );
  });
});

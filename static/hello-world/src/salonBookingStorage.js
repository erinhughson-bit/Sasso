import { normalizeSalonDashboardConfig } from '../../../shared/salonDashboardConfig.js';

const PREVIEW_STORAGE_KEY = 'sasso-service-booking-preview-v1';
const STORAGE_VERSION = 2;

const getActiveModules = (dashboardConfig) => ({
  inventory: dashboardConfig.enabledSections.inventory,
  retail: dashboardConfig.enabledSections.retail,
});

export const isForgeBridgeUnavailable = (error) => {
  const message = error && error.message ? error.message : String(error || '');
  return /unable to establish a connection|custom ui bridge|forge bridge.*unavailable|bridge connection/i
    .test(message);
};

export const loadBrowserPreviewWorkspace = () => {
  const serialized = window.localStorage.getItem(PREVIEW_STORAGE_KEY);
  if (!serialized) {
    return null;
  }

  let workspace;
  try {
    workspace = JSON.parse(serialized);
  } catch {
    throw new Error('Saved browser preview data could not be read. Clear this site’s local storage to restart the preview.');
  }
  if (!workspace || ![1, STORAGE_VERSION].includes(workspace.version)
    || !Array.isArray(workspace.serviceMenu)
    || !Array.isArray(workspace.bookingRequests)
    || !Array.isArray(workspace.appointments)
    || !Array.isArray(workspace.clients)) {
    throw new Error('Saved browser preview data has an unsupported format. Clear this site’s local storage to restart the preview.');
  }
  const dashboardConfig = normalizeSalonDashboardConfig(
    workspace.dashboardConfig || workspace.activeModules
  );
  const serviceCatalog = Array.isArray(workspace.serviceCatalog)
    ? workspace.serviceCatalog
    : Array.from(new Map(workspace.serviceMenu.map((service) => [service.id, {
      id: service.id,
      name: service.name,
      price: service.price,
      durationMinutes: service.durationMinutes,
    }])).values());
  const serviceAssignments = Array.isArray(workspace.serviceAssignments)
    ? workspace.serviceAssignments
    : workspace.serviceMenu
      .filter((service) => service.stylistId)
      .map((service) => ({
        serviceId: service.id,
        stylistId: service.stylistId,
        stylistName: service.stylistName || '',
      }));
  const serviceBookingProfiles = Array.isArray(workspace.serviceBookingProfiles)
    ? workspace.serviceBookingProfiles
    : [];
  const removedPrewrittenServiceIds = Array.isArray(workspace.removedPrewrittenServiceIds)
    ? workspace.removedPrewrittenServiceIds
    : [];
  return {
    ...workspace,
    version: STORAGE_VERSION,
    serviceCatalog,
    serviceAssignments,
    serviceBookingProfiles,
    removedPrewrittenServiceIds,
    dashboardConfig,
    activeModules: getActiveModules(dashboardConfig),
  };
};

export const saveBrowserPreviewWorkspace = (workspace) => {
  const dashboardConfig = normalizeSalonDashboardConfig(
    workspace.dashboardConfig || workspace.activeModules
  );
  const storedWorkspace = {
    version: STORAGE_VERSION,
    hasSavedServiceMenu: Boolean(workspace.hasSavedServiceMenu),
    serviceCatalog: workspace.serviceCatalog,
    serviceAssignments: workspace.serviceAssignments,
    serviceBookingProfiles: workspace.serviceBookingProfiles || [],
    removedPrewrittenServiceIds: workspace.removedPrewrittenServiceIds || [],
    serviceMenu: workspace.serviceMenu,
    bookingRequests: workspace.bookingRequests,
    appointments: workspace.appointments,
    clients: workspace.clients,
    dashboardConfig,
    activeModules: getActiveModules(dashboardConfig),
    savedAt: new Date().toISOString(),
  };
  window.localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(storedWorkspace));
  return storedWorkspace;
};

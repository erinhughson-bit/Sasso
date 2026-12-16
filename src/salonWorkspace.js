import { createHash, randomUUID } from 'node:crypto';
import { kvs, WhereConditions } from '@forge/kvs';
import {
  getSalonCollaborationDirectory,
  getSalonMemberAccess,
} from './salonAccess.js';
import { sampleBookingAddOns } from '../shared/bookingAddOns.js';
import { PREWRITTEN_SALON_SERVICES } from '../shared/prewrittenSalonServices.js';
import {
  hasAppointmentOverlap,
  isValidAppointmentDateTime,
} from '../shared/bookingSchedule.js';
import { buildSalonBookingProfiles } from '../shared/salonBookingPreferences.js';
import {
  canAccessStylistWork,
  isSalonManagementRole,
  projectSalonWorkspaceForRole,
} from '../shared/salonPermissions.js';
import {
  normalizeSalonDashboardConfig,
  validateSalonDashboardConfig,
} from '../shared/salonDashboardConfig.js';
import { salonCollaborationOfferKey } from '../shared/salonCollaboration.js';

const SERVICE_MENU_KEY = 'sasso-salon-service-menu-v1';
const SERVICE_CATALOG_PREFIX = 'sasso-salon-service-catalog-v1:';
const SERVICE_ASSIGNMENT_PREFIX = 'sasso-salon-service-assignment-v1:';
const SERVICE_BOOKING_PREFERENCE_PREFIX = 'sasso-salon-service-booking-preference-v1:';
const SERVICE_CATALOG_INITIALIZED_KEY = 'sasso-salon-service-catalog-initialized-v1';
const PREWRITTEN_SERVICES_SEEDED_KEY = 'sasso-salon-prewritten-services-seeded-v1';
const SALON_MODULES_KEY = 'sasso-salon-active-modules-v1';
const SERVICE_BOOKING_REQUEST_PREFIX = 'sasso-salon-service-booking-request-v1:';
const SERVICE_BOOKING_DEDUPE_PREFIX = 'sasso-salon-service-booking-dedupe-v1:';
const SERVICE_BOOKING_APPOINTMENT_PREFIX = 'sasso-salon-service-booking-appointment-v1:';
const SERVICE_BOOKING_CLIENT_PREFIX = 'sasso-salon-service-booking-client-v1:';
const BOOKING_WRITE_LOCK_PREFIX = 'sasso-salon-booking-write-lock-v1:';
const INVENTORY_ITEM_PREFIX = 'sasso-salon-inventory-item-v1:';
const SALON_STYLIST_PREFIX = 'sasso-salon-stylist-v1:';
export const DEFAULT_SALON_MODULES = {
  inventory: true,
  retail: true,
};
const isRecord = (value) => Boolean(value)
  && typeof value === 'object'
  && !Array.isArray(value);

const RETAIL_PRODUCT_PREFIX = 'sasso-retail-product-v1:';
const INVENTORY_HISTORY_PREFIX = 'sasso-inventory-history-v1:';
const PROMOTION_PREFIX = 'sasso-promotion-v1:';
const COMMUNITY_EVENT_PREFIX = 'sasso-community-event-v1:';
const EVENT_SIGNUP_PREFIX = 'sasso-event-signup-v1:';
const readCollection = async (prefix, storage = kvs) => {
  const entries = [];
  let cursor;
  do {
    let query = storage.query()
      .where('key', WhereConditions.beginsWith(prefix))
      .limit(100);
    if (cursor) {
      query = query.cursor(cursor);
    }
    const page = await query.getMany();
    entries.push(...page.results.map((entry) => entry.value));
    cursor = page.nextCursor;
  } while (cursor);
  return entries;
};

const serviceCatalogKey = (serviceId) => `${SERVICE_CATALOG_PREFIX}${serviceId}`;
const serviceAssignmentKey = (serviceId, stylistId) => (
  `${SERVICE_ASSIGNMENT_PREFIX}${serviceId}:${createHash('sha256')
    .update(stylistId)
    .digest('hex')}`
);
const serviceBookingPreferenceKey = (stylistId) => (
  `${SERVICE_BOOKING_PREFERENCE_PREFIX}${createHash('sha256')
    .update(stylistId)
    .digest('hex')}`
);

export const getSalonServiceOfferingForStylist = async (
  serviceId,
  stylistId,
  storage = kvs
) => {
  if (typeof serviceId !== 'string' || !/^[A-Za-z0-9._-]{1,120}$/.test(serviceId)
    || typeof stylistId !== 'string' || !/^[A-Za-z0-9._-]{1,120}$/.test(stylistId)) {
    throw new Error('Choose a valid salon service and employee.');
  }
  await ensureServiceCatalogMigrated(storage);
  const service = await storage.get(serviceCatalogKey(serviceId));
  const assignment = await storage.get(serviceAssignmentKey(serviceId, stylistId));
  if (!service) {
    throw new Error('A selected collaboration service is no longer in the salon catalog.');
  }
  if (typeof service.price !== 'number' || !Number.isFinite(service.price)
    || !Number.isInteger(service.durationMinutes)
    || service.durationMinutes < 5 || service.durationMinutes > 1440) {
    throw new Error(`Set a valid price and duration for ${service.name} before using it in a collaboration.`);
  }
  return {
    id: service.id,
    name: service.name,
    price: service.price,
    durationMinutes: service.durationMinutes,
    stylistId: assignment.stylistId,
    stylistName: assignment ? assignment.stylistName : stylistId,
  };
};

const validateServiceCatalogEntry = (service) => {
  if (!isRecord(service)) {
    throw new Error('The service catalog contains an invalid entry.');
  }
  const id = typeof service.id === 'string' ? service.id.trim() : '';
  const name = typeof service.name === 'string' ? service.name.trim() : '';
  const price = Number(service.price);
  const durationMinutes = Number(service.durationMinutes);
  if (!/^[A-Za-z0-9._-]{1,120}$/.test(id)) {
    throw new Error('Each catalog service needs a valid ID.');
  }
  if (!name || name.length > 100) {
    throw new Error('Each catalog service needs a name of 1-100 characters.');
  }
  if (!Number.isFinite(price) || price < 0 || price > 100000) {
    throw new Error(`Enter a valid price for ${name}.`);
  }
  if (!Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 1440) {
    throw new Error(`Enter a valid duration for ${name}.`);
  }
  return {
    id,
    name,
    price,
    durationMinutes,
    ...(service.isPreset === true ? { isPreset: true } : {}),
  };
};

const validateLegacyServiceMenu = (services) => {
  if (!Array.isArray(services)) {
    throw new Error('The service catalog must be a list of services.');
  }
  const ids = new Set();
  return services.map((entry) => {
    const service = validateServiceCatalogEntry(entry);
    if (ids.has(service.id)) {
      throw new Error('Each catalog service must have a unique ID.');
    }
    ids.add(service.id);
    const stylistId = typeof entry.stylistId === 'string' ? entry.stylistId.trim() : '';
    const stylistName = typeof entry.stylistName === 'string' ? entry.stylistName.trim() : '';
    if (stylistId && (!/^[A-Za-z0-9._-]{1,120}$/.test(stylistId)
      || !stylistName || stylistName.length > 100)) {
      throw new Error(`Choose a valid stylist assignment for ${service.name}.`);
    }
    return { ...service, stylistId, stylistName };
  });
};

const ensureServiceCatalogMigrated = async (storage = kvs) => {
  if (await storage.get(SERVICE_CATALOG_INITIALIZED_KEY)) {
    return;
  }
  const legacyServices = await storage.get(SERVICE_MENU_KEY);
  if (!Array.isArray(legacyServices)) {
    return;
  }
  const migratedServices = validateLegacyServiceMenu(legacyServices);
  for (const legacyService of migratedServices) {
    const existingService = await storage.get(serviceCatalogKey(legacyService.id));
    if (!existingService) {
      const { id, name, price, durationMinutes } = legacyService;
      await storage.set(serviceCatalogKey(id), { id, name, price, durationMinutes });
    }
    if (legacyService.stylistId) {
      const key = serviceAssignmentKey(legacyService.id, legacyService.stylistId);
      if (!(await storage.get(key))) {
        await storage.set(key, {
          serviceId: legacyService.id,
          stylistId: legacyService.stylistId,
          stylistName: legacyService.stylistName,
        });
      }
    }
  }
  await storage.set(SERVICE_CATALOG_INITIALIZED_KEY, true);
};

export const ensurePrewrittenServicesInCatalog = async ({
  storage = kvs,
  listCollection = (prefix) => readCollection(prefix, storage),
} = {}) => {
  const serviceCatalog = await listCollection(SERVICE_CATALOG_PREFIX);
  const existingNames = new Map(
    serviceCatalog.map((service) => [
      service.name.trim().toLowerCase(),
      service,
    ])
  );

  const isValidPrice = (price) => Number.isFinite(price) && price >= 0;
  const isValidDuration = (duration) => Number.isInteger(duration) && duration > 0;

  for (const preset of PREWRITTEN_SALON_SERVICES) {
    const existingService = existingNames.get(preset.name.toLowerCase());

    if (existingService) {
      const isPreset = existingService.isPreset === true;
      const hasInvalidPrice = !isValidPrice(existingService.price);
      const hasInvalidDuration = !isValidDuration(existingService.durationMinutes);

      if (isPreset && (hasInvalidPrice || hasInvalidDuration)) {
        await storage.set(serviceCatalogKey(existingService.id), {
          ...existingService,
          price: hasInvalidPrice ? preset.price : existingService.price,
          durationMinutes: hasInvalidDuration ? preset.durationMinutes : existingService.durationMinutes,
        });
      }
    } else {
      await storage.set(serviceCatalogKey(preset.id), {
        ...preset,
        price: preset.price,
        durationMinutes: preset.durationMinutes,
        isPreset: true,
      });
      existingNames.set(preset.name.toLowerCase(), preset);
    }
  }

  await storage.set(PREWRITTEN_SERVICES_SEEDED_KEY, true);
};

const expandServiceMenu = (serviceCatalog, serviceAssignments) => (
  serviceCatalog.flatMap((service) => serviceAssignments
    .filter((assignment) => assignment.serviceId === service.id)
    .map((assignment) => ({
      ...service,
      stylistId: assignment.stylistId,
      stylistName: assignment.stylistName,
    })))
);

const validateBookingDateTime = (date, time) => {
  return isValidAppointmentDateTime(date, time);
};

const bookingKey = (requestId) => `${SERVICE_BOOKING_REQUEST_PREFIX}${requestId}`;
const bookingDedupeKey = (request) => (
  `${SERVICE_BOOKING_DEDUPE_PREFIX}${createHash('sha256')
    .update(JSON.stringify([
      request.email,
      request.collaborationId || request.serviceOfferingId,
      request.date,
      request.time,
    ]))
    .digest('hex')}`
);
const serviceAppointmentKey = (requestId) => `${SERVICE_BOOKING_APPOINTMENT_PREFIX}${requestId}`;
const manualAppointmentKey = (appointmentId) => (
  `${SERVICE_BOOKING_APPOINTMENT_PREFIX}manual:${appointmentId}`
);
const clientKey = (email) => (
  `${SERVICE_BOOKING_CLIENT_PREFIX}${createHash('sha256').update(email).digest('hex')}`
);

const assertCanManageMenu = (access) => {
  if (!isSalonManagementRole(access.role)) {
    throw new Error('Only the salon owner or a manager can manage the service catalog.');
  }
};

const persistSalonDashboardConfig = async (dashboardConfig) => {
  const validatedConfig = validateSalonDashboardConfig(dashboardConfig);
  await kvs.set(SALON_MODULES_KEY, {
    ...validatedConfig,
    inventory: validatedConfig.enabledSections.inventory,
    retail: validatedConfig.enabledSections.retail,
  });
  return validatedConfig;
};

export const getSalonServiceWorkspace = async (context) => {
  const access = await getSalonMemberAccess(context);
  await ensureServiceCatalogMigrated();
  await ensurePrewrittenServicesInCatalog();
  const directory = await getSalonCollaborationDirectory(context);
  const [serviceCatalog, serviceAssignments, savedBookingPreferences,
    catalogInitialized, storedDashboardConfig, allRequests, allAppointments, allClients, allInventoryItems, allRetailProducts, allInventoryHistory, allPromotions, allCommunityEvents, allEventSignups, allStylists] = await Promise.all([
    readCollection(SERVICE_CATALOG_PREFIX),
    readCollection(SERVICE_ASSIGNMENT_PREFIX),
    readCollection(SERVICE_BOOKING_PREFERENCE_PREFIX),
    kvs.get(SERVICE_CATALOG_INITIALIZED_KEY),
    kvs.get(SALON_MODULES_KEY),
    readCollection(SERVICE_BOOKING_REQUEST_PREFIX),
    readCollection(SERVICE_BOOKING_APPOINTMENT_PREFIX),
    readCollection(SERVICE_BOOKING_CLIENT_PREFIX),
    readCollection(INVENTORY_ITEM_PREFIX),
    readCollection(RETAIL_PRODUCT_PREFIX),
    readCollection(INVENTORY_HISTORY_PREFIX),
    readCollection(PROMOTION_PREFIX),
    readCollection(COMMUNITY_EVENT_PREFIX),
    readCollection(EVENT_SIGNUP_PREFIX),
    readCollection(SALON_STYLIST_PREFIX),
  ]);
  const stylistProfiles = directory.members.map((member) => ({
    stylistId: member.stylistId,
    stylistName: member.stylistName || member.displayName,
  }));
  if (directory.current.role === 'stylist' && directory.current.stylistId) {
    stylistProfiles.push({
      stylistId: directory.current.stylistId,
      stylistName: directory.current.stylistName || directory.current.displayName,
    });
  }
  const serviceBookingProfiles = buildSalonBookingProfiles({
    serviceCatalog,
    serviceAssignments,
    savedPreferences: savedBookingPreferences,
    stylistProfiles,
  });
  const dashboardConfig = normalizeSalonDashboardConfig(storedDashboardConfig);
  const workspace = projectSalonWorkspaceForRole({
    access,
    serviceCatalog,
    serviceAssignments,
    serviceBookingProfiles,
    hasSavedServiceMenu: Boolean(catalogInitialized || serviceCatalog.length),
    activeModules: {
      inventory: dashboardConfig.enabledSections.inventory,
      retail: dashboardConfig.enabledSections.retail,
    },
    dashboardConfig,
    bookingRequests: allRequests,
    appointments: allAppointments,
    clients: allClients,
    inventoryItems: allInventoryItems,
    retailProducts: allRetailProducts,
    inventoryHistory: allInventoryHistory,
    promotions: allPromotions,
    communityEvents: allCommunityEvents,
    eventSignups: allEventSignups,
  });
  return {
    ...workspace,
    promotions: access.role === 'receptionist' ? [] : allPromotions,
    stylists: allStylists,
  };
};

export const saveSalonStylist = async (
  context,
  payload,
  {
    storage = kvs,
    getAccess = getSalonMemberAccess,
  } = {}
) => {
  const access = await getAccess(context);
  if (!isSalonManagementRole(access.role)) {
    throw new Error('Only the salon owner or a manager can manage team profiles.');
  }
  if (!isRecord(payload)) {
    throw new Error('Team profile details are required.');
  }
  const name = typeof payload.name === 'string' ? payload.name.trim() : '';
  const role = typeof payload.role === 'string' ? payload.role.trim() : '';
  const bio = typeof payload.bio === 'string' ? payload.bio.trim() : '';
  if (!name || name.length > 70 || !role || role.length > 70 || !bio || bio.length > 240) {
    throw new Error('Enter a valid employee name, role or specialty, and short bio.');
  }
  if (payload.id !== undefined
    && (typeof payload.id !== 'string' || !/^[A-Za-z0-9._-]{1,120}$/.test(payload.id))) {
    throw new Error('A valid stylist ID is required.');
  }
  const stylist = {
    id: payload.id === undefined ? `salon-stylist-${randomUUID()}` : payload.id,
    name,
    role,
    bio,
  };
  await storage.set(`${SALON_STYLIST_PREFIX}${stylist.id}`, stylist);
  return stylist;
};

export const saveSalonStylistBookingPreferences = async (
  context,
  payload,
  {
    storage = kvs,
    getAccess = getSalonMemberAccess,
    listCollection = (prefix) => readCollection(prefix, storage),
  } = {}
) => {
  const access = await getAccess(context);
  const stylistId = payload && typeof payload.stylistId === 'string'
    ? payload.stylistId.trim()
    : '';
  const serviceIds = payload && payload.serviceIds;
  if (!/^[A-Za-z0-9._-]{1,120}$/.test(stylistId)
    || !Array.isArray(serviceIds)
    || serviceIds.some((serviceId) => (
      typeof serviceId !== 'string' || !/^[A-Za-z0-9._-]{1,120}$/.test(serviceId)
    ))
    || new Set(serviceIds).size !== serviceIds.length) {
    throw new Error('Choose a valid stylist profile and a list of salon services.');
  }
  if (access.role === 'stylist' && access.stylistId !== stylistId) {
    throw new Error('Stylists can only update their own booking profile.');
  }
  if (!isSalonManagementRole(access.role) && access.role !== 'stylist') {
    throw new Error('This account cannot update stylist booking preferences.');
  }

  await ensureServiceCatalogMigrated(storage);
  const serviceCatalog = await listCollection(SERVICE_CATALOG_PREFIX);
  const catalogIds = new Set(serviceCatalog.map((service) => service.id));
  if (serviceIds.some((serviceId) => !catalogIds.has(serviceId))) {
    throw new Error('Booking preferences can only include services in the salon catalog.');
  }
  const preferences = { stylistId, serviceIds };
  await storage.set(serviceBookingPreferenceKey(stylistId), preferences);
  return preferences;
};

export const saveSalonActiveModules = async (context, payload) => {
  const access = await getSalonMemberAccess(context);
  if (!isSalonManagementRole(access.role)) {
    throw new Error('Only the salon owner or a manager can configure active modules.');
  }
  if (!isRecord(payload)
    || typeof payload.inventory !== 'boolean'
    || typeof payload.retail !== 'boolean') {
    throw new Error('Choose whether Inventory and Retail should be active.');
  }
  const dashboardConfig = normalizeSalonDashboardConfig(
    await kvs.get(SALON_MODULES_KEY)
  );
  dashboardConfig.enabledSections.inventory = payload.inventory;
  dashboardConfig.enabledSections.retail = payload.retail;
  await persistSalonDashboardConfig(dashboardConfig);
  return {
    inventory: payload.inventory,
    retail: payload.retail,
  };
};

export const saveSalonDashboardConfig = async (context, payload) => {
  const access = await getSalonMemberAccess(context);
  if (!isSalonManagementRole(access.role)) {
    throw new Error('Only the salon owner or a manager can configure the salon dashboard.');
  }
  const dashboardConfig = validateSalonDashboardConfig(payload);
  return persistSalonDashboardConfig(dashboardConfig);
};

export const saveSalonServiceMenu = async (context, payload) => {
  const access = await getSalonMemberAccess(context);
  assertCanManageMenu(access);
  const services = validateLegacyServiceMenu(payload && payload.services);
  await ensureServiceCatalogMigrated();
  for (const service of services) {
    const { stylistId, stylistName, ...catalogService } = service;
    await kvs.set(serviceCatalogKey(service.id), catalogService);
    if (stylistId) {
      await kvs.set(serviceAssignmentKey(service.id, stylistId), {
        serviceId: service.id,
        stylistId,
        stylistName,
      });
    }
  }
  await kvs.set(SERVICE_CATALOG_INITIALIZED_KEY, true);
  const [serviceCatalog, serviceAssignments] = await Promise.all([
    readCollection(SERVICE_CATALOG_PREFIX),
    readCollection(SERVICE_ASSIGNMENT_PREFIX),
  ]);
  return {
    serviceCatalog,
    serviceAssignments,
    serviceMenu: expandServiceMenu(serviceCatalog, serviceAssignments),
    savedAt: new Date().toISOString(),
  };
};

export const saveSalonServiceCatalog = async (
  context,
  payload,
  { storage = kvs, getAccess = getSalonMemberAccess } = {}
) => {
  const access = await getAccess(context);
  assertCanManageMenu(access);
  const service = validateServiceCatalogEntry(payload && payload.service);
  await ensureServiceCatalogMigrated(storage);
  await storage.set(serviceCatalogKey(service.id), service);
  await storage.set(SERVICE_CATALOG_INITIALIZED_KEY, true);
  return { service, savedAt: new Date().toISOString() };
};

export const setSalonServiceAssignment = async (
  context,
  payload,
  { storage = kvs, getAccess = getSalonMemberAccess } = {}
) => {
  const access = await getAccess(context);
  assertCanManageMenu(access);
  const serviceId = payload && typeof payload.serviceId === 'string'
    ? payload.serviceId.trim()
    : '';
  const stylistId = payload && typeof payload.stylistId === 'string'
    ? payload.stylistId.trim()
    : '';
  const stylistName = payload && typeof payload.stylistName === 'string'
    ? payload.stylistName.trim()
    : '';
  if (!payload || !/^[A-Za-z0-9._-]{1,120}$/.test(serviceId)
    || !/^[A-Za-z0-9._-]{1,120}$/.test(stylistId)
    || !stylistName || stylistName.length > 100
    || typeof payload.assigned !== 'boolean') {
    throw new Error('Choose a valid service and stylist assignment.');
  }
  await ensureServiceCatalogMigrated(storage);
  const service = await storage.get(serviceCatalogKey(serviceId));
  if (!service) {
    throw new Error('That service is no longer in the salon catalog.');
  }
  if (typeof service.price !== 'number' || !Number.isFinite(service.price)
    || !Number.isInteger(service.durationMinutes)
    || service.durationMinutes < 5 || service.durationMinutes > 1440) {
    throw new Error('Set a valid price and duration before assigning this service.');
  }
  const assignment = {
    serviceId,
    stylistId,
    stylistName,
  };
  if (payload.assigned) {
    await storage.set(serviceAssignmentKey(serviceId, stylistId), assignment);
  } else {
    await storage.delete(serviceAssignmentKey(serviceId, stylistId));
  }
  await storage.set(SERVICE_CATALOG_INITIALIZED_KEY, true);
  return { assignment: payload.assigned ? assignment : null };
};

export const setSalonServiceAssignments = async (
  context,
  payload,
  {
    storage = kvs,
    getAccess = getSalonMemberAccess,
    listCollection = (prefix) => readCollection(prefix, storage),
  } = {}
) => {
  const access = await getAccess(context);
  assertCanManageMenu(access);
  const serviceId = payload && typeof payload.serviceId === 'string'
    ? payload.serviceId.trim()
    : '';
  if (!payload || !/^[A-Za-z0-9._-]{1,120}$/.test(serviceId)
    || !Array.isArray(payload.assignments)) {
    throw new Error('Choose a valid catalog service and employee assignments.');
  }
  await ensureServiceCatalogMigrated(storage);
  const service = await storage.get(serviceCatalogKey(serviceId));
  if (!service) {
    throw new Error('That service is no longer in the salon catalog.');
  }
  if (typeof service.price !== 'number' || !Number.isFinite(service.price)
    || !Number.isInteger(service.durationMinutes)
    || service.durationMinutes < 5 || service.durationMinutes > 1440) {
    throw new Error('Set a valid price and duration before assigning this service.');
  }
  const assignmentIds = new Set();
  const assignments = payload.assignments.map((entry) => {
    const stylistId = entry && typeof entry.stylistId === 'string'
      ? entry.stylistId.trim()
      : '';
    const stylistName = entry && typeof entry.stylistName === 'string'
      ? entry.stylistName.trim()
      : '';
    if (!/^[A-Za-z0-9._-]{1,120}$/.test(stylistId)
      || !stylistName || stylistName.length > 100 || assignmentIds.has(stylistId)) {
      throw new Error('Each employee assignment must have a unique valid ID and name.');
    }
    assignmentIds.add(stylistId);
    return { serviceId, stylistId, stylistName };
  });
  const existingAssignments = (await listCollection(SERVICE_ASSIGNMENT_PREFIX))
    .filter((assignment) => assignment.serviceId === serviceId);
  const transaction = storage.transact();
  let operationCount = 0;
  existingAssignments
    .filter((assignment) => !assignmentIds.has(assignment.stylistId))
    .forEach((assignment) => {
      transaction.delete(serviceAssignmentKey(serviceId, assignment.stylistId));
      operationCount += 1;
    });
  assignments.forEach((assignment) => {
    transaction.set(
      serviceAssignmentKey(serviceId, assignment.stylistId),
      assignment
    );
    operationCount += 1;
  });
  if (operationCount) {
    await transaction.execute();
  }
  await storage.set(SERVICE_CATALOG_INITIALIZED_KEY, true);
  return { assignments };
};

export const removeSalonServiceFromCatalog = async (
  context,
  payload,
  {
    storage = kvs,
    getAccess = getSalonMemberAccess,
    listCollection = (prefix) => readCollection(prefix, storage),
  } = {}
) => {
  const access = await getAccess(context);
  assertCanManageMenu(access);
  const serviceId = payload && typeof payload.serviceId === 'string'
    ? payload.serviceId.trim()
    : '';
  if (!/^[A-Za-z0-9._-]{1,120}$/.test(serviceId)) {
    throw new Error('Choose a valid catalog service to remove.');
  }
  await ensureServiceCatalogMigrated(storage);
  const service = await storage.get(serviceCatalogKey(serviceId));
  if (!service) {
    throw new Error('That service is no longer in the salon catalog.');
  }
  if (typeof service.price !== 'number' || !Number.isFinite(service.price)
    || !Number.isInteger(service.durationMinutes)
    || service.durationMinutes < 5 || service.durationMinutes > 1440) {
    throw new Error('Set a valid price and duration before assigning this service.');
  }
  const assignments = await listCollection(SERVICE_ASSIGNMENT_PREFIX);
  const transaction = storage.transact().delete(serviceCatalogKey(serviceId));
  assignments
    .filter((assignment) => assignment.serviceId === serviceId)
    .forEach((assignment) => transaction.delete(
      serviceAssignmentKey(serviceId, assignment.stylistId)
    ));
  await transaction.execute();
  return { removed: true };
};

export const createSalonBookingHandlers = ({
  storage = kvs,
  getAccess = getSalonMemberAccess,
  getCollaborationDirectory = getSalonCollaborationDirectory,
  listCollection = (prefix) => readCollection(prefix, storage),
  now = () => new Date(),
} = {}) => {
  const withBookingWriteLock = async (stylistIds, date, operation) => {
    const uniqueStylistIds = Array.from(new Set(
      (Array.isArray(stylistIds) ? stylistIds : [stylistIds])
        .filter((stylistId) => typeof stylistId === 'string' && stylistId)
    )).sort();
    const locks = [];
    try {
      for (const stylistId of uniqueStylistIds) {
        const key = `${BOOKING_WRITE_LOCK_PREFIX}${createHash('sha256')
          .update(`${stylistId}:${date}`)
          .digest('hex')}`;
        const token = randomUUID();
        try {
          await storage.set(key, { token }, {
            ttl: { value: 30, unit: 'SECONDS' },
            keyPolicy: 'FAIL_IF_EXISTS',
          });
        } catch (error) {
          if (await storage.get(key)) {
            throw new Error('Another booking for this employee and date is being saved. Try again shortly.');
          }
          throw error;
        }
        locks.push({ key, token });
      }
    } catch (error) {
      for (const lock of locks) {
        try {
          const storedLock = await storage.get(lock.key);
          if (storedLock && storedLock.token === lock.token) {
            await storage.delete(lock.key);
          }
        } catch (cleanupError) {
          console.error('Could not release the salon booking write lock; it will expire automatically.', cleanupError);
        }
      }
      throw error;
    }
    try {
      return await operation();
    } finally {
      for (const lock of locks) {
        try {
          const storedLock = await storage.get(lock.key);
          if (storedLock && storedLock.token === lock.token) {
            await storage.delete(lock.key);
          }
        } catch (error) {
          console.error('Could not release the salon booking write lock; it will expire automatically.', error);
        }
      }
    }
  };

  const getEffectiveStylistBookingPreferences = async (stylistId, serviceCatalog) => {
    const savedPreferences = await storage.get(serviceBookingPreferenceKey(stylistId));
    if (savedPreferences && Array.isArray(savedPreferences.serviceIds)) {
      return savedPreferences.serviceIds;
    }
    const legacyAssignments = (await listCollection(SERVICE_ASSIGNMENT_PREFIX))
      .filter((assignment) => assignment.stylistId === stylistId)
      .map((assignment) => assignment.serviceId);
    return legacyAssignments.length
      ? legacyAssignments
      : serviceCatalog.map((service) => service.id);
  };

  const createSalonServiceBooking = async (context, payload) => {
    const access = await getAccess(context);
    if (!isRecord(payload)) {
      throw new Error('Booking details are missing.');
    }
    const name = typeof payload.name === 'string' ? payload.name.trim() : '';
    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
    const phone = typeof payload.phone === 'string' ? payload.phone.trim() : '';
    const note = typeof payload.note === 'string' ? payload.note.trim() : '';
    const serviceOfferingId = typeof payload.serviceOfferingId === 'string'
      ? payload.serviceOfferingId.trim()
      : '';
    const stylistId = typeof payload.stylistId === 'string' ? payload.stylistId.trim() : '';
    const stylistName = typeof payload.stylistName === 'string'
      ? payload.stylistName.trim()
      : '';
    const date = typeof payload.date === 'string' ? payload.date : '';
    const time = typeof payload.time === 'string' ? payload.time : '';
    const serviceAddOnId = typeof payload.serviceAddOnId === 'string'
      ? payload.serviceAddOnId.trim()
      : '';
    if (!name || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || email.length > 254 || phone.length > 50 || note.length > 500
      || !/^[A-Za-z0-9._-]{1,120}$/.test(stylistId)
      || stylistName.length > 100
      || !validateBookingDateTime(date, time)) {
      throw new Error('Check the client details and preferred date and time, then try again.');
    }
    await ensureServiceCatalogMigrated(storage);
    const serviceCatalog = await listCollection(SERVICE_CATALOG_PREFIX);
    if (!serviceCatalog.length) {
      throw new Error('The salon service menu has not been saved yet. Ask the owner or a manager to set it up.');
    }
    const service = serviceCatalog.find((item) => item.id === serviceOfferingId);
    if (!service) {
      throw new Error('That service is no longer available. Refresh the menu and choose again.');
    }
    if (typeof service.price !== 'number' || !Number.isFinite(service.price)
      || !Number.isInteger(service.durationMinutes)
      || service.durationMinutes < 5 || service.durationMinutes > 1440) {
      throw new Error('That service needs a valid price and duration before client booking is available.');
    }
    const bookingServiceIds = await getEffectiveStylistBookingPreferences(
      stylistId,
      serviceCatalog
    );
    if (!bookingServiceIds.includes(service.id)) {
      throw new Error('That service is not advertised for client booking on this stylist profile.');
    }
    if (!canAccessStylistWork(access, stylistId)) {
      throw new Error('This account cannot request a service with the selected employee.');
    }
    const serviceAddOn = serviceAddOnId
      ? sampleBookingAddOns.find((addOn) => addOn.id === serviceAddOnId)
      : null;
    if (serviceAddOnId && !serviceAddOn) {
      throw new Error('That service add-on is no longer available. Refresh the booking form and try again.');
    }

    return withBookingWriteLock(stylistId, date, async () => {
      const previousRequests = await listCollection(SERVICE_BOOKING_REQUEST_PREFIX);
      const alreadyPending = previousRequests.some((request) => (
        request.status === 'Pending confirmation'
        && request.email === email
        && request.serviceOfferingId === service.id
        && request.date === date
        && request.time === time
      ));
      if (alreadyPending) {
        throw new Error('A request for this service, date, and time is already awaiting confirmation.');
      }
      const existingAppointments = await listCollection(SERVICE_BOOKING_APPOINTMENT_PREFIX);
      if (hasAppointmentOverlap([...existingAppointments, ...previousRequests], {
        date,
        time,
        durationMinutes: service.durationMinutes,
        stylistId,
      })) {
        throw new Error('This employee already has an appointment or pending booking request during that time. Choose another date or time.');
      }

      const request = {
        id: `service-request-${randomUUID()}`,
        requestSource: 'service-menu',
        name,
        email,
        phone,
        date,
        time,
        serviceOfferingId: service.id,
        service: service.name,
        servicePrice: service.price,
        durationMinutes: service.durationMinutes,
        stylistId,
        stylistName: stylistName || stylistId,
        serviceAddOn: serviceAddOn
          ? { id: serviceAddOnId, name: serviceAddOn.name, price: serviceAddOn.price }
          : null,
        note,
        promotionId: null,
        promotionTitle: 'Service menu booking',
        retailItems: [],
        fulfillmentMethod: '',
        retailPaymentStatus: '',
        status: 'Pending confirmation',
        requestedAt: now().toISOString(),
      };
      const dedupeKey = bookingDedupeKey(request);
      const previousDedupe = await storage.get(dedupeKey);
      if (previousDedupe
        && previousDedupe.status !== 'Declined'
        && previousDedupe.status !== 'Cancelled') {
        throw new Error('A request for this service, date, and time already exists for this client.');
      }
      await storage.transact()
        .set(dedupeKey, { requestId: request.id, status: request.status })
        .set(bookingKey(request.id), request)
        .execute();
      return request;
    });
  };

  const createSalonCollaborationBooking = async (context, payload) => {
    const access = await getAccess(context);
    if (!isRecord(payload)) {
      throw new Error('Collaboration booking details are missing.');
    }
    const collaborationId = typeof payload.collaborationId === 'string'
      ? payload.collaborationId.trim()
      : '';
    const name = typeof payload.name === 'string' ? payload.name.trim() : '';
    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
    const phone = typeof payload.phone === 'string' ? payload.phone.trim() : '';
    const note = typeof payload.note === 'string' ? payload.note.trim() : '';
    const date = typeof payload.date === 'string' ? payload.date : '';
    const time = typeof payload.time === 'string' ? payload.time : '';
    if (!/^[A-Za-z0-9._-]{1,160}$/.test(collaborationId)
      || !name || name.length > 100
      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || email.length > 254 || phone.length > 50 || note.length > 500
      || !validateBookingDateTime(date, time)) {
      throw new Error('Check the collaboration booking details and preferred date and time, then try again.');
    }

    const offer = await storage.get(salonCollaborationOfferKey(collaborationId));
    if (!offer || offer.status !== 'active' || offer.expiresAt < date) {
      throw new Error('That collaboration offer is no longer available.');
    }
    const directory = await getCollaborationDirectory(context);
    const activeMembers = new Map(directory.members.map((member) => (
      [member.accountId, member.stylistId]
    )));
    if (!Array.isArray(offer.participants)
      || !offer.participants.every((participant) => (
        activeMembers.get(participant.accountId) === participant.stylistId
      ))) {
      throw new Error('A collaboration partner is no longer authorized in this salon.');
    }
    if (!Array.isArray(offer.serviceParts) || offer.serviceParts.length < 2) {
      throw new Error('This collaboration offer does not have two valid services.');
    }
    const serviceParts = [];
    for (const part of offer.serviceParts) {
      const currentService = await getSalonServiceOfferingForStylist(
        part.id,
        part.stylistId,
        storage
      );
      if (currentService.name !== part.name
        || currentService.price !== part.price
        || currentService.durationMinutes !== part.durationMinutes) {
        throw new Error('A collaboration service changed after the offer was accepted. Ask the partners to renew the offer before booking.');
      }
      serviceParts.push(currentService);
    }
    const stylistIds = Array.from(new Set(serviceParts.map((part) => part.stylistId)));
    if (stylistIds.length < 2) {
      throw new Error('This collaboration offer no longer has two assigned professionals.');
    }
    const service = serviceParts.map((part) => part.name).join(' + ');
    const servicePrice = serviceParts.reduce((total, part) => total + part.price, 0);
    const durationMinutes = serviceParts.reduce(
      (total, part) => total + part.durationMinutes,
      0
    );
    if (offer.totalPrice !== servicePrice || offer.durationMinutes !== durationMinutes) {
      throw new Error('Collaboration service pricing changed. Ask the partners to renew the offer before booking.');
    }
    if (durationMinutes > 1440) {
      throw new Error('The combined collaboration services cannot exceed 24 hours.');
    }
    const stylistNames = Array.from(new Set(serviceParts.map((part) => part.stylistName)));
    const primaryStylistId = stylistIds[0];
    return withBookingWriteLock(stylistIds, date, async () => {
      const [previousRequests, existingAppointments] = await Promise.all([
        listCollection(SERVICE_BOOKING_REQUEST_PREFIX),
        listCollection(SERVICE_BOOKING_APPOINTMENT_PREFIX),
      ]);
      if (previousRequests.some((request) => (
        request.status === 'Pending confirmation'
        && request.email === email
        && request.collaborationId === collaborationId
        && request.date === date
        && request.time === time
      ))) {
        throw new Error('A request for this collaboration, date, and time is already awaiting confirmation.');
      }
      const request = {
        id: `collaboration-booking-${randomUUID()}`,
        requestSource: 'collaboration',
        collaborationId,
        collaborationVisibility: offer.visibility,
        name,
        email,
        phone,
        date,
        time,
        serviceOfferingId: serviceParts[0].id,
        serviceOfferingIds: serviceParts.map((part) => part.id),
        service,
        services: serviceParts,
        servicePrice,
        durationMinutes,
        stylistId: primaryStylistId,
        stylistIds,
        stylistName: stylistNames.join(' + '),
        stylistNames,
        note,
        serviceAddOn: null,
        promotionId: null,
        promotionTitle: offer.title,
        retailItems: [],
        fulfillmentMethod: '',
        retailPaymentStatus: '',
        status: 'Pending confirmation',
        requestedAt: now().toISOString(),
      };
      if (hasAppointmentOverlap([...existingAppointments, ...previousRequests], request)) {
        throw new Error('One of the collaboration partners already has an appointment or pending booking request during that time. Choose another date or time.');
      }
      const dedupeKey = bookingDedupeKey(request);
      const previousDedupe = await storage.get(dedupeKey);
      if (previousDedupe
        && previousDedupe.status !== 'Declined'
        && previousDedupe.status !== 'Cancelled') {
        throw new Error('A request for this collaboration, date, and time already exists for this client.');
      }
      await storage.transact()
        .set(dedupeKey, { requestId: request.id, status: request.status })
        .set(bookingKey(request.id), request)
        .execute();
      return request;
    });
  };

  const respondToSalonServiceBooking = async (context, payload) => {
    const requestId = payload && typeof payload.requestId === 'string'
      ? payload.requestId.trim()
      : '';
    const response = payload && payload.response;
    if (!/^[A-Za-z0-9._-]{1,160}$/.test(requestId)
      || (response !== 'Confirmed' && response !== 'Declined')) {
      throw new Error('Choose a pending booking request and a valid response.');
    }
    const firstRequest = await storage.get(bookingKey(requestId));
    if (!firstRequest) {
      throw new Error('This booking request has already been handled or is no longer available.');
    }
    const access = await getAccess(context);
    if (!canAccessStylistWork(access, firstRequest.stylistIds || firstRequest.stylistId)) {
      throw new Error('This account cannot respond to a booking assigned to that employee.');
    }
    const requestedPricing = isRecord(payload.appointmentPricing)
      ? payload.appointmentPricing
      : null;
    const pricingMode = requestedPricing && requestedPricing.mode === 'custom'
      ? 'custom'
      : 'salon';
    const priceUndetermined = pricingMode === 'custom'
      && requestedPricing.priceUndetermined === true;
    const customPrice = pricingMode === 'custom' && !priceUndetermined
      ? Number(requestedPricing.customPrice)
      : null;
    if (pricingMode === 'custom'
      && !['owner', 'manager', 'stylist'].includes(access.role)) {
      throw new Error('Only an owner, manager, or stylist can set an appointment price.');
    }
    if (pricingMode === 'custom' && !priceUndetermined
      && (!Number.isFinite(customPrice) || customPrice < 0 || customPrice > 100000)) {
      throw new Error('Enter a valid custom appointment price or mark the price as undetermined.');
    }

    return withBookingWriteLock(
      firstRequest.stylistIds || firstRequest.stylistId,
      firstRequest.date,
      async () => {
      const request = await storage.get(bookingKey(requestId));
      if (!request || request.status !== 'Pending confirmation') {
        throw new Error('This booking request has already been handled or is no longer available.');
      }
      const updatedAt = now().toISOString();
      const dedupeKey = bookingDedupeKey(request);
      if (response === 'Declined') {
        const updatedRequest = { ...request, status: 'Declined', respondedAt: updatedAt };
        await storage.transact()
          .set(dedupeKey, { requestId, status: 'Declined' })
          .set(bookingKey(requestId), updatedRequest)
          .execute();
        return { request: updatedRequest, appointment: null, client: null };
      }

      if (!validateBookingDateTime(request.date, request.time)
        || !Number.isInteger(request.durationMinutes)
        || request.durationMinutes < 5
        || request.durationMinutes > 1440) {
        throw new Error('This booking request has invalid date, time, or duration details.');
      }
      const [existingAppointments, existingRequests] = await Promise.all([
        listCollection(SERVICE_BOOKING_APPOINTMENT_PREFIX),
        listCollection(SERVICE_BOOKING_REQUEST_PREFIX),
      ]);
      if (hasAppointmentOverlap([
        ...existingAppointments,
        ...existingRequests.filter((item) => item.id !== requestId),
      ], request)) {
        throw new Error('This time now overlaps another appointment or pending booking request for that employee. Decline the request or contact the client to choose another time.');
      }

      const normalizedEmail = request.email.toLowerCase();
      const existingClient = await storage.get(clientKey(normalizedEmail));
      const client = existingClient || {
        id: `service-client-${createHash('sha256').update(normalizedEmail).digest('hex').slice(0, 24)}`,
        name: request.name,
        initials: request.name
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part.charAt(0).toUpperCase())
          .join(''),
        email: normalizedEmail,
        phone: request.phone,
        birthday: '',
        clientSince: now().toLocaleDateString(undefined, {
          month: 'long',
          year: 'numeric',
        }),
        lastVisit: 'No visits yet',
        preference: '',
        history: [],
        serviceBookingClient: true,
      };
      const defaultServicePrice = Number.isFinite(request.servicePrice)
        ? request.servicePrice
        : null;
      const finalServicePrice = pricingMode === 'custom'
        ? (priceUndetermined ? null : customPrice)
        : defaultServicePrice;
      const appointmentPricing = {
        mode: pricingMode,
        undetermined: pricingMode === 'custom' && priceUndetermined,
        customPrice: pricingMode === 'custom' && !priceUndetermined
          ? finalServicePrice
          : null,
        defaultServicePrice,
      };
      const appointment = {
        id: `service-appointment-${request.id}`,
        serviceBookingRequestId: request.id,
        clientId: client.id,
        date: request.date,
        time: request.time,
        service: request.service,
        servicePrice: finalServicePrice,
        appointmentPricing,
        ...(Array.isArray(request.services) ? { services: request.services } : {}),
        ...(request.collaborationId ? { collaborationId: request.collaborationId } : {}),
        serviceAddOn: request.serviceAddOn,
        durationMinutes: request.durationMinutes,
        status: 'Confirmed',
        notes: `${request.collaborationId
          ? `Collaboration booking: ${request.promotionTitle}.${finalServicePrice === null
            ? ' Price is to be confirmed.'
            : ` Price: $${finalServicePrice.toFixed(2)}.`}`
          : `Service menu booking.${finalServicePrice === null
            ? ' Price is to be confirmed.'
            : ` Price: $${finalServicePrice.toFixed(2)}.`}${request.note ? ` ${request.note}` : ''}`}`,
        stylistId: request.stylistId,
        ...(Array.isArray(request.stylistIds) ? { stylistIds: request.stylistIds } : {}),
        stylistName: request.stylistName,
        ...(Array.isArray(request.stylistNames) ? { stylistNames: request.stylistNames } : {}),
        promotionId: null,
        promotionTitle: request.promotionTitle,
        redemptionEmail: normalizedEmail,
        retailItems: [],
        tracksInventory: false,
        formulaItems: [],
      };
      const updatedRequest = {
        ...request,
        servicePrice: finalServicePrice,
        appointmentPricing,
        status: 'Confirmed',
        respondedAt: updatedAt,
      };

      await storage.transact()
        .set(serviceAppointmentKey(request.id), appointment)
        .set(clientKey(normalizedEmail), client)
        .set(bookingKey(requestId), updatedRequest)
        .set(dedupeKey, { requestId, status: 'Confirmed' })
        .execute();
      return { request: updatedRequest, appointment, client };
      }
    );
  };

  const createSalonAppointment = async (context, payload) => {
    const access = await getAccess(context);
    if (!isRecord(payload) || !isRecord(payload.client)) {
      throw new Error('Appointment and client details are required.');
    }
    const date = typeof payload.date === 'string' ? payload.date : '';
    const time = typeof payload.time === 'string' ? payload.time : '';
    const stylistId = typeof payload.stylistId === 'string' ? payload.stylistId.trim() : '';
    const requestedStylistName = typeof payload.stylistName === 'string'
      ? payload.stylistName.trim()
      : '';
    const rawServiceIds = Array.isArray(payload.serviceOfferingIds)
      ? payload.serviceOfferingIds
      : [payload.serviceOfferingId].filter(Boolean);
    const serviceOfferingIds = rawServiceIds.map((serviceId) => (
      typeof serviceId === 'string' ? serviceId.trim() : ''
    ));
    const uniqueServiceOfferingIds = Array.from(new Set(serviceOfferingIds));
    const customService = payload.customService === null || payload.customService === undefined
      ? null
      : payload.customService;
    const durationMinutes = Number(payload.durationMinutes);
    const serviceAddOnId = typeof payload.serviceAddOnId === 'string'
      ? payload.serviceAddOnId.trim()
      : '';
    const appointmentPricingMode = payload.appointmentPricingMode === 'custom'
      ? 'custom'
      : 'salon';
    const priceUndetermined = appointmentPricingMode === 'custom'
      && payload.priceUndetermined === true;
    const customAppointmentPrice = appointmentPricingMode === 'custom'
      && !priceUndetermined
      ? Number(payload.customAppointmentPrice)
      : null;
    if (appointmentPricingMode === 'custom'
      && !['owner', 'manager', 'stylist'].includes(access.role)) {
      throw new Error('Only an owner, manager, or stylist can set an appointment price.');
    }
    if (appointmentPricingMode === 'custom' && !priceUndetermined
      && (!Number.isFinite(customAppointmentPrice)
        || customAppointmentPrice < 0
        || customAppointmentPrice > 100000)) {
      throw new Error('Enter a valid custom appointment price or mark the price as undetermined.');
    }
    const clientName = typeof payload.client.name === 'string' ? payload.client.name.trim() : '';
    const requestedClientId = typeof payload.client.id === 'string'
      ? payload.client.id.trim()
      : '';
    const clientEmail = typeof payload.client.email === 'string'
      ? payload.client.email.trim().toLowerCase()
      : '';
    const clientPhone = typeof payload.client.phone === 'string' ? payload.client.phone.trim() : '';
    if (!validateBookingDateTime(date, time)
      || !stylistId
      || serviceOfferingIds.some((serviceId) => !/^[A-Za-z0-9._-]{1,120}$/.test(serviceId))
      || serviceOfferingIds.length !== uniqueServiceOfferingIds.length
      || !Number.isInteger(durationMinutes)
      || durationMinutes < 5
      || durationMinutes > 1440
      || !clientName
      || clientName.length > 100
      || (requestedClientId && !/^[A-Za-z0-9._-]{1,160}$/.test(requestedClientId))
      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail)
      || clientEmail.length > 254
      || clientPhone.length > 50
      || requestedStylistName.length > 100) {
      throw new Error('Check the client, employee, service, date, time, and duration, then try again.');
    }
    if (customService !== null && !isRecord(customService)) {
      throw new Error('Enter valid Other / Custom Service details.');
    }
    await ensureServiceCatalogMigrated(storage);
    const serviceCatalog = await listCollection(SERVICE_CATALOG_PREFIX);
    const selectedServices = [];
    let assignedStylistName = '';
    for (const serviceId of uniqueServiceOfferingIds) {
      const service = serviceCatalog.find((item) => item.id === serviceId);
      if (!service) {
        throw new Error('Choose active services from the salon catalog.');
      }
      if (typeof service.price !== 'number' || !Number.isFinite(service.price)
        || !Number.isInteger(service.durationMinutes)
        || service.durationMinutes < 5 || service.durationMinutes > 1440) {
        throw new Error(`Set a valid price and duration for ${service.name} before creating an appointment.`);
      }
      selectedServices.push({
        id: service.id,
        name: service.name,
        price: service.price,
        durationMinutes: service.durationMinutes,
      });
    }
    assignedStylistName = requestedStylistName || stylistId;
    let customServiceDetails = null;
    if (customService) {
      const name = typeof customService.name === 'string' ? customService.name.trim() : '';
      const price = Number(customService.price);
      const customDurationMinutes = Number(customService.durationMinutes);
      if (!name || name.length > 100 || !Number.isFinite(price) || price < 0 || price > 100000
        || !Number.isInteger(customDurationMinutes)
        || customDurationMinutes < 5
        || customDurationMinutes > 1440) {
        throw new Error('Enter a custom service name, valid price, and duration between 5 minutes and 24 hours.');
      }
      customServiceDetails = {
        id: null,
        name,
        price,
        durationMinutes: customDurationMinutes,
        isCustom: true,
      };
    }
    if (!selectedServices.length && !customServiceDetails) {
      throw new Error('Choose at least one catalog service or enter an Other / Custom Service.');
    }
    const minimumDurationMinutes = selectedServices.reduce(
      (total, service) => total + service.durationMinutes,
      customServiceDetails ? customServiceDetails.durationMinutes : 0
    );
    if (durationMinutes < minimumDurationMinutes) {
      throw new Error('The appointment duration cannot be shorter than its selected services.');
    }
    if (!canAccessStylistWork(access, stylistId)) {
      throw new Error('This account cannot create appointments for that employee.');
    }
    const serviceAddOn = serviceAddOnId
      ? sampleBookingAddOns.find((addOn) => addOn.id === serviceAddOnId)
      : null;
    if (serviceAddOnId && !serviceAddOn) {
      throw new Error('That service add-on is no longer available. Refresh the appointment form and try again.');
    }

    return withBookingWriteLock(stylistId, date, async () => {
      const [existingAppointments, existingRequests] = await Promise.all([
        listCollection(SERVICE_BOOKING_APPOINTMENT_PREFIX),
        listCollection(SERVICE_BOOKING_REQUEST_PREFIX),
      ]);
      if (hasAppointmentOverlap([...existingAppointments, ...existingRequests], {
        date,
        time,
        durationMinutes,
        stylistId,
      })) {
        const forceOverride = payload.forceOverride === true;
        if (!forceOverride) {
          throw new Error('This employee already has an appointment or pending booking request during that time.');
        }
      }

      const normalizedEmail = clientEmail;
      const existingClient = await storage.get(clientKey(normalizedEmail));
      const conflictingClient = requestedClientId
        ? (await listCollection(SERVICE_BOOKING_CLIENT_PREFIX)).find((item) => (
          item.id === requestedClientId
          && (typeof item.email === 'string' ? item.email.toLowerCase() : '') !== normalizedEmail
        ))
        : null;
      if (conflictingClient) {
        throw new Error('That client profile is linked to a different email address. Refresh the client list and try again.');
      }
      const client = existingClient || {
        id: requestedClientId
          || `salon-client-${createHash('sha256').update(normalizedEmail).digest('hex').slice(0, 24)}`,
        name: clientName,
        initials: clientName
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part.charAt(0).toUpperCase())
          .join(''),
        email: normalizedEmail,
        phone: clientPhone,
        birthday: typeof payload.client.birthday === 'string'
          ? payload.client.birthday.slice(0, 10)
          : '',
        clientSince: now().toLocaleDateString(undefined, {
          month: 'long',
          year: 'numeric',
        }),
        lastVisit: 'No visits yet',
        preference: typeof payload.client.preference === 'string'
          ? payload.client.preference.slice(0, 500)
          : '',
        history: [],
        serviceBookingClient: true,
      };
      const appointmentServices = customServiceDetails
        ? [...selectedServices, customServiceDetails]
        : selectedServices;
      const defaultServicePrice = appointmentServices.reduce(
        (total, service) => total + service.price,
        0
      );
      const finalServicePrice = appointmentPricingMode === 'custom'
        ? (priceUndetermined ? null : customAppointmentPrice)
        : defaultServicePrice;
      const appointmentPricing = {
        mode: appointmentPricingMode,
        undetermined: appointmentPricingMode === 'custom' && priceUndetermined,
        customPrice: appointmentPricingMode === 'custom' && !priceUndetermined
          ? finalServicePrice
          : null,
        defaultServicePrice,
      };
      const appointment = {
        id: `manual-appointment-${randomUUID()}`,
        clientId: client.id,
        date,
        time,
        service: appointmentServices.map((service) => service.name).join(' + '),
        services: appointmentServices,
        serviceOfferingIds: uniqueServiceOfferingIds,
        servicePrice: finalServicePrice,
        appointmentPricing,
        durationMinutes,
        status: 'Scheduled',
        notes: 'Manually scheduled in Sasso Pro.',
        stylistId,
        stylistName: assignedStylistName || requestedStylistName,
        serviceAddOn: serviceAddOn
          ? { id: serviceAddOn.id, name: serviceAddOn.name, price: serviceAddOn.price }
          : null,
        tracksInventory: false,
        formulaItems: [],
      };

      await storage.transact()
        .set(manualAppointmentKey(appointment.id), appointment)
        .set(clientKey(normalizedEmail), client)
        .execute();
      return { appointment, client };
    });
  };

  const cancelSalonAppointment = async (context, payload) => {
    const appointmentId = payload && typeof payload.appointmentId === 'string'
      ? payload.appointmentId.trim()
      : '';
    if (!/^[A-Za-z0-9._-]{1,200}$/.test(appointmentId)) {
      throw new Error('Choose an appointment to cancel.');
    }
    const firstAppointment = (await listCollection(SERVICE_BOOKING_APPOINTMENT_PREFIX))
      .find((item) => item.id === appointmentId);
    if (!firstAppointment) {
      throw new Error('This appointment is no longer available.');
    }
    const access = await getAccess(context);
    if (!canAccessStylistWork(
      access,
      firstAppointment.stylistIds || firstAppointment.stylistId
    )) {
      throw new Error('This account cannot cancel an appointment assigned to that employee.');
    }

    return withBookingWriteLock(
      firstAppointment.stylistIds || firstAppointment.stylistId,
      firstAppointment.date,
      async () => {
      const appointment = (await listCollection(SERVICE_BOOKING_APPOINTMENT_PREFIX))
        .find((item) => item.id === appointmentId);
      if (!appointment) {
        throw new Error('This appointment is no longer available.');
      }
      if (appointment.status === 'Completed') {
        throw new Error('A completed appointment cannot be cancelled.');
      }
      if (appointment.status === 'Cancelled') {
        return {
          appointment,
          request: appointment.serviceBookingRequestId
            ? await storage.get(bookingKey(appointment.serviceBookingRequestId)) || null
            : null,
        };
      }

      const cancelledAt = now().toISOString();
      const cancelledAppointment = {
        ...appointment,
        status: 'Cancelled',
        cancelledAt,
      };
      const appointmentStorageKey = appointment.serviceBookingRequestId
        ? serviceAppointmentKey(appointment.serviceBookingRequestId)
        : manualAppointmentKey(appointment.id);
      const transaction = storage.transact().set(
        appointmentStorageKey,
        cancelledAppointment
      );
      let updatedRequest = null;
      if (appointment.serviceBookingRequestId) {
        const request = await storage.get(bookingKey(appointment.serviceBookingRequestId));
        if (request) {
          updatedRequest = {
            ...request,
            status: 'Cancelled',
            respondedAt: cancelledAt,
          };
          transaction
            .set(bookingKey(appointment.serviceBookingRequestId), updatedRequest)
            .set(bookingDedupeKey(request), {
              requestId: request.id,
              status: 'Cancelled',
              }
            );
        }
      }
      await transaction.execute();
      return { appointment: cancelledAppointment, request: updatedRequest };
    });
  };

  const getSalonCancellationDetails = async (context, appointmentId) => {
    const access = await getAccess(context);
    if (typeof appointmentId !== 'string' || !appointmentId.trim()) {
      throw new Error('Choose a cancelled appointment.');
    }
    const [appointments, clients] = await Promise.all([
      listCollection(SERVICE_BOOKING_APPOINTMENT_PREFIX),
      listCollection(SERVICE_BOOKING_CLIENT_PREFIX),
    ]);
    const appointment = appointments.find((item) => item.id === appointmentId);
    if (!appointment || appointment.status !== 'Cancelled') {
      throw new Error('Only a saved, cancelled appointment can be sent a notice.');
    }
    if (!canAccessStylistWork(
      access,
      appointment.stylistIds || appointment.stylistId
    )) {
      throw new Error('This account cannot send a notice for an appointment assigned to that employee.');
    }
    const client = clients.find((item) => item.id === appointment.clientId) || null;
    return { appointment, client };
  };

  return {
    createSalonServiceBooking,
    createSalonCollaborationBooking,
    respondToSalonServiceBooking,
    createSalonAppointment,
    cancelSalonAppointment,
    getSalonCancellationDetails,
  };
};

const salonBookingHandlers = createSalonBookingHandlers();
export const createSalonServiceBooking = (...args) => (
  salonBookingHandlers.createSalonServiceBooking(...args)
);
export const createSalonCollaborationBooking = (...args) => (
  salonBookingHandlers.createSalonCollaborationBooking(...args)
);
export const respondToSalonServiceBooking = (...args) => (
  salonBookingHandlers.respondToSalonServiceBooking(...args)
);
export const createSalonAppointment = (...args) => (
  salonBookingHandlers.createSalonAppointment(...args)
);
export const cancelSalonAppointment = (...args) => (
  salonBookingHandlers.cancelSalonAppointment(...args)
);

export const getSalonCancellationDetails = async (context, appointmentId) => {
  const access = await getSalonMemberAccess(context);
  if (typeof appointmentId !== 'string' || !appointmentId.trim()) {
    throw new Error('Choose a cancelled appointment.');
  }
  const [appointments, clients] = await Promise.all([
    readCollection(SERVICE_BOOKING_APPOINTMENT_PREFIX),
    readCollection(SERVICE_BOOKING_CLIENT_PREFIX),
  ]);
  const appointment = appointments.find((item) => item.id === appointmentId);
  if (!appointment || appointment.status !== 'Cancelled') {
    throw new Error('Only a saved, cancelled appointment can be sent a notice.');
  }
  if (!canAccessStylistWork(
    access,
    appointment.stylistIds || appointment.stylistId
  )) {
    throw new Error('This account cannot send a notice for an appointment assigned to that employee.');
  }
  const client = clients.find((item) => item.id === appointment.clientId) || null;
  return { appointment, client };
};

const validateClientSave = (name, email) => {
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  const trimmedEmail = typeof email === 'string' ? email.toLowerCase().trim() : '';

  if (!trimmedName || trimmedName.length > 100) {
    throw new Error('Enter a client name of 1-100 characters.');
  }
  if (!trimmedEmail || !/^[a-z0-9._%-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(trimmedEmail)) {
    throw new Error('Enter a valid client email address.');
  }
  return { name: trimmedName, email: trimmedEmail };
};

export const saveNewSalonClient = async (
  context,
  payload,
  {
    storage = kvs,
    getAccess = getSalonMemberAccess,
    listCollection = (prefix) => readCollection(prefix, storage),
  } = {}
) => {
  const access = await getAccess(context);
  if (!isSalonManagementRole(access.role)) {
    throw new Error('Only the salon owner or a manager can create client records.');
  }
  if (!isRecord(payload)) {
    throw new Error('Client details are required.');
  }

  const { name, email } = validateClientSave(payload.name, payload.email);

  const normalizedEmail = email.toLowerCase();
  const existingWithEmail = await storage.get(clientKey(normalizedEmail));
  if (existingWithEmail) {
    throw new Error('A client with that email address already exists.');
  }

  const clientPhone = typeof payload.phone === 'string' ? payload.phone.trim() : '';
  const clientBirthday = typeof payload.birthday === 'string' ? payload.birthday.slice(0, 10) : '';
  const clientPreference = typeof payload.preference === 'string' ? payload.preference.trim().slice(0, 500) : '';

  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

  const newClient = {
    id: `salon-client-${createHash('sha256').update(normalizedEmail).digest('hex').slice(0, 24)}`,
    name,
    initials,
    email: normalizedEmail,
    phone: clientPhone,
    birthday: clientBirthday,
    clientSince: new Date().toLocaleDateString(undefined, {
      month: 'long',
      year: 'numeric',
    }),
    lastVisit: 'No visits yet',
    preference: clientPreference,
    history: [],
  };

  await storage.set(clientKey(normalizedEmail), newClient);
  return newClient;
};

export const updateSalonClient = async (
  context,
  payload,
  {
    storage = kvs,
    getAccess = getSalonMemberAccess,
    listCollection = (prefix) => readCollection(prefix, storage),
  } = {}
) => {
  const access = await getAccess(context);
  if (!isSalonManagementRole(access.role)) {
    throw new Error('Only the salon owner or a manager can edit client records.');
  }
  if (!isRecord(payload)) {
    throw new Error('Client details are required.');
  }

  const clientId = typeof payload.clientId === 'string' ? payload.clientId.trim() : '';
  if (!clientId) {
    throw new Error('A valid client ID is required.');
  }

  const { name, email } = validateClientSave(payload.name, payload.email);
  const normalizedEmail = email.toLowerCase();

  const allClients = await listCollection(SERVICE_BOOKING_CLIENT_PREFIX);
  const existingClient = allClients.find((c) => c.id === clientId);
  if (!existingClient) {
    throw new Error('This client no longer exists.');
  }

  if (normalizedEmail !== existingClient.email) {
    const conflictingClient = allClients.find((c) => c.email === normalizedEmail && c.id !== clientId);
    if (conflictingClient) {
      throw new Error('A client with that email address already exists.');
    }
    const oldKey = clientKey(existingClient.email);
    const newKey = clientKey(normalizedEmail);
    const temp = await storage.get(oldKey);
    if (temp) {
      await storage.delete(oldKey);
    }

    const clientPhone = typeof payload.phone === 'string' ? payload.phone.trim() : '';
    const clientBirthday = typeof payload.birthday === 'string' ? payload.birthday.slice(0, 10) : '';
    const clientPreference = typeof payload.preference === 'string' ? payload.preference.trim().slice(0, 500) : '';

    const initials = name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('');

    const updatedClient = {
      ...existingClient,
      name,
      email: normalizedEmail,
      phone: clientPhone,
      birthday: clientBirthday,
      preference: clientPreference,
      initials,
    };

    await storage.set(newKey, updatedClient);
    return updatedClient;
  }

  const clientPhone = typeof payload.phone === 'string' ? payload.phone.trim() : '';
  const clientBirthday = typeof payload.birthday === 'string' ? payload.birthday.slice(0, 10) : '';
  const clientPreference = typeof payload.preference === 'string' ? payload.preference.trim().slice(0, 500) : '';

  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

  const updatedClient = {
    ...existingClient,
    name,
    email: normalizedEmail,
    phone: clientPhone,
    birthday: clientBirthday,
    preference: clientPreference,
    initials,
  };

  await storage.set(clientKey(normalizedEmail), updatedClient);
  return updatedClient;
};

const inventoryItemKey = (itemId) => `${INVENTORY_ITEM_PREFIX}${itemId}`;

const validateInventoryItem = (item) => {
  if (!isRecord(item)) {
    throw new Error('Inventory item details are required.');
  }

  const product = typeof item.product === 'string' ? item.product.trim() : '';
  const packageSize = Number(item.packageSize);
  const unopenedPackages = Number(item.unopenedPackages);
  const openedRemainder = Number(item.openedRemainder);
  const reorderAt = Number(item.reorderAt);

  if (!product || product.length > 200) {
    throw new Error('Enter a product name of 1-200 characters.');
  }
  if (!Number.isFinite(packageSize) || packageSize <= 0) {
    throw new Error('Enter a valid package size greater than 0.');
  }
  if (!Number.isInteger(unopenedPackages) || unopenedPackages < 0) {
    throw new Error('Unopened packages must be a whole number of 0 or more.');
  }
  if (!Number.isFinite(openedRemainder) || openedRemainder < 0 || openedRemainder >= packageSize) {
    throw new Error('Opened amount must be between 0 and the package size.');
  }
  if (!Number.isInteger(reorderAt) || reorderAt < 0) {
    throw new Error('Reorder threshold must be a whole number of 0 or more.');
  }

  return {
    brandLine: typeof item.brandLine === 'string' ? item.brandLine.trim().slice(0, 100) : '',
    product,
    category: ['Color', 'Developer', 'Styling', 'Other'].includes(item.category) ? item.category : 'Other',
    packageType: ['tube', 'bottle', 'jar', 'box', 'item'].includes(item.packageType) ? item.packageType : 'tube',
    packageSize,
    packageUnit: ['g', 'ml', 'oz', 'each'].includes(item.packageUnit) ? item.packageUnit : 'g',
    unopenedPackages,
    openedRemainder,
    reorderAt,
  };
};

export const saveInventoryItem = async (
  context,
  payload,
  {
    storage = kvs,
    getAccess = getSalonMemberAccess,
  } = {}
) => {
  const access = await getAccess(context);
  if (!isSalonManagementRole(access.role)) {
    throw new Error('Only the salon owner or a manager can manage inventory.');
  }
  if (!isRecord(payload)) {
    throw new Error('Inventory item details are required.');
  }

  const validatedItem = validateInventoryItem(payload);
  const itemId = payload.id || `salon-inventory-${randomUUID()}`;

  const newItem = {
    id: itemId,
    ...validatedItem,
    createdAt: payload.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await storage.set(inventoryItemKey(itemId), newItem);
  return newItem;
};

export const updateInventoryItemQuantity = async (
  context,
  payload,
  {
    storage = kvs,
    getAccess = getSalonMemberAccess,
  } = {}
) => {
  const access = await getAccess(context);
  if (!isSalonManagementRole(access.role)) {
    throw new Error('Only the salon owner or a manager can manage inventory.');
  }
  if (!isRecord(payload)) {
    throw new Error('Item ID and quantity are required.');
  }

  const itemId = typeof payload.itemId === 'string' ? payload.itemId.trim() : '';
  if (!itemId) {
    throw new Error('A valid item ID is required.');
  }

  const item = await storage.get(inventoryItemKey(itemId));
  if (!item) {
    throw new Error('This inventory item no longer exists.');
  }

  const newUnopenedPackages = Number(payload.unopenedPackages);
  if (!Number.isInteger(newUnopenedPackages) || newUnopenedPackages < 0) {
    throw new Error('Unopened packages must be a whole number of 0 or more.');
  }

  const updatedItem = {
    ...item,
    unopenedPackages: newUnopenedPackages,
    updatedAt: new Date().toISOString(),
  };

  await storage.set(inventoryItemKey(itemId), updatedItem);
  return updatedItem;
};

export const deleteInventoryItem = async (
  context,
  payload,
  {
    storage = kvs,
    getAccess = getSalonMemberAccess,
  } = {}
) => {
  const access = await getAccess(context);
  if (!isSalonManagementRole(access.role)) {
    throw new Error('Only the salon owner or a manager can manage inventory.');
  }

  const itemId = typeof payload === 'string' && payload.trim() ? payload.trim() : '';
  if (!itemId) {
    throw new Error('A valid item ID is required.');
  }

  await storage.delete(inventoryItemKey(itemId));
  return { deleted: true, itemId };
};


export const SALON_MEMBER_ROLES = ['manager', 'stylist', 'receptionist'];

export const isSalonManagementRole = (role) => role === 'owner' || role === 'manager';

export const canManageSalonBookings = (role) => (
  isSalonManagementRole(role) || role === 'receptionist'
);

export const canAccessStylistWork = (access, stylistIds) => {
  if (canManageSalonBookings(access.role)) {
    return true;
  }
  const assignedStylistIds = Array.isArray(stylistIds) ? stylistIds : [stylistIds];
  return access.role === 'stylist'
    && assignedStylistIds.includes(access.stylistId);
};

export const projectSalonWorkspaceForRole = ({
  access,
  serviceMenu,
  serviceCatalog,
  serviceAssignments,
  serviceBookingProfiles,
  hasSavedServiceMenu,
  activeModules,
  dashboardConfig,
  bookingRequests,
  appointments: allAppointments,
  clients: allClients,
  inventoryItems: allInventoryItems,
  retailProducts: allRetailProducts = [],
  inventoryHistory: allInventoryHistory = [],
  promotions: allPromotions = [],
  communityEvents: allCommunityEvents = [],
  eventSignups: allEventSignups = [],
}) => {
  const isManager = isSalonManagementRole(access.role);
  const isReceptionist = access.role === 'receptionist';
  const legacyServices = Array.isArray(serviceMenu) ? serviceMenu : [];
  const catalog = Array.isArray(serviceCatalog)
    ? serviceCatalog
    : Array.from(new Map(legacyServices.map((service) => [service.id, {
      id: service.id,
      name: service.name,
      price: service.price,
      durationMinutes: service.durationMinutes,
    }])).values());
  const assignments = Array.isArray(serviceAssignments)
    ? serviceAssignments
    : legacyServices
      .filter((service) => service.stylistId)
      .map((service) => ({
        serviceId: service.id,
        stylistId: service.stylistId,
        stylistName: service.stylistName,
      }));
  const visibleAssignments = access.role === 'stylist'
    ? assignments.filter((assignment) => assignment.stylistId === access.stylistId)
    : assignments;
  const visibleCatalog = catalog;
  const expandedServiceMenu = visibleCatalog.flatMap((service) => visibleAssignments
    .filter((assignment) => assignment.serviceId === service.id)
    .map((assignment) => ({
      ...service,
      stylistId: assignment.stylistId,
      stylistName: assignment.stylistName,
    })));
  const assignedRequests = canManageSalonBookings(access.role)
    ? bookingRequests
    : bookingRequests.filter((request) => canAccessStylistWork(
      access,
      request.stylistIds || request.stylistId
    ));
  const assignedAppointments = canManageSalonBookings(access.role)
    ? allAppointments
    : allAppointments.filter((appointment) => canAccessStylistWork(
      access,
      appointment.stylistIds || appointment.stylistId
    ));
  const visibleClientIds = new Set(assignedAppointments.map((appointment) => appointment.clientId));
  const clients = isManager
    ? allClients
    : allClients
      .filter((client) => visibleClientIds.has(client.id))
      .map((client) => (isReceptionist ? {
        id: client.id,
        name: client.name,
        initials: client.initials,
        email: client.email,
        phone: client.phone,
      } : client));
  const receptionistRequests = isReceptionist
    ? assignedRequests.map((request) => ({
      id: request.id,
      name: request.name,
      email: request.email,
      phone: request.phone,
      date: request.date,
      time: request.time,
      serviceOfferingId: request.serviceOfferingId,
      service: request.service,
      durationMinutes: request.durationMinutes,
      stylistId: request.stylistId,
      stylistName: request.stylistName,
      serviceAddOn: request.serviceAddOn
        ? { id: request.serviceAddOn.id, name: request.serviceAddOn.name }
        : null,
      status: request.status,
      requestedAt: request.requestedAt,
    }))
    : assignedRequests;
  const receptionistAppointments = isReceptionist
    ? assignedAppointments.map((appointment) => ({
      id: appointment.id,
      serviceBookingRequestId: appointment.serviceBookingRequestId,
      clientId: appointment.clientId,
      date: appointment.date,
      time: appointment.time,
      service: appointment.service,
      durationMinutes: appointment.durationMinutes,
      status: appointment.status,
      cancelledAt: appointment.cancelledAt,
      stylistId: appointment.stylistId,
      stylistName: appointment.stylistName,
    }))
    : assignedAppointments;

  return {
    hasSavedServiceMenu: typeof hasSavedServiceMenu === 'boolean'
      ? hasSavedServiceMenu
      : Array.isArray(serviceMenu),
    serviceCatalog: visibleCatalog,
    serviceAssignments: visibleAssignments,
    serviceMenu: expandedServiceMenu,
    serviceBookingProfiles: Array.isArray(serviceBookingProfiles)
      ? serviceBookingProfiles
      : [],
    activeModules: isReceptionist
      ? { inventory: false, retail: false }
      : activeModules,
    dashboardConfig,
    bookingRequests: receptionistRequests,
    appointments: receptionistAppointments,
    clients,
    inventoryItems: isReceptionist
      ? []
      : (Array.isArray(allInventoryItems) ? allInventoryItems : []),
    retailProducts: isReceptionist ? [] : allRetailProducts,
    inventoryHistory: isManager ? allInventoryHistory : [],
    communityEvents: allCommunityEvents,
    role: access.role,
    stylistId: access.stylistId,
  };
};


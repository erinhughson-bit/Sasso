export const buildSalonBookingProfiles = ({
  serviceCatalog = [],
  serviceAssignments = [],
  savedPreferences = [],
  stylistProfiles = [],
}) => {
  const catalogIds = serviceCatalog.map((service) => service.id);
  const catalogIdSet = new Set(catalogIds);
  const savedByStylistId = new Map(
    savedPreferences
      .filter((preference) => preference && typeof preference.stylistId === 'string')
      .map((preference) => [preference.stylistId, preference])
  );
  const legacyIdsByStylistId = new Map();
  const namesByStylistId = new Map();
  const profilesByStylistId = new Map();

  stylistProfiles.forEach((profile) => {
    if (profile && typeof profile.stylistId === 'string' && profile.stylistId) {
      profilesByStylistId.set(profile.stylistId, {
        stylistId: profile.stylistId,
        stylistName: profile.stylistName || profile.name || profile.stylistId,
      });
    }
  });

  serviceAssignments.forEach((assignment) => {
    if (!assignment || typeof assignment.stylistId !== 'string' || !assignment.stylistId) {
      return;
    }
    const assignedServiceIds = legacyIdsByStylistId.get(assignment.stylistId) || [];
    assignedServiceIds.push(assignment.serviceId);
    legacyIdsByStylistId.set(assignment.stylistId, assignedServiceIds);
    if (assignment.stylistName) {
      namesByStylistId.set(assignment.stylistId, assignment.stylistName);
    }
    if (!profilesByStylistId.has(assignment.stylistId)) {
      profilesByStylistId.set(assignment.stylistId, {
        stylistId: assignment.stylistId,
        stylistName: assignment.stylistName || assignment.stylistId,
      });
    }
  });

  savedPreferences.forEach((preference) => {
    if (preference && typeof preference.stylistId === 'string' && preference.stylistId
      && !profilesByStylistId.has(preference.stylistId)) {
      profilesByStylistId.set(preference.stylistId, {
        stylistId: preference.stylistId,
        stylistName: namesByStylistId.get(preference.stylistId) || preference.stylistId,
      });
    }
  });

  return Array.from(profilesByStylistId.values()).map((profile) => {
    const savedPreference = savedByStylistId.get(profile.stylistId);
    const legacyServiceIds = legacyIdsByStylistId.get(profile.stylistId) || [];
    const serviceIds = savedPreference && Array.isArray(savedPreference.serviceIds)
      ? savedPreference.serviceIds
      : legacyServiceIds.length
        ? legacyServiceIds
        : catalogIds;
    return {
      ...profile,
      serviceIds: Array.from(new Set(serviceIds.filter((serviceId) => (
        catalogIdSet.has(serviceId)
      )))),
      hasSavedPreferences: Boolean(savedPreference),
    };
  });
};

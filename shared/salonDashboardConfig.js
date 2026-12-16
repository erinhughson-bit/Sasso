export const SALON_DASHBOARD_SECTION_IDS = [
  'clients',
  'community',
  'promotions',
  'inventory',
  'retail',
  'education',
];

const isRecord = (value) => Boolean(value)
  && typeof value === 'object'
  && !Array.isArray(value);

export const createDefaultSalonDashboardConfig = () => ({
  enabledSections: Object.fromEntries(
    SALON_DASHBOARD_SECTION_IDS.map((sectionId) => [sectionId, true])
  ),
  sectionOrder: [...SALON_DASHBOARD_SECTION_IDS],
});

export const normalizeSalonDashboardConfig = (value) => {
  const config = createDefaultSalonDashboardConfig();
  if (!isRecord(value)) {
    return config;
  }

  if (isRecord(value.enabledSections)) {
    SALON_DASHBOARD_SECTION_IDS.forEach((sectionId) => {
      if (typeof value.enabledSections[sectionId] === 'boolean') {
        config.enabledSections[sectionId] = value.enabledSections[sectionId];
      }
    });
  } else {
    ['inventory', 'retail'].forEach((sectionId) => {
      if (typeof value[sectionId] === 'boolean') {
        config.enabledSections[sectionId] = value[sectionId];
      }
    });
  }

  if (Array.isArray(value.sectionOrder)) {
    const seen = new Set();
    config.sectionOrder = [];
    value.sectionOrder.forEach((sectionId) => {
      if (SALON_DASHBOARD_SECTION_IDS.includes(sectionId) && !seen.has(sectionId)) {
        seen.add(sectionId);
        config.sectionOrder.push(sectionId);
      }
    });
    SALON_DASHBOARD_SECTION_IDS.forEach((sectionId) => {
      if (!seen.has(sectionId)) {
        config.sectionOrder.push(sectionId);
      }
    });
  }

  return config;
};

export const setSalonDashboardSectionEnabled = (value, sectionId, enabled) => {
  if (!SALON_DASHBOARD_SECTION_IDS.includes(sectionId)) {
    throw new Error('Choose a valid dashboard section.');
  }
  if (typeof enabled !== 'boolean') {
    throw new Error('Choose whether the dashboard section should be enabled.');
  }

  const config = normalizeSalonDashboardConfig(value);
  return {
    ...config,
    enabledSections: {
      ...config.enabledSections,
      [sectionId]: enabled,
    },
  };
};

export const getEnabledSalonDashboardSectionIds = (value) => {
  const config = normalizeSalonDashboardConfig(value);
  return config.sectionOrder.filter((sectionId) => config.enabledSections[sectionId]);
};

export const validateSalonDashboardConfig = (value) => {
  if (!isRecord(value)
    || !isRecord(value.enabledSections)
    || !Array.isArray(value.sectionOrder)
    || value.sectionOrder.length !== SALON_DASHBOARD_SECTION_IDS.length) {
    throw new Error('Provide an enabled state and order for every dashboard section.');
  }

  const sectionKeys = Object.keys(value.enabledSections);
  if (sectionKeys.length !== SALON_DASHBOARD_SECTION_IDS.length
    || SALON_DASHBOARD_SECTION_IDS.some((sectionId) => (
      typeof value.enabledSections[sectionId] !== 'boolean'
    ))) {
    throw new Error('Choose whether each dashboard section should be enabled.');
  }

  const uniqueOrder = new Set(value.sectionOrder);
  if (uniqueOrder.size !== SALON_DASHBOARD_SECTION_IDS.length
    || SALON_DASHBOARD_SECTION_IDS.some((sectionId) => !uniqueOrder.has(sectionId))) {
    throw new Error('Arrange each dashboard section exactly once.');
  }

  return {
    enabledSections: Object.fromEntries(
      SALON_DASHBOARD_SECTION_IDS.map((sectionId) => [
        sectionId,
        value.enabledSections[sectionId],
      ])
    ),
    sectionOrder: [...value.sectionOrder],
  };
};

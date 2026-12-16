const invokeForge = async (resolver, payload) => {
  const { invoke } = await import('@forge/bridge');
  return invoke(resolver, payload);
};

export const saveSalonRecord = async (collection, record, mode) => {
  if (mode !== 'forge') return record;

  return invokeForge('saveSalonFeatureRecord', {
    collection,
    record,
  });
};

export const saveEducationLibrary = async (library, mode) => {
  if (mode !== 'forge') return library;

  return invokeForge('saveEducationLibrary', { library });
};

export const loadEducationLibrary = async (mode) => {
  if (mode !== 'forge') return {};

  return invokeForge('getEducationLibrary');
};

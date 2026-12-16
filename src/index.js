import {
  saveSalonFeatureRecord,
  saveEducationLibrary,
  getEducationLibrary,
} from './salonFeaturePersistence.js';
import Resolver from '@forge/resolver';
import {
  getCommunicationSettings,
  saveCommunicationSettings,
  sendAppointmentCancellation,
} from './communications.js';
import {
  claimSalonOwner,
  getSalonOperations,
  getUserPreferences,
  grantSalonAccess,
  revokeSalonAccess,
  saveUserPreferences,
} from './salonAccess.js';
import {
  createSalonCollaborationRequest,
  getSalonCollaborationWorkspace,
  markSalonCollaborationNotificationRead,
  respondToSalonCollaborationRequest,
} from './salonCollaborations.js';
import {
  cancelSalonAppointment,
  createSalonAppointment,
  createSalonCollaborationBooking,
  createSalonServiceBooking,
  getSalonServiceWorkspace,
  respondToSalonServiceBooking,
  removeSalonServiceFromCatalog,
  saveSalonActiveModules,
  saveSalonDashboardConfig,
  saveSalonServiceCatalog,
  saveSalonServiceMenu,
  saveSalonStylist,
  saveSalonStylistBookingPreferences,
  setSalonServiceAssignment,
  setSalonServiceAssignments,
  saveNewSalonClient,
  updateSalonClient,
  saveInventoryItem,
  updateInventoryItemQuantity,
  deleteInventoryItem,
} from './salonWorkspace.js';

const resolver = new Resolver();

resolver.define('getText', (req) => {
  return 'Hello, world!';
});

resolver.define('getSalonOperations', ({ context }) => getSalonOperations(context));
resolver.define('claimSalonOwner', ({ context }) => claimSalonOwner(context));
resolver.define('grantSalonAccess', ({ context, payload }) => (
  grantSalonAccess(context, payload)
));
resolver.define('revokeSalonAccess', ({ context, payload }) => (
  revokeSalonAccess(context, payload)
));
resolver.define('getUserPreferences', ({ context }) => getUserPreferences(context));
resolver.define('saveUserPreferences', ({ context, payload }) => (
  saveUserPreferences(context, payload)
));
resolver.define('getSalonServiceWorkspace', ({ context }) => (
  getSalonServiceWorkspace(context)
));
resolver.define('getSalonCollaborationWorkspace', ({ context }) => (
  getSalonCollaborationWorkspace(context)
));
resolver.define('createSalonCollaborationRequest', ({ context, payload }) => (
  createSalonCollaborationRequest(context, payload)
));
resolver.define('respondToSalonCollaborationRequest', ({ context, payload }) => (
  respondToSalonCollaborationRequest(context, payload)
));
resolver.define('markSalonCollaborationNotificationRead', ({ context, payload }) => (
  markSalonCollaborationNotificationRead(context, payload)
));
resolver.define('saveSalonServiceMenu', ({ context, payload }) => (
  saveSalonServiceMenu(context, payload)
));
resolver.define('saveSalonServiceCatalog', ({ context, payload }) => (
  saveSalonServiceCatalog(context, payload)
));
resolver.define('saveSalonStylistBookingPreferences', ({ context, payload }) => (
  saveSalonStylistBookingPreferences(context, payload)
));
resolver.define('saveSalonStylist', ({ context, payload }) => (
  saveSalonStylist(context, payload)
));
resolver.define('setSalonServiceAssignment', ({ context, payload }) => (
  setSalonServiceAssignment(context, payload)
));
resolver.define('setSalonServiceAssignments', ({ context, payload }) => (
  setSalonServiceAssignments(context, payload)
));
resolver.define('removeSalonServiceFromCatalog', ({ context, payload }) => (
  removeSalonServiceFromCatalog(context, payload)
));
resolver.define('saveSalonActiveModules', ({ context, payload }) => (
  saveSalonActiveModules(context, payload)
));
resolver.define('saveSalonDashboardConfig', ({ context, payload }) => (
  saveSalonDashboardConfig(context, payload)
));
resolver.define('createSalonServiceBooking', ({ context, payload }) => (
  createSalonServiceBooking(context, payload)
));
resolver.define('createSalonCollaborationBooking', ({ context, payload }) => (
  createSalonCollaborationBooking(context, payload)
));
resolver.define('createSalonAppointment', ({ context, payload }) => (
  createSalonAppointment(context, payload)
));
resolver.define('respondToSalonServiceBooking', ({ context, payload }) => (
  respondToSalonServiceBooking(context, payload)
));
resolver.define('cancelSalonAppointment', ({ context, payload }) => (
  cancelSalonAppointment(context, payload)
));
resolver.define('getCommunicationSettings', ({ context }) => (
  getCommunicationSettings(context)
));
resolver.define('saveCommunicationSettings', ({ context, payload }) => (
  saveCommunicationSettings(context, payload)
));
resolver.define('sendAppointmentCancellation', ({ context, payload }) => (
  sendAppointmentCancellation(context, payload)
));
resolver.define('saveNewSalonClient', ({ context, payload }) => (
  saveNewSalonClient(context, payload)
));
resolver.define('updateSalonClient', ({ context, payload }) => (
  updateSalonClient(context, payload)
));
resolver.define('saveInventoryItem', ({ context, payload }) => (
  saveInventoryItem(context, payload)
));
resolver.define('updateInventoryItemQuantity', ({ context, payload }) => (
  updateInventoryItemQuantity(context, payload)
));
resolver.define('deleteInventoryItem', ({ context, payload }) => (
  deleteInventoryItem(context, payload)
));

resolver.define('saveSalonFeatureRecord', ({ context, payload }) => (
  saveSalonFeatureRecord(context, payload)
));
resolver.define('saveEducationLibrary', ({ context, payload }) => (
  saveEducationLibrary(context, payload)
));
resolver.define('getEducationLibrary', ({ context }) => (
  getEducationLibrary(context)
));
export const handler = resolver.getDefinitions();

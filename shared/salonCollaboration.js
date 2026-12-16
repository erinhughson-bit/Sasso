export const SALON_COLLABORATION_REQUEST_PREFIX = 'sasso-salon-collaboration-request-v1:';
export const SALON_COLLABORATION_OFFER_PREFIX = 'sasso-salon-collaboration-offer-v1:';
export const SALON_COLLABORATION_NOTIFICATION_PREFIX = 'sasso-salon-collaboration-notification-v1:';

export const salonCollaborationRequestKey = (requestId) => (
  `${SALON_COLLABORATION_REQUEST_PREFIX}${requestId}`
);

export const salonCollaborationOfferKey = (offerId) => (
  `${SALON_COLLABORATION_OFFER_PREFIX}${offerId}`
);

export const salonCollaborationNotificationPrefix = (accountId) => (
  `${SALON_COLLABORATION_NOTIFICATION_PREFIX}${accountId}:`
);

import { createHash, randomUUID } from 'node:crypto';
import { kvs, WhereConditions } from '@forge/kvs';
import { getSalonCollaborationDirectory, getSalonMemberAccess } from './salonAccess.js';
import { getSalonServiceOfferingForStylist } from './salonWorkspace.js';
import { isValidAppointmentDateTime } from '../shared/bookingSchedule.js';
import {
  SALON_COLLABORATION_OFFER_PREFIX,
  SALON_COLLABORATION_REQUEST_PREFIX,
  salonCollaborationNotificationPrefix,
  salonCollaborationOfferKey,
  salonCollaborationRequestKey,
} from '../shared/salonCollaboration.js';

const isRecord = (value) => Boolean(value)
  && typeof value === 'object'
  && !Array.isArray(value);

const COLLABORATION_WRITE_LOCK_PREFIX = 'sasso-salon-collaboration-write-lock-v1:';

const accountNotificationsPrefix = (accountId) => (
  salonCollaborationNotificationPrefix(
    createHash('sha256').update(accountId).digest('hex')
  )
);

const notificationKey = (accountId, notificationId) => (
  `${accountNotificationsPrefix(accountId)}${notificationId}`
);

const readCollection = async (prefix, storage) => {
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

const createNotification = (accountId, title, detail, now) => ({
  id: `collaboration-notification-${randomUUID()}`,
  accountId,
  type: 'collaboration',
  title,
  detail,
  createdAt: now().toISOString(),
  isRead: false,
});

const validateText = (value, label, maxLength) => {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > maxLength) {
    throw new Error(`Enter ${label} using 1-${maxLength} characters.`);
  }
  return text;
};

const validateFutureDate = (value, now) => {
  const date = typeof value === 'string' ? value.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)
    || !isValidAppointmentDateTime(date, '00:00')
    || date <= now().toISOString().slice(0, 10)) {
    throw new Error('Choose a collaboration end date in the future.');
  }
  return date;
};

export const createSalonCollaborationHandlers = ({
  storage = kvs,
  getAccess = getSalonMemberAccess,
  getDirectory = getSalonCollaborationDirectory,
  listCollection = (prefix) => readCollection(prefix, storage),
  getServiceOffering = (serviceId, stylistId) => (
    getSalonServiceOfferingForStylist(serviceId, stylistId, storage)
  ),
  now = () => new Date(),
} = {}) => {
  const getSalonCollaborationWorkspace = async (context) => {
    const access = await getAccess(context);
    const directory = await getDirectory(context);
    const activeAccountIds = new Set(directory.members.map((member) => member.accountId));
    const [requests, offers, notifications] = await Promise.all([
      listCollection(SALON_COLLABORATION_REQUEST_PREFIX),
      listCollection(SALON_COLLABORATION_OFFER_PREFIX),
      listCollection(accountNotificationsPrefix(access.accountId)),
    ]);
    const today = now().toISOString().slice(0, 10);
    return {
      currentAccountId: access.accountId,
      currentStylistId: access.stylistId || '',
      canCreateRequest: access.role === 'stylist' && Boolean(access.stylistId),
      directory: directory.members.filter(
        (member) => member.accountId !== access.accountId
      ),
      requests: requests
        .filter((request) => (
          request.requesterAccountId === access.accountId
          || request.recipientAccountId === access.accountId
        ))
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
      offers: offers
        .filter((offer) => (
          offer.status === 'active'
          && offer.expiresAt >= today
          && Array.isArray(offer.participants)
          && offer.participants.every((participant) => activeAccountIds.has(participant.accountId))
        ))
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
      notifications: notifications.sort(
        (left, right) => right.createdAt.localeCompare(left.createdAt)
      ),
    };
  };

  const withRequestLock = async (requestId, operation) => {
    const key = `${COLLABORATION_WRITE_LOCK_PREFIX}${requestId}`;
    const token = randomUUID();
    try {
      await storage.set(key, { token }, {
        ttl: { value: 30, unit: 'SECONDS' },
        keyPolicy: 'FAIL_IF_EXISTS',
      });
    } catch (error) {
      if (await storage.get(key)) {
        throw new Error('Another response to this collaboration invitation is being saved. Try again shortly.');
      }
      throw error;
    }

    try {
      return await operation();
    } finally {
      try {
        const lock = await storage.get(key);
        if (lock && lock.token === token) {
          await storage.delete(key);
        }
      } catch (error) {
        console.error('Could not release the collaboration write lock; it will expire automatically.', error);
      }
    }
  };

  const createSalonCollaborationRequest = async (context, payload) => {
    const access = await getAccess(context);
    const directory = await getDirectory(context);
    if (access.role !== 'stylist' || !access.stylistId) {
      throw new Error('Only an authorized stylist account can send a collaboration request.');
    }
    if (!isRecord(payload)) {
      throw new Error('Collaboration details are missing.');
    }
    const recipientAccountId = typeof payload.recipientAccountId === 'string'
      ? payload.recipientAccountId.trim()
      : '';
    const recipient = directory.members.find(
      (member) => member.accountId === recipientAccountId
    );
    if (!recipient || recipientAccountId === access.accountId
      || recipient.stylistId === access.stylistId) {
      throw new Error('Choose a different authorized stylist in this salon.');
    }
    const title = validateText(payload.title, 'a collaboration title', 100);
    const description = validateText(payload.description, 'a collaboration description', 500);
    const desiredSpecialty = validateText(payload.desiredSpecialty, 'a partner specialty', 100);
    const expiresAt = validateFutureDate(payload.expiresAt, now);
    const requesterServiceId = typeof payload.requesterServiceId === 'string'
      ? payload.requesterServiceId.trim()
      : '';
    const requesterService = await getServiceOffering(
      requesterServiceId,
      access.stylistId
    );
    const requester = directory.current;
    const request = {
      id: `collaboration-request-${randomUUID()}`,
      requesterAccountId: access.accountId,
      requesterName: requester.stylistName || requester.displayName,
      requesterStylistId: access.stylistId,
      recipientAccountId,
      recipientName: recipient.stylistName || recipient.displayName,
      recipientStylistId: recipient.stylistId,
      requesterService,
      title,
      description,
      desiredSpecialty,
      expiresAt,
      status: 'Pending',
      createdAt: now().toISOString(),
    };
    const notification = createNotification(
      recipientAccountId,
      'Collaboration invitation',
      `${request.requesterName} invited you to collaborate on ${title}.`,
      now
    );
    await storage.transact()
      .set(salonCollaborationRequestKey(request.id), request)
      .set(notificationKey(recipientAccountId, notification.id), notification)
      .execute();
    return { request, notification };
  };

  const respondToSalonCollaborationRequest = async (context, payload) => {
    const access = await getAccess(context);
    if (!isRecord(payload)) {
      throw new Error('Choose a collaboration invitation and response.');
    }
    const requestId = typeof payload.requestId === 'string' ? payload.requestId.trim() : '';
    const response = payload.response;
    if (!/^[A-Za-z0-9._-]{1,160}$/.test(requestId)
      || !['Accepted', 'Declined'].includes(response)) {
      throw new Error('Choose a valid collaboration invitation response.');
    }
    return withRequestLock(requestId, async () => {
      const request = await storage.get(salonCollaborationRequestKey(requestId));
      if (!request || request.recipientAccountId !== access.accountId
        || request.status !== 'Pending') {
        throw new Error('This collaboration invitation is no longer available.');
      }
      if (request.expiresAt < now().toISOString().slice(0, 10)) {
        throw new Error('This collaboration invitation has expired.');
      }

      const respondedAt = now().toISOString();
      const updatedRequest = { ...request, status: response, respondedAt };
      const transaction = storage.transact()
        .set(salonCollaborationRequestKey(request.id), updatedRequest);
      let offer = null;
      const notifications = [];
      if (response === 'Accepted') {
        if (access.role !== 'stylist' || access.stylistId !== request.recipientStylistId) {
          throw new Error('Only the invited stylist can accept this collaboration.');
        }
        const directory = await getDirectory(context);
        const requester = directory.members.find(
          (member) => member.accountId === request.requesterAccountId
            && member.stylistId === request.requesterStylistId
        );
        if (!requester) {
          throw new Error('The requesting stylist is no longer authorized in this salon.');
        }
        const currentRecipient = directory.current;
        const requesterService = await getServiceOffering(
          request.requesterService.id,
          request.requesterStylistId
        );
        if (requesterService.name !== request.requesterService.name
          || requesterService.price !== request.requesterService.price
          || requesterService.durationMinutes !== request.requesterService.durationMinutes) {
          throw new Error('The requesting stylist’s service changed. Ask them to send a new invitation.');
        }
        const recipientServiceId = typeof payload.recipientServiceId === 'string'
          ? payload.recipientServiceId.trim()
          : '';
        const recipientService = await getServiceOffering(
          recipientServiceId,
          access.stylistId
        );
        const visibility = payload.visibility;
        if (!['public', 'professional'].includes(visibility)) {
          throw new Error('Choose whether this collaboration is public or professional-only.');
        }
        offer = {
          id: `collaboration-offer-${randomUUID()}`,
          requestId: request.id,
          title: request.title,
          description: request.description,
          desiredSpecialty: request.desiredSpecialty,
          expiresAt: request.expiresAt,
          visibility,
          status: 'active',
          participants: [
            {
              accountId: request.requesterAccountId,
              name: request.requesterName,
              stylistId: request.requesterStylistId,
            },
            {
              accountId: access.accountId,
              name: currentRecipient.stylistName || currentRecipient.displayName,
              stylistId: access.stylistId,
            },
          ],
          serviceParts: [requesterService, recipientService],
          service: `${requesterService.name} + ${recipientService.name}`,
          totalPrice: requesterService.price + recipientService.price,
          durationMinutes: requesterService.durationMinutes
            + recipientService.durationMinutes,
          createdAt: respondedAt,
        };
        updatedRequest.offerId = offer.id;
        transaction.set(salonCollaborationOfferKey(offer.id), offer);
        notifications.push(
          createNotification(
            request.requesterAccountId,
            'Collaboration accepted',
            `${offer.participants[1].name} accepted ${offer.title}. The ${visibility === 'public'
              ? 'public offer is in Promotions; client booking is a future feature'
              : 'professional-only offer is ready in Promotions'}.`,
            now
          ),
          createNotification(
            request.recipientAccountId,
            'Collaboration accepted',
            `You and ${request.requesterName} created ${offer.title}. It is ready in Promotions.`,
            now
          )
        );
      } else {
        notifications.push(createNotification(
          request.requesterAccountId,
          'Collaboration invitation declined',
          `${request.recipientName} declined ${request.title}.`,
          now
        ));
      }
      notifications.forEach((notification) => {
        transaction.set(
          notificationKey(notification.accountId, notification.id),
          notification
        );
      });
      await transaction.execute();
      return {
        request: updatedRequest,
        offer,
        notifications: notifications.filter(
          (notification) => notification.accountId === access.accountId
        ),
      };
    });
  };

  const markSalonCollaborationNotificationRead = async (context, payload) => {
    const access = await getAccess(context);
    const notificationId = payload && typeof payload.notificationId === 'string'
      ? payload.notificationId.trim()
      : '';
    if (!/^[A-Za-z0-9._-]{1,160}$/.test(notificationId)) {
      throw new Error('Choose a valid collaboration notification.');
    }
    const key = notificationKey(access.accountId, notificationId);
    const notification = await storage.get(key);
    if (!notification) {
      throw new Error('That collaboration notification is no longer available.');
    }
    const updatedNotification = { ...notification, isRead: true };
    await storage.set(key, updatedNotification);
    return updatedNotification;
  };

  return {
    getSalonCollaborationWorkspace,
    createSalonCollaborationRequest,
    respondToSalonCollaborationRequest,
    markSalonCollaborationNotificationRead,
  };
};

const handlers = createSalonCollaborationHandlers();

export const getSalonCollaborationWorkspace = (...args) => (
  handlers.getSalonCollaborationWorkspace(...args)
);

export const createSalonCollaborationRequest = (...args) => (
  handlers.createSalonCollaborationRequest(...args)
);

export const respondToSalonCollaborationRequest = (...args) => (
  handlers.respondToSalonCollaborationRequest(...args)
);

export const markSalonCollaborationNotificationRead = (...args) => (
  handlers.markSalonCollaborationNotificationRead(...args)
);

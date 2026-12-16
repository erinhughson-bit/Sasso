import React, { useCallback, useEffect, useRef, useState } from 'react';
import './App.css';
import { sampleBookingAddOns } from '../../../shared/bookingAddOns';
import { loadEducationLibrary, saveEducationLibrary, saveSalonRecord } from './salonFeatureStore.js';
import { PREWRITTEN_SALON_SERVICES } from '../../../shared/prewrittenSalonServices';
import {
  hasAppointmentOverlap,
  getConflictingAppointments,
  isValidAppointmentDateTime,
} from '../../../shared/bookingSchedule';
import { buildSalonBookingProfiles } from '../../../shared/salonBookingPreferences';
import CommunityPage from './CommunityPage';
import EducationPage from './EducationPage';
import InventoryPage from './InventoryPage';
import PromotionsPage from './PromotionsPage';
import RetailPage from './RetailPage';
import SalonOperationsPage from './SalonOperationsPage';
import {
  isForgeBridgeUnavailable,
  loadBrowserPreviewWorkspace,
  saveBrowserPreviewWorkspace,
} from './salonBookingStorage';
import WorkspaceCommunications from './WorkspaceCommunications';
import {
  createDefaultSalonDashboardConfig,
  normalizeSalonDashboardConfig,
  validateSalonDashboardConfig,
} from '../../../shared/salonDashboardConfig';

const sections = [
  {
    id: 'clients',
    name: 'Clients',
    audience: 'SALON MANAGEMENT',
    title: 'Keep the details that make every visit personal.',
    description:
      'Give professionals a home for client preferences and service history, with a practical list for upcoming appointment reminders.',
    features: [
      'Client profiles, preferences, and service history',
      'Upcoming appointments and reminder status',
      'Manage reminders without requiring a built-in booking calendar',
    ],
  },
  {
    id: 'community',
    name: 'Community',
    audience: 'PROFESSIONAL NETWORK',
    title: 'Make room for learning and connection.',
    description:
      'Connect stylists, salon owners, educators, distributors, and beauty brands around useful professional opportunities.',
    features: [
      'Promote classes, workshops, and demonstrations',
      'Find local industry events and networking opportunities',
      'Share professional resources and opportunities',
    ],
  },
  {
    id: 'promotions',
    name: 'Promotions',
    audience: 'PROFESSIONAL PROMOTION MANAGEMENT',
    title: 'Turn a great offer into a new regular.',
    description:
      'Build your salon profile, introduce your team, and create service offers clients can discover. Booking requests come back to the salon for confirmation.',
    features: [
      'Attach promotions to a salon and its stylist profiles',
      'Set clear offer details and expiration dates',
      'Review booking requests before adding appointments to the calendar',
    ],
  },
  {
    id: 'inventory',
    name: 'Inventory',
    audience: 'FORMULAS & PRODUCTS',
    title: 'Connect color formulas to the products on hand.',
    description:
      'Capture the formulas used during services and build toward accurate stock levels and replenishment insights.',
    features: [
      'Save each client’s previous color formulas',
      'Record and deduct the amount of each product used',
      'See remaining stock and what needs replenishing',
    ],
  },
  {
    id: 'retail',
    name: 'Retail',
    audience: 'SALON RETAIL',
    title: 'Offer take-home products with appointments.',
    description:
      'Set prices for products already in Inventory and let clients reserve them with a booking request, then pay at the salon.',
    features: [
      'Set salon prices for products already tracked in Inventory',
      'Let clients reserve retail add-ons with a booking request',
      'Hold stock until in-person payment or reservation cancellation',
    ],
  },
  {
    id: 'education',
    name: 'Education',
    audience: 'PROFESSIONAL LEARNING',
    title: 'Learn a new technique. Keep it close.',
    description:
      'Browse free and paid video classes by type, then return to watched, liked, and saved lessons from your learning library.',
    features: [
      'Filter classes by price and subject',
      'Preview-enroll in free or paid video courses',
      'Keep watched, liked, and saved classes in My Learning',
    ],
  },
];

const createSampleSalonProfile = () => ({
  id: 'sample-salon',
  name: 'A Cut Above Salon',
  location: 'Watertown, CT',
  about: 'A neighborhood salon for thoughtful cuts, dimensional color, and easy-to-wear style.',
});

const createSampleStylists = () => [
  {
    id: 'sample-stylist-maya',
    name: 'Maya Chen',
    role: 'Blonde specialist · Dimensional color',
    bio: 'Loves soft, polished finishes and helping guests find a routine that feels like them.',
  },
  {
    id: 'sample-stylist-jordan',
    name: 'Jordan Lee',
    role: 'Haircutter · Cuts and styling',
    bio: 'Specializes in modern shapes, natural texture, and an easy everyday finish.',
  },
  {
    id: 'sample-stylist-avery',
    name: 'Avery Brooks',
    role: 'Independent stylist · Bridal and event hair',
    bio: 'Creates relaxed, lasting styles for weddings, celebrations, and everyday moments.',
  },
];

const createSampleSalonServices = () => [
  {
    id: 'salon-service-haircut-jordan',
    name: 'Haircut',
    stylistId: 'sample-stylist-jordan',
    price: 65,
    durationMinutes: 45,
  },
  {
    id: 'salon-service-balayage-maya',
    name: 'Balayage',
    stylistId: 'sample-stylist-maya',
    price: 180,
    durationMinutes: 150,
  },
  {
    id: 'salon-service-bridal-hair-avery',
    name: 'Bridal Hair',
    stylistId: 'sample-stylist-avery',
    price: 140,
    durationMinutes: 75,
  },
];

const createServiceCatalogFromMenu = (serviceMenu = []) => (
  Array.from(new Map(serviceMenu.map((service) => [service.id, {
    id: service.id,
    name: service.name,
    price: service.price,
    durationMinutes: service.durationMinutes,
  }])).values())
);

const createServiceAssignmentsFromMenu = (serviceMenu = []) => (
  serviceMenu
    .filter((service) => service.stylistId)
    .map((service) => ({
      serviceId: service.id,
      stylistId: service.stylistId,
      stylistName: service.stylistName || '',
    }))
);

const mergePrewrittenServices = (serviceCatalog = [], removedServiceIds = []) => {
  const existingNames = new Set(
    serviceCatalog.map((service) => service.name.trim().toLowerCase())
  );
  const removedIds = new Set(removedServiceIds);
  const missingServices = PREWRITTEN_SALON_SERVICES
    .filter((service) => !existingNames.has(service.name.toLowerCase())
      && !removedIds.has(service.id))
    .map((service) => ({
      ...service,
      isPreset: true,
    }));
  return [...serviceCatalog, ...missingServices];
};

const expandSalonServiceMenu = (serviceCatalog, serviceAssignments) => (
  serviceCatalog.flatMap((service) => serviceAssignments
    .filter((assignment) => assignment.serviceId === service.id)
    .map((assignment) => ({
      ...service,
      stylistId: assignment.stylistId,
      stylistName: assignment.stylistName,
    })))
);

const createInitialBookingProfiles = () => buildSalonBookingProfiles({
  serviceCatalog: mergePrewrittenServices(
    createServiceCatalogFromMenu(createSampleSalonServices())
  ),
  serviceAssignments: createServiceAssignmentsFromMenu(createSampleSalonServices()),
  stylistProfiles: createSampleStylists().map((stylist) => ({
    stylistId: stylist.id,
    stylistName: stylist.name,
  })),
});

const createSampleInboxMessages = () => [
  {
    id: 'sample-client-message-1',
    clientName: 'Jules Martin',
    subject: 'Question about my next appointment',
    body: 'Would it be okay if I bring a couple of inspiration photos for the color appointment?',
    receivedAt: new Date().toISOString(),
    isRead: false,
    replies: [],
  },
  {
    id: 'sample-client-message-2',
    clientName: 'Sam Lee',
    subject: 'Product recommendation',
    body: 'I am almost out of the shampoo you used last visit. Do you have it available at the salon?',
    receivedAt: new Date().toISOString(),
    isRead: false,
    replies: [],
  },
];

const getNameInitials = (name) => name
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map((part) => part.charAt(0).toUpperCase())
  .join('');

const defaultUserPreferences = {
  theme: 'terracotta',
  defaultAppointmentDurationMinutes: 60,
  weekStartsOn: 'sunday',
};

const createEmptyEducationLibrary = () => ({
  enrolledCourseIds: [],
  purchasedCourseIds: [],
  likedCourseIds: [],
  savedForLaterIds: [],
  watchedLessonIds: [],
});

const calendarWeekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const toDateInputValue = (date) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, '0'),
  String(date.getDate()).padStart(2, '0'),
].join('-');

const createSamplePromotions = () => {
  const dateAfter = (days) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return toDateInputValue(date);
  };
  return [
    {
      id: 'sample-promotion-blowout',
      title: '20% off your first blowout',
      discount: '20% OFF',
      service: 'Blowout',
      description: 'Settle in for a smooth, bouncy blowout with a stylist who will show you how to keep the finish looking fresh.',
      stylistId: 'sample-stylist-maya',
      expiresAt: dateAfter(45),
      redemptionInstructions: 'Mention this Sasso offer when you request your appointment.',
      durationMinutes: 45,
    },
    {
      id: 'sample-promotion-gloss',
      title: '$25 off a gloss refresh',
      discount: '$25 OFF',
      service: 'Gloss refresh',
      description: 'Refresh shine and tone with a personalized gloss service. Choose any available team member.',
      stylistId: '',
      expiresAt: dateAfter(60),
      redemptionInstructions: 'Show the saved offer when the salon confirms your visit.',
      durationMinutes: 60,
    },
    {
      id: 'sample-promotion-cut',
      title: '15% off a new-guest cut',
      discount: '15% OFF',
      service: 'Cut and style',
      description: 'Meet your next go-to stylist and leave with a cut shaped around your texture and routine.',
      stylistId: 'sample-stylist-jordan',
      expiresAt: dateAfter(75),
      redemptionInstructions: 'First-time guests only. Mention this offer when requesting a booking.',
      durationMinutes: 60,
    },
  ];
};

const sampleClients = [
  {
    id: 'jules-martin',
    name: 'Jules Martin',
    initials: 'JM',
    email: 'jules.martin@example.com',
    phone: '(555) 010-0101',
    clientSince: 'August 2025',
    lastVisit: 'October 12, 2026',
    preference: 'Lived-in color and low-maintenance styling.',
    history: [
      { service: 'Gloss and trim', date: 'October 12, 2026' },
      { service: 'Color consultation', date: 'August 24, 2026' },
    ],
  },
  {
    id: 'sam-lee',
    name: 'Sam Lee',
    initials: 'SL',
    email: 'sam.lee@example.com',
    phone: '(555) 010-0102',
    clientSince: 'March 2026',
    lastVisit: 'October 8, 2026',
    preference: 'Soft layers and a natural-looking finish.',
    history: [
      { service: 'Cut and style', date: 'October 8, 2026' },
      { service: 'Blowout', date: 'September 3, 2026' },
    ],
  },
  {
    id: 'alex-rivera',
    name: 'Alex Rivera',
    initials: 'AR',
    email: 'alex.rivera@example.com',
    phone: '(555) 010-0103',
    clientSince: 'June 2026',
    lastVisit: 'September 29, 2026',
    preference: 'Dimensional brunette color.',
    history: [
      { service: 'Balayage refresh', date: 'September 29, 2026' },
      { service: 'Color consultation', date: 'June 11, 2026' },
    ],
  },
];

const toDateKey = (date) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, '0'),
  String(date.getDate()).padStart(2, '0'),
].join('-');

const createSampleAppointments = () => {
  const today = new Date();
  const dateAfter = (days) => toDateKey(
    new Date(today.getFullYear(), today.getMonth(), today.getDate() + days)
  );

  return [
    {
      id: 'sample-appointment-1',
      clientId: 'jules-martin',
      date: dateAfter(1),
      time: '09:30',
      service: 'Gloss and trim',
      stylistId: 'sample-stylist-maya',
      stylistName: 'Maya Chen',
      durationMinutes: 60,
      status: 'Confirmed',
      notes: 'Refresh gloss and keep the finish soft and natural.',
    },
    {
      id: 'sample-appointment-2',
      clientId: 'sam-lee',
      date: dateAfter(3),
      time: '11:00',
      service: 'Cut and style',
      stylistId: 'sample-stylist-jordan',
      stylistName: 'Jordan Lee',
      durationMinutes: 45,
      status: 'Confirmed',
      notes: 'Keep the layers soft and easy to style.',
    },
    {
      id: 'sample-appointment-3',
      clientId: 'alex-rivera',
      date: dateAfter(6),
      time: '14:00',
      service: 'Balayage refresh',
      stylistId: 'sample-stylist-avery',
      stylistName: 'Avery Brooks',
      durationMinutes: 150,
      status: 'Confirmed',
      notes: 'Review the previous color placement before starting.',
    },
  ];
};

const getCalendarDays = (month, weekStartsOn) => {
  const firstOfMonth = new Date(month.getFullYear(), month.getMonth(), 1);
  const firstDayIndex = weekStartsOn === 'monday' ? 1 : 0;
  const offset = (firstOfMonth.getDay() - firstDayIndex + 7) % 7;
  const start = new Date(
    firstOfMonth.getFullYear(),
    firstOfMonth.getMonth(),
    1 - offset
  );

  return Array.from({ length: 42 }, (_, index) => (
    new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)
  ));
};

const formatMonth = (date) => date.toLocaleDateString(undefined, {
  month: 'long',
  year: 'numeric',
});

const formatDay = (date) => date.toLocaleDateString(undefined, {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
});

const formatDuration = (minutes) => {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  const hourLabel = hours === 1 ? 'hour' : 'hours';
  const minuteLabel = remainingMinutes === 1 ? 'minute' : 'minutes';

  if (hours && remainingMinutes) {
    return `${hours} ${hourLabel} ${remainingMinutes} ${minuteLabel}`;
  }
  if (hours) {
    return `${hours} ${hourLabel}`;
  }
  return `${remainingMinutes} ${minuteLabel}`;
};

const formatBirthday = (birthday) => {
  if (!birthday) {
    return 'Not provided';
  }
  const date = new Date(`${birthday}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? 'Not provided'
    : date.toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
};

const formatTimeAMPM = (time24) => {
  if (!time24 || typeof time24 !== 'string') return '';
  const [hours, minutes] = time24.split(':').map(Number);
  const isAM = hours < 12;
  const displayHours = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
  const meridiem = isAM ? 'AM' : 'PM';
  return `${displayHours}:${String(minutes).padStart(2, '0')} ${meridiem}`;
};

const convertTimeFrom24 = (time24) => {
  if (!time24 || typeof time24 !== 'string') return '';
  const [hours, minutes] = time24.split(':').map(Number);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return '';
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
};

const generateTimeSlots = (startHour = 7, endHour = 19, intervalMinutes = 15) => {
  const slots = [];
  for (let hour = startHour; hour < endHour; hour++) {
    for (let minute = 0; minute < 60; minute += intervalMinutes) {
      const time24 = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
      const timeAMPM = formatTimeAMPM(time24);
      slots.push({ time24, timeAMPM });
    }
  }
  return slots;
};

const mergeById = (currentItems, incomingItems) => {
  const itemsById = new Map(currentItems.map((item) => [item.id, item]));
  incomingItems.forEach((item) => itemsById.set(item.id, item));
  return Array.from(itemsById.values());
};

const mergeClientsByEmail = (currentClients, incomingClients) => {
  const incomingEmails = new Set(incomingClients
    .map((client) => (client.email || '').trim().toLowerCase())
    .filter(Boolean));
  const currentWithoutReplacedEmails = currentClients.filter((client) => {
    const email = (client.email || '').trim().toLowerCase();
    return !incomingEmails.has(email)
      || incomingClients.some((incomingClient) => incomingClient.id === client.id);
  });
  return mergeById(currentWithoutReplacedEmails, incomingClients);
};

const getErrorMessage = (error, fallback) => (
  error && typeof error.message === 'string' && error.message.trim()
    ? error.message
    : fallback
);

function App() {
  const [activeSection, setActiveSection] = useState('salon');
  const [clients, setClients] = useState(sampleClients);
  const [appointments, setAppointments] = useState(createSampleAppointments);
  const [salonProfile, setSalonProfile] = useState(createSampleSalonProfile);
  const [stylists, setStylists] = useState(createSampleStylists);
  const [salonServices, setSalonServices] = useState(createSampleSalonServices);
  const [serviceCatalog, setServiceCatalog] = useState(() => (
    mergePrewrittenServices(createServiceCatalogFromMenu(createSampleSalonServices()))
  ));
  const [serviceAssignments, setServiceAssignments] = useState(() => (
    createServiceAssignmentsFromMenu(createSampleSalonServices())
  ));
  const [serviceBookingProfiles, setServiceBookingProfiles] = useState(
    createInitialBookingProfiles
  );
  const [removedPrewrittenServiceIds, setRemovedPrewrittenServiceIds] = useState([]);
  const [promotions, setPromotions] = useState(createSamplePromotions);
  const [promotionBookingRequests, setPromotionBookingRequests] = useState([]);
  const [inboxMessages, setInboxMessages] = useState(createSampleInboxMessages);
  const [notifications, setNotifications] = useState([]);
  const [collaborationWorkspace, setCollaborationWorkspace] = useState({
    mode: 'loading',
    canCreateRequest: false,
    currentAccountId: '',
    currentStylistId: '',
    directory: [],
    requests: [],
    offers: [],
    error: '',
  });
  const [inventoryItems, setInventoryItems] = useState([]);
  const [inventoryHistory, setInventoryHistory] = useState([]);
  const [inventoryHistoryError, setInventoryHistoryError] = useState('');
  const [communityEvents, setCommunityEvents] = useState([]);
  const [retailProducts, setRetailProducts] = useState([]);
  const [dashboardConfig, setDashboardConfig] = useState(
    createDefaultSalonDashboardConfig
  );
  const [liveDashboardConfig, setLiveDashboardConfig] = useState(
    createDefaultSalonDashboardConfig
  );
  const [activeModules, setActiveModules] = useState({ inventory: true, retail: true });
  const inventoryTrackingEnabled = activeModules.inventory;
  const retailEnabled = activeModules.retail;
  const pendingBookingRequests = promotionBookingRequests.filter(
    (request) => request.status === 'Pending confirmation'
  );
  const [educationLibrary, setEducationLibrary] = useState(createEmptyEducationLibrary);
  const [educationLibraryLoaded, setEducationLibraryLoaded] = useState(false);
  const [educationLibraryError, setEducationLibraryError] = useState('');
  const educationLibrarySaveQueue = useRef(Promise.resolve());
  const [workspaceStorage, setWorkspaceStorage] = useState({
    mode: 'loading',
    hasSavedServiceMenu: false,
    savedAt: '',
    error: '',
    role: '',
    stylistId: '',
  });

  useEffect(() => {
    if (workspaceStorage.mode !== 'forge') {
      setEducationLibraryLoaded(false);
      return undefined;
    }

    let isActive = true;
    setEducationLibraryLoaded(false);
    setEducationLibraryError('');

    loadEducationLibrary('forge')
      .then((savedLibrary) => {
        if (!isActive) return;

        const defaults = createEmptyEducationLibrary();
        const restored = savedLibrary && typeof savedLibrary === 'object'
          ? savedLibrary
          : {};

        setEducationLibrary((currentLibrary) => {
          const merged = { ...defaults, ...restored };

          Object.keys(defaults).forEach((key) => {
            const savedValues = Array.isArray(restored[key]) ? restored[key] : [];
            const currentValues = Array.isArray(currentLibrary[key])
              ? currentLibrary[key]
              : [];
            merged[key] = Array.from(new Set([...savedValues, ...currentValues]));
          });

          return merged;
        });

        setEducationLibraryLoaded(true);
      })
      .catch((loadError) => {
        if (!isActive) return;

        setEducationLibraryError(
          loadError?.message || 'Could not load saved Education progress.'
        );
        console.error('Failed to load Education progress:', loadError);
      });

    return () => {
      isActive = false;
    };
  }, [workspaceStorage.mode]);

  useEffect(() => {
    if (workspaceStorage.mode !== 'forge' || !educationLibraryLoaded) {
      return;
    }

    const librarySnapshot = { ...educationLibrary };

    educationLibrarySaveQueue.current = educationLibrarySaveQueue.current
      .catch(() => undefined)
      .then(() => saveEducationLibrary(librarySnapshot, 'forge'))
      .then(() => setEducationLibraryError(''))
      .catch((saveError) => {
        const message = saveError?.message
          || 'Education progress could not be saved.';
        setEducationLibraryError(message);
        console.error('Failed to save Education progress:', saveError);
      });
  }, [educationLibrary, educationLibraryLoaded, workspaceStorage.mode]);
  const [userPreferences, setUserPreferences] = useState(defaultUserPreferences);
  const [themePreview, setThemePreview] = useState('');
  const [userPreferencesError, setUserPreferencesError] = useState('');
  const completedAppointmentIds = useRef(new Set());
  const activePage = sections.find((section) => section.id === activeSection);
  const orderedSections = liveDashboardConfig.sectionOrder
    .map((sectionId) => sections.find((section) => section.id === sectionId))
    .filter(Boolean);
  const applyUserPreferences = useCallback((preferences) => {
    setUserPreferences({ ...defaultUserPreferences, ...preferences });
    setThemePreview('');
    setUserPreferencesError('');
  }, []);
  const previewTheme = useCallback((theme) => {
    setThemePreview(theme);
  }, []);
  const updateLiveDashboardConfig = useCallback((nextConfig) => {
    setLiveDashboardConfig(normalizeSalonDashboardConfig(nextConfig));
  }, []);
  useEffect(() => {
    setLiveDashboardConfig(normalizeSalonDashboardConfig(dashboardConfig));
  }, [dashboardConfig]);
  const addPreviewNotification = (type, title, detail) => {
    setNotifications((currentNotifications) => [{
      id: `preview-notification-${Date.now()}-${currentNotifications.length}`,
      type,
      title,
      detail,
      createdAt: new Date().toISOString(),
      isRead: false,
    }, ...currentNotifications]);
  };
  const markInboxMessageRead = (messageId) => {
    setInboxMessages((currentMessages) => currentMessages.map((message) => (
      message.id === messageId ? { ...message, isRead: true } : message
    )));
  };
  const sendInboxReply = (messageId, reply) => {
    if (!reply.trim()) {
      return;
    }
    setInboxMessages((currentMessages) => currentMessages.map((message) => (
      message.id === messageId
        ? { ...message, isRead: true, replies: [...message.replies, reply.trim()] }
        : message
    )));
  };
  const markNotificationRead = (notificationId) => {
    const notification = notifications.find((item) => item.id === notificationId);
    if (notification && notification.type === 'collaboration'
      && workspaceStorage.mode === 'forge') {
      return import('@forge/bridge')
        .then(({ invoke }) => invoke('markSalonCollaborationNotificationRead', {
          notificationId,
        }))
        .then((savedNotification) => {
          setNotifications((currentNotifications) => currentNotifications.map((item) => (
            item.id === notificationId ? savedNotification : item
          )));
          setWorkspaceStorage((current) => ({ ...current, error: '' }));
        })
        .catch((notificationError) => {
          setWorkspaceStorage((current) => ({
            ...current,
            error: getErrorMessage(
              notificationError,
              'Could not save this collaboration notification status.'
            ),
          }));
        });
    }
    setNotifications((currentNotifications) => currentNotifications.map((notification) => (
      notification.id === notificationId ? { ...notification, isRead: true } : notification
    )));
  };
  const markAllNotificationsRead = async () => {
    const unreadCollaborationNotifications = notifications.filter(
      (notification) => notification.type === 'collaboration' && !notification.isRead
    );
    if (unreadCollaborationNotifications.length && workspaceStorage.mode === 'forge') {
      try {
        const { invoke } = await import('@forge/bridge');
        const savedNotifications = [];
        for (const notification of unreadCollaborationNotifications) {
          savedNotifications.push(await invoke('markSalonCollaborationNotificationRead', {
            notificationId: notification.id,
          }));
        }
        const savedById = new Map(savedNotifications.map((notification) => (
          [notification.id, notification]
        )));
        setNotifications((currentNotifications) => currentNotifications.map((notification) => (
          savedById.get(notification.id) || { ...notification, isRead: true }
        )));
        setWorkspaceStorage((current) => ({ ...current, error: '' }));
      } catch (notificationError) {
        setWorkspaceStorage((current) => ({
          ...current,
          error: getErrorMessage(
            notificationError,
            'Could not save all collaboration notification statuses.'
          ),
        }));
      }
      return;
    }
    setNotifications((currentNotifications) => currentNotifications.map((notification) => (
      { ...notification, isRead: true }
    )));
  };
  const addEventSignupNotification = ({ eventTitle, attendeeNames }) => {
    const names = attendeeNames.filter(Boolean);
    const attendeeText = names.length > 1
      ? `${names[0]} and ${names.length - 1} other ${names.length === 2 ? 'attendee' : 'attendees'}`
      : names[0] || 'A client';
    addPreviewNotification(
      'class-signup',
      'Class sign-up received',
      `${attendeeText} signed up for ${eventTitle}.`
    );
  };
  const notifyCourseActivity = (course, activity) => {
    addPreviewNotification(
      'education',
      activity === 'purchase' ? 'Preview course unlocked' : 'Free class started',
      `${course.title} was added to My Learning. No payment was collected.`
    );
  };
  const promotionUsage = appointments
    .filter((appointment) => appointment.promotionId && appointment.status === 'Completed')
    .map((appointment) => ({
      promotionId: appointment.promotionId,
      email: (appointment.redemptionEmail || '').toLowerCase(),
    }))
    .filter((usage) => usage.email);
  const publicClientComments = appointments
    .filter((appointment) => (
      appointment.clientCommentVisibility === 'public'
      && typeof appointment.clientComment === 'string'
      && appointment.clientComment.trim()
    ))
    .map((appointment) => ({
      id: appointment.id,
      stylistId: appointment.stylistId,
      service: appointment.service,
      comment: appointment.clientComment,
      createdAt: appointment.clientCommentAt || appointment.completedAt || '',
    }));

  useEffect(() => {
    let isMounted = true;
    const loadUserPreferences = async () => {
      try {
        const { invoke } = await import('@forge/bridge');
        const preferences = await invoke('getUserPreferences');
        if (isMounted) {
          applyUserPreferences(preferences);
        }
      } catch (requestError) {
        if (isMounted) {
          setUserPreferencesError(requestError && requestError.message
            ? requestError.message
            : 'Could not load preferences from Forge.');
        }
      }
    };
    loadUserPreferences();
    return () => {
      isMounted = false;
    };
  }, [applyUserPreferences]);

  useEffect(() => {
    let isMounted = true;
    const loadServiceWorkspace = async () => {
      let loadedCollaborationWorkspace = null;
      let collaborationLoadError = '';
      try {
        let mode = 'forge';
        let workspace;
        try {
          const { view, invoke } = await import('@forge/bridge');
          const context = await view.getContext();
          if (!context || !context.cloudId) {
            mode = 'browser-preview';
            workspace = loadBrowserPreviewWorkspace();
          } else {
            workspace = await invoke('getSalonServiceWorkspace');
            if (!workspace.hasSavedServiceMenu
              && (workspace.role === 'owner' || workspace.role === 'manager')) {
              const sampleStylists = createSampleStylists();
              const serviceMenu = createSampleSalonServices().map((service) => ({
                ...service,
                stylistName: sampleStylists.find(
                  (stylist) => stylist.id === service.stylistId
                )?.name || '',
              }));
              const savedMenu = await invoke('saveSalonServiceMenu', { services: serviceMenu });
              workspace = {
                ...workspace,
                hasSavedServiceMenu: true,
                serviceCatalog: savedMenu.serviceCatalog,
                serviceAssignments: savedMenu.serviceAssignments,
                serviceMenu: savedMenu.serviceMenu,
                savedAt: savedMenu.savedAt,
              };
            }
            try {
              loadedCollaborationWorkspace = await invoke('getSalonCollaborationWorkspace');
            } catch (collaborationError) {
              collaborationLoadError = getErrorMessage(
                collaborationError,
                'Could not load collaboration invitations.'
              );
            }
          }
        } catch (requestError) {
          if (!isForgeBridgeUnavailable(requestError)) {
            throw requestError;
          }
          mode = 'browser-preview';
          workspace = loadBrowserPreviewWorkspace();
        }

        if (!isMounted) {
          return;
        }
        if (mode === 'forge' && (!workspace || !Array.isArray(workspace.stylists))) {
          throw new Error('The saved salon team could not be loaded. Refresh and try again.');
        }
        setCollaborationWorkspace(loadedCollaborationWorkspace
          ? {
            ...loadedCollaborationWorkspace,
            mode,
            error: '',
          }
          : {
            mode,
            canCreateRequest: false,
            currentAccountId: '',
            currentStylistId: '',
            directory: [],
            requests: [],
            offers: [],
            error: collaborationLoadError || (mode === 'browser-preview'
              ? 'Collaboration invitations are available in the connected salon workspace.'
              : ''),
          });
        if (loadedCollaborationWorkspace) {
          setNotifications((currentNotifications) => mergeById(
            currentNotifications,
            loadedCollaborationWorkspace.notifications || []
          ));
        }
        if (workspace && (workspace.hasSavedServiceMenu || mode === 'browser-preview')) {
          const removedIds = workspace.removedPrewrittenServiceIds || [];
          setRemovedPrewrittenServiceIds(removedIds);
          const loadedServiceCatalog = mergePrewrittenServices(
            workspace.serviceCatalog
              || createServiceCatalogFromMenu(workspace.serviceMenu),
            removedIds
          );
          const loadedServiceAssignments = workspace.serviceAssignments
            || createServiceAssignmentsFromMenu(workspace.serviceMenu);
          const loadedServiceBookingProfiles = Array.isArray(workspace.serviceBookingProfiles)
            && workspace.serviceBookingProfiles.length
            ? workspace.serviceBookingProfiles
            : buildSalonBookingProfiles({
              serviceCatalog: loadedServiceCatalog,
              serviceAssignments: loadedServiceAssignments,
            });
          setServiceCatalog(loadedServiceCatalog);
          setServiceAssignments(loadedServiceAssignments);
          setServiceBookingProfiles(loadedServiceBookingProfiles);
          setSalonServices(expandSalonServiceMenu(
            loadedServiceCatalog,
            loadedServiceAssignments
          ));
          setStylists((currentStylists) => {
            const nextStylists = [...currentStylists];
            loadedServiceAssignments.forEach((assignment) => {
              if (assignment.stylistName
                && !nextStylists.some((stylist) => stylist.id === assignment.stylistId)) {
                nextStylists.push({
                  id: assignment.stylistId,
                  name: assignment.stylistName,
                  role: 'Service menu provider',
                  bio: '',
                });
              }
            });
            loadedServiceBookingProfiles.forEach((profile) => {
              if (profile.stylistName
                && !nextStylists.some((stylist) => stylist.id === profile.stylistId)) {
                nextStylists.push({
                  id: profile.stylistId,
                  name: profile.stylistName,
                  role: 'Service provider',
                  bio: '',
                });
              }
            });
            return nextStylists;
          });
        } else if (mode === 'forge') {
          setSalonServices([]);
          setServiceCatalog([]);
          setServiceAssignments([]);
          setServiceBookingProfiles([]);
        }
        if (mode === 'forge') {
          setStylists((currentStylists) => mergeById(currentStylists, workspace.stylists));
        }
        const loadedDashboardConfig = normalizeSalonDashboardConfig(
          workspace && (workspace.dashboardConfig || workspace.activeModules)
        );
        setDashboardConfig(loadedDashboardConfig);
        setLiveDashboardConfig(loadedDashboardConfig);
        setActiveModules(workspace && workspace.activeModules
          ? workspace.activeModules
          : {
            inventory: loadedDashboardConfig.enabledSections.inventory,
            retail: loadedDashboardConfig.enabledSections.retail,
          });
        const savedRequests = workspace ? workspace.bookingRequests || [] : [];
        const savedAppointments = workspace ? workspace.appointments || [] : [];
        const savedClients = workspace ? workspace.clients || [] : [];
        const savedInventoryItems = workspace ? workspace.inventoryItems || [] : [];
        const savedRetailProducts = workspace ? workspace.retailProducts || [] : [];
        const savedInventoryHistory = workspace ? workspace.inventoryHistory || [] : [];
        const savedPromotions = workspace ? workspace.promotions || [] : [];
        const savedCommunityEvents = workspace ? workspace.communityEvents || [] : [];
        setPromotionBookingRequests((currentRequests) => mergeById(
          currentRequests.filter((request) => !request.serviceOfferingId),
          savedRequests
        ));
        setAppointments((currentAppointments) => mode === 'forge'
          ? savedAppointments
          : mergeById(currentAppointments, savedAppointments));
        setClients((currentClients) => mergeClientsByEmail(currentClients, savedClients));
        setInventoryItems((currentItems) => mode === 'forge'
          ? savedInventoryItems
          : mergeById(currentItems, savedInventoryItems));
        setRetailProducts((current) => mode === 'forge'
          ? savedRetailProducts
          : mergeById(current, savedRetailProducts));
        setInventoryHistory((current) => mode === 'forge'
          ? savedInventoryHistory
          : mergeById(current, savedInventoryHistory));
        setPromotions((current) => mode === 'forge'
          ? savedPromotions
          : mergeById(current, savedPromotions));
        setCommunityEvents((current) => mode === 'forge'
          ? savedCommunityEvents
          : mergeById(current, savedCommunityEvents));
        setWorkspaceStorage({
          mode,
          hasSavedServiceMenu: Boolean(workspace && workspace.hasSavedServiceMenu),
          savedAt: workspace && workspace.savedAt ? workspace.savedAt : '',
          error: '',
          role: workspace && workspace.role ? workspace.role : '',
          stylistId: workspace && workspace.stylistId ? workspace.stylistId : '',
        });
      } catch (requestError) {
        if (isMounted) {
          setCollaborationWorkspace((current) => ({
            ...current,
            mode: 'unavailable',
            error: getErrorMessage(
              requestError,
              'Could not load collaboration invitations.'
            ),
          }));
          setWorkspaceStorage({
            mode: 'unavailable',
            hasSavedServiceMenu: false,
            savedAt: '',
            error: getErrorMessage(
              requestError,
              'Could not load the salon service workspace.'
            ),
            role: '',
            stylistId: '',
          });
        }
      }
    };
    loadServiceWorkspace();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (workspaceStorage.mode !== 'forge') {
      return undefined;
    }
    let isMounted = true;
    const refreshCollaborations = async () => {
      try {
        const { invoke } = await import('@forge/bridge');
        const refreshedWorkspace = await invoke('getSalonCollaborationWorkspace');
        if (!isMounted) {
          return;
        }
        setCollaborationWorkspace({
          ...refreshedWorkspace,
          mode: 'forge',
          error: '',
        });
        setNotifications((currentNotifications) => mergeById(
          currentNotifications,
          refreshedWorkspace.notifications || []
        ));
      } catch (refreshError) {
        if (isMounted) {
          setCollaborationWorkspace((current) => ({
            ...current,
            error: getErrorMessage(
              refreshError,
              'Could not refresh collaboration updates.'
            ),
          }));
        }
      }
    };
    const intervalId = window.setInterval(refreshCollaborations, 30000);
    window.addEventListener('focus', refreshCollaborations);
    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshCollaborations);
    };
  }, [workspaceStorage.mode]);

  const buildPreviewServiceWorkspace = (overrides = {}) => ({
    hasSavedServiceMenu: Object.prototype.hasOwnProperty.call(overrides, 'hasSavedServiceMenu')
      ? overrides.hasSavedServiceMenu
      : workspaceStorage.hasSavedServiceMenu,
    serviceCatalog: overrides.serviceCatalog || serviceCatalog,
    serviceAssignments: overrides.serviceAssignments || serviceAssignments,
    serviceBookingProfiles: overrides.serviceBookingProfiles || serviceBookingProfiles,
    removedPrewrittenServiceIds: Object.prototype.hasOwnProperty.call(
      overrides,
      'removedPrewrittenServiceIds'
    ) ? overrides.removedPrewrittenServiceIds : removedPrewrittenServiceIds,
    serviceMenu: overrides.serviceMenu || salonServices,
    bookingRequests: overrides.bookingRequests
      || promotionBookingRequests.filter((request) => (
        Boolean(request.serviceOfferingId) && !request.promotionId
      )),
    appointments: overrides.appointments
      || appointments.filter((appointment) => Boolean(appointment.serviceBookingRequestId)),
    clients: overrides.clients
      || clients.filter((client) => Boolean(client.serviceBookingClient)),
    activeModules: overrides.activeModules || activeModules,
    dashboardConfig: overrides.dashboardConfig || dashboardConfig,
  });

  const saveBrowserServiceWorkspace = (overrides = {}) => {
    try {
      const savedWorkspace = saveBrowserPreviewWorkspace(
        buildPreviewServiceWorkspace(overrides)
      );
      setWorkspaceStorage({
        mode: 'browser-preview',
        hasSavedServiceMenu: savedWorkspace.hasSavedServiceMenu,
        savedAt: savedWorkspace.savedAt,
        error: '',
      });
      return { saved: true };
    } catch (saveError) {
      const message = getErrorMessage(saveError, 'Could not save this browser preview.');
      setWorkspaceStorage((current) => ({ ...current, error: message }));
      return { saved: false, message };
    }
  };

  const saveStylistBookingPreferences = async (stylistId, serviceIds) => {
    let savedPreferences;
    if (workspaceStorage.mode === 'browser-preview') {
      savedPreferences = { stylistId, serviceIds };
      const nextProfiles = serviceBookingProfiles.map((profile) => (
        profile.stylistId === stylistId
          ? { ...profile, serviceIds, hasSavedPreferences: true }
          : profile
      ));
      if (!nextProfiles.some((profile) => profile.stylistId === stylistId)) {
        nextProfiles.push({
          stylistId,
          stylistName: stylists.find((stylist) => stylist.id === stylistId)?.name || stylistId,
          serviceIds,
          hasSavedPreferences: true,
        });
      }
      const result = saveBrowserServiceWorkspace({
        hasSavedServiceMenu: true,
        serviceBookingProfiles: nextProfiles,
      });
      if (!result.saved) {
        return result;
      }
      setServiceBookingProfiles(nextProfiles);
    } else if (workspaceStorage.mode === 'forge') {
      try {
        const { invoke } = await import('@forge/bridge');
        savedPreferences = await invoke('saveSalonStylistBookingPreferences', {
          stylistId,
          serviceIds,
        });
        setServiceBookingProfiles((currentProfiles) => {
          const profile = currentProfiles.find((item) => item.stylistId === stylistId);
          const nextProfile = {
            stylistId,
            stylistName: profile
              ? profile.stylistName
              : stylists.find((stylist) => stylist.id === stylistId)?.name || stylistId,
            serviceIds: savedPreferences.serviceIds,
            hasSavedPreferences: true,
          };
          return [
            ...currentProfiles.filter((item) => item.stylistId !== stylistId),
            nextProfile,
          ];
        });
      } catch (saveError) {
        const message = getErrorMessage(
          saveError,
          'Could not save this stylist booking profile.'
        );
        setWorkspaceStorage((current) => ({ ...current, error: message }));
        return { saved: false, message };
      }
    } else {
      return {
        saved: false,
        message: workspaceStorage.mode === 'loading'
          ? 'The saved salon workspace is still loading. Try again in a moment.'
          : workspaceStorage.error || 'Salon workspace saving is unavailable.',
      };
    }
    setWorkspaceStorage((current) => ({ ...current, error: '' }));
    return { saved: true, preferences: savedPreferences };
  };

  const saveServiceCatalogEntry = async (service) => {
    const nextServiceCatalog = [
      service,
      ...serviceCatalog.filter((item) => item.id !== service.id),
    ];
    if (workspaceStorage.mode === 'browser-preview') {
      const result = saveBrowserServiceWorkspace({
        hasSavedServiceMenu: true,
        serviceCatalog: nextServiceCatalog,
      });
      if (!result.saved) {
        return result;
      }
      setServiceCatalog(nextServiceCatalog);
      setServiceBookingProfiles((profiles) => profiles.map((profile) => (
        profile.hasSavedPreferences
          || serviceAssignments.some((assignment) => assignment.stylistId === profile.stylistId)
          ? profile
          : { ...profile, serviceIds: Array.from(new Set([...profile.serviceIds, service.id])) }
      )));
      setSalonServices(expandSalonServiceMenu(nextServiceCatalog, serviceAssignments));
      return { saved: true };
    }
    if (workspaceStorage.mode !== 'forge') {
      return {
        saved: false,
        message: workspaceStorage.mode === 'loading'
          ? 'The saved salon workspace is still loading. Try again in a moment.'
          : workspaceStorage.error || 'Salon workspace saving is unavailable.',
      };
    }
    try {
      const { invoke } = await import('@forge/bridge');
      await invoke('saveSalonServiceCatalog', { service });
      setServiceCatalog(nextServiceCatalog);
      setServiceBookingProfiles((profiles) => profiles.map((profile) => (
        profile.hasSavedPreferences
          || serviceAssignments.some((assignment) => assignment.stylistId === profile.stylistId)
          ? profile
          : { ...profile, serviceIds: Array.from(new Set([...profile.serviceIds, service.id])) }
      )));
      setSalonServices(expandSalonServiceMenu(nextServiceCatalog, serviceAssignments));
      setWorkspaceStorage((current) => ({
        ...current,
        hasSavedServiceMenu: true,
        error: '',
      }));
      return { saved: true };
    } catch (saveError) {
      const message = getErrorMessage(saveError, 'Could not save this salon catalog service.');
      setWorkspaceStorage((current) => ({ ...current, error: message }));
      return { saved: false, message };
    }
  };

  const setServiceStylistAssignment = async (serviceId, stylistId, assigned) => {
    const service = serviceCatalog.find((item) => item.id === serviceId);
    const stylist = stylists.find((item) => item.id === stylistId);
    if (!service || !stylist) {
      return { saved: false, message: 'Choose a saved service and active stylist.' };
    }
    const nextAssignments = serviceAssignments.filter((assignment) => !(
      assignment.serviceId === serviceId && assignment.stylistId === stylistId
    ));
    if (assigned) {
      nextAssignments.push({
        serviceId,
        stylistId,
        stylistName: stylist.name,
      });
    }
    if (workspaceStorage.mode === 'browser-preview') {
      const result = saveBrowserServiceWorkspace({
        hasSavedServiceMenu: true,
        serviceAssignments: nextAssignments,
      });
      if (!result.saved) {
        return result;
      }
    } else if (workspaceStorage.mode === 'forge') {
      try {
        const { invoke } = await import('@forge/bridge');
        await invoke('setSalonServiceAssignment', {
          serviceId,
          stylistId,
          stylistName: stylist.name,
          assigned,
        });
      } catch (saveError) {
        const message = getErrorMessage(saveError, 'Could not update this stylist assignment.');
        setWorkspaceStorage((current) => ({ ...current, error: message }));
        return { saved: false, message };
      }
    } else {
      return {
        saved: false,
        message: workspaceStorage.mode === 'loading'
          ? 'The saved salon workspace is still loading. Try again in a moment.'
          : workspaceStorage.error || 'Salon workspace saving is unavailable.',
      };
    }
    setServiceAssignments(nextAssignments);
    setSalonServices(expandSalonServiceMenu(serviceCatalog, nextAssignments));
    setWorkspaceStorage((current) => ({
      ...current,
      hasSavedServiceMenu: true,
      error: '',
    }));
    return { saved: true };
  };

  const setAllServiceStylistAssignments = async (serviceId, assigned) => {
    const service = serviceCatalog.find((item) => item.id === serviceId);
    if (!service || !Number.isFinite(service.price)
      || !Number.isInteger(service.durationMinutes)) {
      return { saved: false, message: 'Set this service price and duration before assigning it.' };
    }
    const nextServiceAssignments = serviceAssignments.filter(
      (assignment) => assignment.serviceId !== serviceId
    );
    const targetAssignments = assigned
      ? stylists.map((stylist) => ({
        serviceId,
        stylistId: stylist.id,
        stylistName: stylist.name,
      }))
      : [];
    const nextAssignments = [...nextServiceAssignments, ...targetAssignments];
    if (workspaceStorage.mode === 'browser-preview') {
      const result = saveBrowserServiceWorkspace({
        hasSavedServiceMenu: true,
        serviceAssignments: nextAssignments,
      });
      if (!result.saved) {
        return result;
      }
    } else if (workspaceStorage.mode === 'forge') {
      try {
        const { invoke } = await import('@forge/bridge');
        await invoke('setSalonServiceAssignments', {
          serviceId,
          assignments: targetAssignments.map(({ stylistId, stylistName }) => ({
            stylistId,
            stylistName,
          })),
        });
      } catch (saveError) {
        const message = getErrorMessage(saveError, 'Could not update all employee assignments.');
        setWorkspaceStorage((current) => ({ ...current, error: message }));
        return { saved: false, message };
      }
    } else {
      return {
        saved: false,
        message: workspaceStorage.mode === 'loading'
          ? 'The saved salon workspace is still loading. Try again in a moment.'
          : workspaceStorage.error || 'Salon workspace saving is unavailable.',
      };
    }
    setServiceAssignments(nextAssignments);
    setSalonServices(expandSalonServiceMenu(serviceCatalog, nextAssignments));
    setWorkspaceStorage((current) => ({
      ...current,
      hasSavedServiceMenu: true,
      error: '',
    }));
    return { saved: true };
  };

  const deleteServiceCatalogEntry = async (serviceId) => {
    const nextServiceCatalog = serviceCatalog.filter((service) => service.id !== serviceId);
    const nextAssignments = serviceAssignments.filter(
      (assignment) => assignment.serviceId !== serviceId
    );
    const nextBookingProfiles = serviceBookingProfiles.map((profile) => ({
      ...profile,
      serviceIds: profile.serviceIds.filter((id) => id !== serviceId),
    }));
    const deletedService = serviceCatalog.find((service) => service.id === serviceId);
    const matchingPreset = deletedService
      ? PREWRITTEN_SALON_SERVICES.find((preset) => (
        preset.id === serviceId
        || preset.name.toLowerCase() === deletedService.name.toLowerCase()
      ))
      : null;
    const nextRemovedPresetIds = matchingPreset
      ? Array.from(new Set([...removedPrewrittenServiceIds, matchingPreset.id]))
      : removedPrewrittenServiceIds;
    if (workspaceStorage.mode === 'browser-preview') {
      const result = saveBrowserServiceWorkspace({
        hasSavedServiceMenu: true,
        serviceCatalog: nextServiceCatalog,
        serviceAssignments: nextAssignments,
        serviceBookingProfiles: nextBookingProfiles,
        removedPrewrittenServiceIds: nextRemovedPresetIds,
      });
      if (!result.saved) {
        return result;
      }
    } else if (workspaceStorage.mode === 'forge') {
      try {
        const { invoke } = await import('@forge/bridge');
        await invoke('removeSalonServiceFromCatalog', { serviceId });
      } catch (saveError) {
        const message = getErrorMessage(saveError, 'Could not remove this catalog service.');
        setWorkspaceStorage((current) => ({ ...current, error: message }));
        return { saved: false, message };
      }
    } else {
      return {
        saved: false,
        message: workspaceStorage.mode === 'loading'
          ? 'The saved salon workspace is still loading. Try again in a moment.'
          : workspaceStorage.error || 'Salon workspace saving is unavailable.',
      };
    }
    setServiceCatalog(nextServiceCatalog);
    setServiceBookingProfiles(nextBookingProfiles);
    setServiceAssignments(nextAssignments);
    setSalonServices(expandSalonServiceMenu(nextServiceCatalog, nextAssignments));
    setRemovedPrewrittenServiceIds(nextRemovedPresetIds);
    setWorkspaceStorage((current) => ({
      ...current,
      hasSavedServiceMenu: true,
      error: '',
    }));
    return { saved: true };
  };

  const saveDashboardConfig = async (nextConfig) => {
    if (workspaceStorage.mode === 'loading') {
      return { saved: false, message: 'The salon workspace is still loading. Try again shortly.' };
    }
    if (workspaceStorage.mode === 'unavailable') {
      return {
        saved: false,
        message: workspaceStorage.error || 'Salon dashboard settings are unavailable.',
      };
    }
    let validatedConfig;
    try {
      validatedConfig = validateSalonDashboardConfig(nextConfig);
    } catch (validationError) {
      return {
        saved: false,
        message: getErrorMessage(validationError, 'The dashboard layout is incomplete.'),
      };
    }
    const nextModules = {
      inventory: validatedConfig.enabledSections.inventory,
      retail: validatedConfig.enabledSections.retail,
    };
    if (workspaceStorage.mode === 'browser-preview') {
      const result = saveBrowserServiceWorkspace({ dashboardConfig: validatedConfig });
      if (!result.saved) {
        return result;
      }
      setDashboardConfig(validatedConfig);
      setLiveDashboardConfig(validatedConfig);
      setActiveModules(nextModules);
      return { saved: true, dashboardConfig: validatedConfig };
    }
    try {
      const { invoke } = await import('@forge/bridge');
      const savedConfig = validateSalonDashboardConfig(
        await invoke('saveSalonDashboardConfig', validatedConfig)
      );
      setDashboardConfig(savedConfig);
      setLiveDashboardConfig(savedConfig);
      setActiveModules({
        inventory: savedConfig.enabledSections.inventory,
        retail: savedConfig.enabledSections.retail,
      });
      setWorkspaceStorage((current) => ({ ...current, error: '' }));
      return { saved: true, dashboardConfig: savedConfig };
    } catch (saveError) {
      const message = getErrorMessage(saveError, 'Could not save the salon dashboard layout.');
      setWorkspaceStorage((current) => ({ ...current, error: message }));
      return { saved: false, message };
    }
  };

  const navigateTo = (sectionId) => {
    if (workspaceStorage.role === 'receptionist'
      && ['clients', 'inventory', 'retail', 'promotions'].includes(sectionId)) {
      return;
    }
    if (workspaceStorage.role === 'stylist'
      && ['inventory', 'retail'].includes(sectionId)) {
      return;
    }
    if (sections.some((section) => section.id === sectionId)
      && !liveDashboardConfig.enabledSections[sectionId]) {
      return;
    }
    setActiveSection(sectionId);
  };

  const saveConfiguredDashboard = async (nextConfig) => {
    const result = await saveDashboardConfig(nextConfig);
    if (result.saved
      && sections.some((section) => section.id === activeSection)
      && !result.dashboardConfig.enabledSections[activeSection]) {
      setActiveSection('salon');
    }
    return result;
  };

  const getRetailReservedQuantity = (inventoryItemId) => {
    const pendingRequestQuantity = promotionBookingRequests
      .filter((request) => request.status === 'Pending confirmation')
      .reduce((total, request) => (
        total + (request.retailItems || [])
          .filter((item) => item.inventoryItemId === inventoryItemId)
          .reduce((quantity, item) => quantity + item.quantity, 0)
      ), 0);
    const confirmedAppointmentQuantity = appointments
      .filter((appointment) => appointment.retailPaymentStatus === 'Due in person')
      .reduce((total, appointment) => (
        total + (appointment.retailItems || [])
          .filter((item) => item.inventoryItemId === inventoryItemId)
          .reduce((quantity, item) => quantity + item.quantity, 0)
      ), 0);
    return pendingRequestQuantity + confirmedAppointmentQuantity;
  };

  const getAvailableRetailQuantity = (inventoryItemId) => {
    const item = inventoryItems.find((inventoryItem) => inventoryItem.id === inventoryItemId);
    return item
      ? Math.max(0, item.unopenedPackages - getRetailReservedQuantity(inventoryItemId))
      : 0;
  };

  const addRetailProduct = async (product) => {
    if (!['forge', 'browser-preview'].includes(workspaceStorage.mode)) {
      return { created: false, message: workspaceStorage.error || 'Salon workspace saving is unavailable.' };
    }
    const inventoryItem = inventoryItems.find((item) => item.id === product.inventoryItemId);
    if (!inventoryItem) {
      return { created: false, message: 'Choose a product that exists in Inventory.' };
    }
    if (retailProducts.some((item) => item.inventoryItemId === product.inventoryItemId)) {
      return { created: false, message: 'This inventory product already has a retail listing.' };
    }
    if (!Number.isFinite(product.price) || product.price <= 0) {
      return { created: false, message: 'Enter a retail price greater than zero.' };
    }

    const record = {
      id: `retail-${product.inventoryItemId}`,
      inventoryItemId: product.inventoryItemId,
      price: product.price,
      description: product.description,
      isListed: true,
    };

    try {
      let savedProduct = record;
      if (workspaceStorage.mode === 'forge') {
        const { invoke } = await import('@forge/bridge');
        savedProduct = await invoke('saveSalonFeatureRecord', {
          collection: 'retailProducts',
          record,
        });
      }
      setRetailProducts((current) => [
        savedProduct,
        ...current.filter((item) => item.inventoryItemId !== product.inventoryItemId),
      ]);
      return { created: true };
    } catch (error) {
      return {
        created: false,
        message: getErrorMessage(error, 'Could not save this retail product.'),
      };
    }
  };

  const updateRetailProduct = async (inventoryItemId, updates) => {
    if (!['forge', 'browser-preview'].includes(workspaceStorage.mode)) return false;
    const existing = retailProducts.find((item) => item.inventoryItemId === inventoryItemId);
    if (!existing) return false;
    if (Object.prototype.hasOwnProperty.call(updates, 'price')
      && (!Number.isFinite(updates.price) || updates.price <= 0)) return false;

    try {
      let savedProduct = { ...existing, ...updates };
      if (workspaceStorage.mode === 'forge') {
        const { invoke } = await import('@forge/bridge');
        savedProduct = await invoke('saveSalonFeatureRecord', {
          collection: 'retailProducts',
          record: savedProduct,
        });
      }
      setRetailProducts((current) => current.map((item) =>
        item.inventoryItemId === inventoryItemId ? savedProduct : item
      ));
      return true;
    } catch (error) {
      console.error('Could not save retail product:', error);
      return false;
    }
  };
  const addPromotionBookingRequest = async (bookingRequest) => {
    const email = bookingRequest.email.trim().toLowerCase();
    const catalogService = bookingRequest.serviceOfferingId
      ? serviceCatalog.find((service) => service.id === bookingRequest.serviceOfferingId)
      : null;
    const bookingProfile = serviceBookingProfiles.find(
      (profile) => profile.stylistId === bookingRequest.stylistId
    );
    const serviceOffering = catalogService && bookingProfile
      && bookingProfile.serviceIds.includes(catalogService.id)
      ? {
        ...catalogService,
        stylistId: bookingRequest.stylistId,
        stylistName: bookingProfile.stylistName,
      }
      : null;
    if (bookingRequest.serviceOfferingId && !serviceOffering) {
      return {
        created: false,
        message: 'That service price is no longer available. Refresh the menu and choose again.',
      };
    }
    if (!bookingRequest.promotionId && !serviceOffering) {
      return {
        created: false,
        message: 'Choose a service from the salon menu before requesting a booking.',
      };
    }
    if (serviceOffering && workspaceStorage.mode === 'loading') {
      return {
        created: false,
        message: 'The saved salon workspace is still loading. Try again in a moment.',
      };
    }
    if (serviceOffering && workspaceStorage.mode === 'unavailable') {
      return {
        created: false,
        message: workspaceStorage.error || 'Salon workspace saving is unavailable.',
      };
    }
    const serviceStylist = serviceOffering
      ? stylists.find((stylist) => stylist.id === serviceOffering.stylistId)
        || (serviceOffering.stylistName
          ? { id: serviceOffering.stylistId, name: serviceOffering.stylistName }
          : null)
      : null;
    if (serviceOffering && !serviceStylist) {
      return {
        created: false,
        message: 'This service no longer has an active employee. Update the salon menu before booking.',
      };
    }
    if (!isValidAppointmentDateTime(bookingRequest.date, bookingRequest.time)) {
      return {
        created: false,
        message: 'Choose a valid booking date and time.',
      };
    }
    if (hasAppointmentOverlap([...appointments, ...pendingBookingRequests], {
      date: bookingRequest.date,
      time: bookingRequest.time,
      durationMinutes: serviceOffering
        ? serviceOffering.durationMinutes
        : bookingRequest.durationMinutes,
      stylistId: bookingRequest.stylistId,
    })) {
      return {
        created: false,
        message: 'This employee already has an appointment or pending booking request during that time. Choose another date or time.',
      };
    }
    const hasRedeemed = Boolean(bookingRequest.promotionId) && promotionUsage.some((usage) => (
      usage.promotionId === bookingRequest.promotionId && usage.email === email
    ));
    if (hasRedeemed) {
      return {
        created: false,
        message: 'This email has already redeemed this offer after a completed appointment.',
      };
    }

    const alreadyBooked = Boolean(bookingRequest.promotionId) && appointments.some((appointment) => (
      appointment.promotionId === bookingRequest.promotionId
      && (appointment.redemptionEmail || '').toLowerCase() === email
    ));
    if (alreadyBooked) {
      return {
        created: false,
        message: 'There is already a confirmed booking for this offer and email.',
      };
    }

    const alreadyPending = promotionBookingRequests.some((request) => (
      request.email.toLowerCase() === email
      && request.status === 'Pending confirmation'
      && (bookingRequest.promotionId
        ? request.promotionId === bookingRequest.promotionId
        : !request.promotionId
          && request.service === bookingRequest.service
          && request.stylistId === bookingRequest.stylistId
          && request.date === bookingRequest.date
          && request.time === bookingRequest.time)
    ));
    if (alreadyPending) {
      return {
        created: false,
        message: 'A request for this offer and email is already awaiting salon confirmation.',
      };
    }

    const serviceAddOnId = bookingRequest.serviceAddOnId || '';
    const serviceAddOn = sampleBookingAddOns.find((addOn) => addOn.id === serviceAddOnId);
    if (serviceAddOnId && !serviceAddOn) {
      return {
        created: false,
        message: 'That service add-on is no longer available. Refresh the booking form and try again.',
      };
    }

    const requestedQuantities = new Map();
    for (const requestedItem of bookingRequest.retailItems || []) {
      const retailProduct = retailProducts.find(
        (product) => product.inventoryItemId === requestedItem.inventoryItemId && product.isListed
      );
      const quantity = Number(requestedItem.quantity);
      if (!retailEnabled || !retailProduct || !Number.isInteger(quantity) || quantity <= 0) {
        return {
          created: false,
          message: 'One of the selected retail products is no longer available to reserve.',
        };
      }
      requestedQuantities.set(
        requestedItem.inventoryItemId,
        (requestedQuantities.get(requestedItem.inventoryItemId) || 0) + quantity
      );
    }
    for (const [inventoryItemId, quantity] of requestedQuantities.entries()) {
      if (quantity > getAvailableRetailQuantity(inventoryItemId)) {
        const item = inventoryItems.find((inventoryItem) => inventoryItem.id === inventoryItemId);
        return {
          created: false,
          message: `Only ${getAvailableRetailQuantity(inventoryItemId)} ${item ? item.product : 'product'} package(s) remain available.`,
        };
      }
    }

    const reservedRetailItems = Array.from(requestedQuantities.entries()).map(
      ([inventoryItemId, quantity]) => {
        const retailProduct = retailProducts.find((product) => (
          product.inventoryItemId === inventoryItemId
        ));
        const inventoryItem = inventoryItems.find((item) => item.id === inventoryItemId);
        return {
          inventoryItemId,
          productName: `${inventoryItem.brandLine ? `${inventoryItem.brandLine} · ` : ''}${inventoryItem.product}`,
          quantity,
          unitPrice: retailProduct.price,
        };
      }
    );
    if (serviceOffering && workspaceStorage.mode === 'forge') {
      if (reservedRetailItems.length) {
        return {
          created: false,
          message: 'Retail reservations are still a preview feature. Remove the retail products to save this service booking.',
        };
      }
      try {
        const { invoke } = await import('@forge/bridge');
        const request = await invoke('createSalonServiceBooking', {
          name: bookingRequest.name.trim(),
          email,
          phone: bookingRequest.phone.trim(),
          date: bookingRequest.date,
          time: bookingRequest.time,
          serviceOfferingId: serviceOffering.id,
          stylistId: serviceOffering.stylistId,
          stylistName: serviceOffering.stylistName,
          serviceAddOnId,
          note: bookingRequest.note.trim(),
        });
        setPromotionBookingRequests((currentRequests) => [request, ...currentRequests]);
        addPreviewNotification(
          'booking-request',
          'New booking request',
          `${request.name} requested ${request.service} ($${request.servicePrice.toFixed(2)})`
            + `${request.serviceAddOn
              ? ` with ${request.serviceAddOn.name} (+$${request.serviceAddOn.price.toFixed(2)})`
              : ''} with ${request.stylistName}.`
        );
        setWorkspaceStorage((current) => ({ ...current, error: '' }));
        return { created: true, id: request.id };
      } catch (requestError) {
        const message = getErrorMessage(requestError, 'Could not save this booking request.');
        setWorkspaceStorage((current) => ({ ...current, error: message }));
        return { created: false, message };
      }
    }
    const request = {
      ...bookingRequest,
      email,
      service: serviceOffering ? serviceOffering.name : bookingRequest.service,
      servicePrice: serviceOffering ? serviceOffering.price : bookingRequest.servicePrice,
      durationMinutes: serviceOffering
        ? serviceOffering.durationMinutes
        : bookingRequest.durationMinutes,
      stylistName: serviceStylist ? serviceStylist.name : bookingRequest.stylistName,
      promotionId: bookingRequest.promotionId || null,
      serviceAddOn: serviceAddOn
        ? { id: serviceAddOn.id, name: serviceAddOn.name, price: serviceAddOn.price }
        : null,
      retailItems: reservedRetailItems,
      fulfillmentMethod: reservedRetailItems.length ? 'Salon pickup' : '',
      retailPaymentStatus: reservedRetailItems.length ? 'Due in person' : '',
      requestSource: serviceOffering ? 'service-menu' : 'promotion-preview',
      id: `preview-promotion-request-${Date.now()}`,
      status: 'Pending confirmation',
      requestedAt: new Date().toISOString(),
    };
    if (serviceOffering) {
      const currentServiceRequests = promotionBookingRequests.filter((item) => (
        Boolean(item.serviceOfferingId) && !item.promotionId
      ));
      const result = saveBrowserServiceWorkspace({
        hasSavedServiceMenu: true,
        serviceMenu: salonServices.map((service) => ({
          ...service,
          stylistName: stylists.find((stylist) => stylist.id === service.stylistId)?.name
            || service.stylistName
            || '',
        })),
        bookingRequests: [request, ...currentServiceRequests],
      });
      if (!result.saved) {
        return { created: false, message: result.message };
      }
    }
    setPromotionBookingRequests((currentRequests) => [request, ...currentRequests]);
    addPreviewNotification(
      reservedRetailItems.length ? 'retail-reservation' : 'booking-request',
      reservedRetailItems.length ? 'Retail reservation request' : 'New booking request',
      `${request.name} requested ${request.service}${Number.isFinite(request.servicePrice)
        ? ` ($${request.servicePrice.toFixed(2)})`
        : ''}${request.serviceAddOn
        ? ` with ${request.serviceAddOn.name} (+$${request.serviceAddOn.price.toFixed(2)})`
        : ''} with ${request.stylistName}.${reservedRetailItems.length
        ? ` They also reserved ${reservedRetailItems.length} product type(s) for pickup.`
        : ''}`
    );
    return { created: true, id: request.id };
  };

  const createCollaborationRequest = async (payload) => {
    if (workspaceStorage.mode !== 'forge') {
      return {
        created: false,
        message: 'Save a collaboration request from the connected salon workspace.',
      };
    }
    try {
      const { invoke } = await import('@forge/bridge');
      const result = await invoke('createSalonCollaborationRequest', payload);
      setCollaborationWorkspace((current) => ({
        ...current,
        requests: mergeById(current.requests, [result.request]),
        error: '',
      }));
      return { created: true };
    } catch (requestError) {
      const message = getErrorMessage(requestError, 'Could not save this collaboration request.');
      setCollaborationWorkspace((current) => ({ ...current, error: message }));
      return { created: false, message };
    }
  };

  const respondToCollaborationRequest = async (requestId, payload) => {
    if (workspaceStorage.mode !== 'forge') {
      return {
        updated: false,
        message: 'Respond to collaboration requests from the connected salon workspace.',
      };
    }
    try {
      const { invoke } = await import('@forge/bridge');
      const result = await invoke('respondToSalonCollaborationRequest', {
        requestId,
        ...payload,
      });
      setCollaborationWorkspace((current) => ({
        ...current,
        requests: mergeById(current.requests, [result.request]),
        offers: result.offer ? mergeById(current.offers, [result.offer]) : current.offers,
        error: '',
      }));
      if (result.notifications && result.notifications.length) {
        const accountNotifications = result.notifications.filter(
          (notification) => notification.accountId === collaborationWorkspace.currentAccountId
        );
        setNotifications((current) => mergeById(current, accountNotifications));
        setCollaborationWorkspace((current) => ({
          ...current,
          notifications: mergeById(current.notifications || [], accountNotifications),
        }));
      }
      return { updated: true };
    } catch (responseError) {
      const message = getErrorMessage(responseError, 'Could not save the collaboration response.');
      setCollaborationWorkspace((current) => ({ ...current, error: message }));
      return { updated: false, message };
    }
  };

  const createCollaborationBookingRequest = async (payload) => {
    if (workspaceStorage.mode !== 'forge') {
      return {
        created: false,
        message: 'Save collaboration booking requests from the connected salon workspace.',
      };
    }
    try {
      const { invoke } = await import('@forge/bridge');
      const request = await invoke('createSalonCollaborationBooking', payload);
      setPromotionBookingRequests((currentRequests) => mergeById(
        currentRequests,
        [request]
      ));
      setWorkspaceStorage((current) => ({ ...current, error: '' }));
      return { created: true, id: request.id };
    } catch (requestError) {
      const message = getErrorMessage(
        requestError,
        'Could not save this collaboration booking request.'
      );
      setWorkspaceStorage((current) => ({ ...current, error: message }));
      return { created: false, message };
    }
  };

  const respondToPromotionBookingRequest = async (requestId, response, pricingPayload = {}) => {
    if (response !== 'Confirmed' && response !== 'Declined') {
      return { updated: false, message: 'Choose a valid response for this request.' };
    }
    const request = promotionBookingRequests.find((item) => item.id === requestId);
    if (!request || request.status !== 'Pending confirmation') {
      return { updated: false, message: 'This request has already been handled or is no longer available.' };
    }
    if (response === 'Confirmed' && request.promotionId && appointments.some((appointment) => (
      appointment.promotionId === request.promotionId
      && (appointment.redemptionEmail || '').toLowerCase() === request.email.toLowerCase()
    ))) {
      return { updated: false, message: 'This promotion already has a confirmed booking for that email.' };
    }

    const isServiceBooking = Boolean(request.serviceOfferingId && !request.promotionId);
    const otherPendingRequests = pendingBookingRequests.filter((item) => item.id !== request.id);
    if (response === 'Confirmed'
      && hasAppointmentOverlap([...appointments, ...otherPendingRequests], request)) {
      return {
        updated: false,
        message: 'This time now overlaps another appointment or pending booking request for that employee. Choose another date or time.',
      };
    }
    if (isServiceBooking && workspaceStorage.mode === 'loading') {
      return { updated: false, message: 'The saved salon workspace is still loading. Try again in a moment.' };
    }
    if (isServiceBooking && workspaceStorage.mode === 'unavailable') {
      return {
        updated: false,
        message: workspaceStorage.error || 'Salon workspace saving is unavailable.',
      };
    }

    if (isServiceBooking && workspaceStorage.mode === 'forge') {
      try {
        const { invoke } = await import('@forge/bridge');
        const result = await invoke('respondToSalonServiceBooking', {
          requestId,
          response,
          appointmentPricing: pricingPayload.appointmentPricing || null,
        });
        setPromotionBookingRequests((currentRequests) => currentRequests.map((item) => (
          item.id === requestId ? result.request : item
        )));
        if (result.appointment) {
          setAppointments((currentAppointments) => mergeById(
            currentAppointments,
            [result.appointment]
          ));
        }
        if (result.client) {
          setClients((currentClients) => mergeClientsByEmail(currentClients, [result.client]));
        }
        setWorkspaceStorage((current) => ({ ...current, error: '' }));
        return { updated: true };
      } catch (responseError) {
        const message = getErrorMessage(responseError, 'Could not save this booking response.');
        setWorkspaceStorage((current) => ({ ...current, error: message }));
        return { updated: false, message };
      }
    }

    const updatedRequest = {
      ...request,
      status: response,
      respondedAt: new Date().toISOString(),
    };
    let client = null;
    let appointment = null;
    if (response === 'Confirmed') {
      const existingClient = clients.find(
        (item) => item.email.toLowerCase() === request.email.toLowerCase()
      );
      client = existingClient || {
        id: `preview-promotion-client-${Date.now()}-${clients.length}`,
        name: request.name,
        initials: request.name
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part.charAt(0).toUpperCase())
          .join(''),
        email: request.email,
        phone: request.phone,
        birthday: '',
        clientSince: new Date().toLocaleDateString(undefined, {
          month: 'long',
          year: 'numeric',
        }),
        lastVisit: 'No visits yet',
        preference: '',
        history: [],
        serviceBookingClient: isServiceBooking,
      };
      appointment = {
        id: `preview-promotion-appointment-${request.id}`,
        ...(isServiceBooking ? { serviceBookingRequestId: request.id } : {}),
        clientId: client.id,
        date: request.date,
        time: request.time,
        service: request.service,
        durationMinutes: request.durationMinutes,
        status: 'Confirmed',
        notes: `${request.promotionId
          ? `Promotion booking: ${request.promotionTitle}.`
          : `Service menu booking at $${Number(request.servicePrice).toFixed(2)}.`} ${request.note || ''}`.trim(),
        stylistId: request.stylistId,
        stylistName: request.stylistName,
        promotionId: request.promotionId,
        promotionTitle: request.promotionTitle,
        redemptionEmail: request.email.toLowerCase(),
        servicePrice: request.servicePrice,
        serviceAddOn: request.serviceAddOn,
        retailItems: request.retailItems || [],
        retailFulfillmentMethod: request.fulfillmentMethod || '',
        retailPaymentStatus: request.retailPaymentStatus || '',
        tracksInventory: false,
        formulaItems: [],
      };
    }

    if (isServiceBooking && workspaceStorage.mode === 'browser-preview') {
      const nextRequests = [
        updatedRequest,
        ...promotionBookingRequests.filter((item) => (
          item.id !== requestId
          && Boolean(item.serviceOfferingId)
          && !item.promotionId
        )),
      ];
      const nextAppointments = [
        ...(appointment ? [appointment] : []),
        ...appointments.filter((item) => Boolean(item.serviceBookingRequestId)),
      ];
      const nextClients = [
        ...(client && client.serviceBookingClient ? [client] : []),
        ...clients.filter((item) => Boolean(item.serviceBookingClient)
          && (!client || item.id !== client.id)),
      ];
      const result = saveBrowserServiceWorkspace({
        hasSavedServiceMenu: true,
        serviceMenu: salonServices.map((service) => ({
          ...service,
          stylistName: stylists.find((stylist) => stylist.id === service.stylistId)?.name
            || service.stylistName
            || '',
        })),
        bookingRequests: nextRequests,
        appointments: nextAppointments,
        clients: nextClients,
      });
      if (!result.saved) {
        return { updated: false, message: result.message };
      }
    }

    setPromotionBookingRequests((currentRequests) => currentRequests.map((item) => (
      item.id === requestId ? updatedRequest : item
    )));
    if (appointment) {
      setAppointments((currentAppointments) => mergeById(currentAppointments, [appointment]));
    }
    if (client && !clients.some((item) => item.id === client.id)) {
      setClients((currentClients) => [client, ...currentClients]);
    }
    return { updated: true };
  };

  const saveInventoryHistoryEntry = (entry) => {
    setInventoryHistory((currentHistory) => [
      entry,
      ...currentHistory.filter((historyEntry) => historyEntry.id !== entry.id),
    ]);

    if (workspaceStorage.mode !== 'forge') return;

    saveSalonRecord('inventoryHistory', entry, 'forge')
      .then((savedEntry) => {
        setInventoryHistory((currentHistory) => mergeById(currentHistory, [savedEntry]));
        setInventoryHistoryError('');
      })
      .catch((saveError) => {
        const message = saveError?.message
          || 'Inventory changed, but its history could not be saved.';
        setInventoryHistoryError(message);
        console.error('Failed to save inventory history:', saveError);
      });
  };
  const addInventoryItem = async (item) => {
    if (workspaceStorage.mode === 'browser-preview') {
      const previewItem = { ...item, id: `preview-inventory-${Date.now()}-${Math.random().toString(36).slice(2)}` };
      setInventoryItems((currentItems) => [previewItem, ...currentItems]);
      saveInventoryHistoryEntry({
id: `stock-entry-${Date.now()}`,
        type: 'added',
        at: new Date().toISOString(),
        productName: `${item.brandLine ? `${item.brandLine} · ` : ''}${item.product}`,
        detail: 'Starting stock recorded',
        amount: (item.unopenedPackages * item.packageSize) + item.openedRemainder,
        unit: item.packageUnit,
});
      return;
    }
    if (workspaceStorage.mode !== 'forge') {
      return workspaceStorage.error || 'Salon workspace saving is unavailable.';
    }

    try {
      const { invoke } = await import('@forge/bridge');
      const savedItem = await invoke('saveInventoryItem', item);
      setInventoryItems((currentItems) => [savedItem, ...currentItems]);
      saveInventoryHistoryEntry({
id: `stock-entry-${Date.now()}`,
        type: 'added',
        at: new Date().toISOString(),
        productName: `${item.brandLine ? `${item.brandLine} · ` : ''}${item.product}`,
        detail: 'Starting stock recorded',
        amount: (item.unopenedPackages * item.packageSize) + item.openedRemainder,
        unit: item.packageUnit,
});
    } catch (err) {
      console.error('Failed to save inventory item:', err);
      return getErrorMessage(err, 'Could not save this inventory item.');
    }
  };

  const adjustUnopenedPackages = async (itemId, adjustment) => {
    const item = inventoryItems.find((currentItem) => currentItem.id === itemId);
    if (!item || (adjustment < 0 && item.unopenedPackages === 0)) {
      return;
    }
    if (adjustment < 0
      && item.unopenedPackages - 1 < getRetailReservedQuantity(itemId)) {
      return 'That package is reserved for a pending appointment. Handle the reservation before reducing stock.';
    }

    if (workspaceStorage.mode === 'browser-preview') {
      setInventoryItems((currentItems) => currentItems.map((currentItem) => (
        currentItem.id === itemId
          ? { ...currentItem, unopenedPackages: Math.max(0, currentItem.unopenedPackages + adjustment) }
          : currentItem
      )));
      saveInventoryHistoryEntry({
id: `stock-adjustment-${Date.now()}`,
        type: 'adjustment',
        at: new Date().toISOString(),
        productName: `${item.brandLine ? `${item.brandLine} · ` : ''}${item.product}`,
        detail: `${adjustment > 0 ? 'Added' : 'Removed'} ${Math.abs(adjustment)} unopened package${Math.abs(adjustment) === 1 ? '' : 's'}`,
        amount: Math.abs(adjustment) * item.packageSize,
        unit: item.packageUnit,
});
      return null;
    }
    if (workspaceStorage.mode !== 'forge') {
      return workspaceStorage.error || 'Salon workspace saving is unavailable.';
    }

    try {
      const { invoke } = await import('@forge/bridge');
      const newUnopenedPackages = Math.max(0, item.unopenedPackages + adjustment);
      await invoke('updateInventoryItemQuantity', {
        itemId,
        unopenedPackages: newUnopenedPackages,
      });
      setInventoryItems((currentItems) => currentItems.map((currentItem) => (
        currentItem.id === itemId
          ? { ...currentItem, unopenedPackages: newUnopenedPackages }
          : currentItem
      )));
      saveInventoryHistoryEntry({
id: `stock-adjustment-${Date.now()}`,
        type: 'adjustment',
        at: new Date().toISOString(),
        productName: `${item.brandLine ? `${item.brandLine} · ` : ''}${item.product}`,
        detail: `${adjustment > 0 ? 'Added' : 'Removed'} ${Math.abs(adjustment)} unopened package${Math.abs(adjustment) === 1 ? '' : 's'}`,
        amount: Math.abs(adjustment) * item.packageSize,
        unit: item.packageUnit,
});
      return null;
    } catch (err) {
      console.error('Failed to update inventory quantity:', err);
      return 'Could not update inventory.';
    }
  };

  const saveAppointmentFormula = (appointmentId, formulaItems) => {
    setAppointments((currentAppointments) => currentAppointments.map((appointment) => (
      appointment.id === appointmentId && appointment.status !== 'Completed'
        ? {
          ...appointment,
          formulaItems,
        }
        : appointment
    )));
  };

  const saveAppointmentClientComment = (appointmentId, comment, visibility) => {
    const appointment = appointments.find((item) => item.id === appointmentId);
    const normalizedComment = typeof comment === 'string' ? comment.trim() : '';
    if (!appointment || appointment.status !== 'Completed') {
      return 'Client comments can only be added to completed appointments.';
    }
    if (!normalizedComment || normalizedComment.length > 1000) {
      return 'Enter a comment of 1,000 characters or fewer.';
    }
    if (visibility !== 'private' && visibility !== 'public') {
      return 'Choose whether this comment is private or public.';
    }

    const timestamp = new Date().toISOString();
    setAppointments((currentAppointments) => currentAppointments.map((item) => (
      item.id === appointmentId
        ? {
          ...item,
          clientComment: normalizedComment,
          clientCommentVisibility: visibility,
          clientCommentAt: timestamp,
        }
        : item
    )));
    return null;
  };

  const markRetailPaid = (appointmentId) => {
    const appointment = appointments.find((item) => item.id === appointmentId);
    if (!appointment || appointment.status === 'Completed'
      || appointment.retailPaymentStatus !== 'Due in person') {
      return 'There are no unpaid retail reservations for this appointment.';
    }

    const reservedQuantityByItem = (appointment.retailItems || []).reduce((quantities, item) => {
      quantities[item.inventoryItemId] = (quantities[item.inventoryItemId] || 0) + item.quantity;
      return quantities;
    }, {});
    for (const [itemId, quantity] of Object.entries(reservedQuantityByItem)) {
      const inventoryItem = inventoryItems.find((item) => item.id === itemId);
      if (!inventoryItem) {
        return 'A reserved retail product is no longer in Inventory.';
      }
      if (inventoryItem.unopenedPackages < getRetailReservedQuantity(itemId)
        || inventoryItem.unopenedPackages < quantity) {
        return `Stock for ${inventoryItem.product} no longer covers all reservations. Review Inventory before taking payment.`;
      }
    }

    const timestamp = new Date().toISOString();
    const client = clients.find((item) => item.id === appointment.clientId);
    const saleItems = (appointment.retailItems || []).map((item) => {
      const inventoryItem = inventoryItems.find((currentItem) => (
        currentItem.id === item.inventoryItemId
      ));
      return {
        productName: item.productName,
        amount: item.quantity,
        unit: inventoryItem && inventoryItem.packageType === 'item' ? 'item(s)' : 'package(s)',
        price: item.unitPrice,
      };
    });

    setInventoryItems((currentItems) => currentItems.map((item) => (
      reservedQuantityByItem[item.id]
        ? { ...item, unopenedPackages: item.unopenedPackages - reservedQuantityByItem[item.id] }
        : item
    )));
    setAppointments((currentAppointments) => currentAppointments.map((item) => (
      item.id === appointmentId
        ? { ...item, retailPaymentStatus: 'Paid in person', retailPaidAt: timestamp }
        : item
    )));
    saveInventoryHistoryEntry({
id: `retail-sale-${appointmentId}`,
      type: 'retail',
      at: timestamp,
      appointmentDate: appointment.date,
      service: 'Retail sale',
      clientName: client ? client.name : 'Unknown client',
      items: saleItems,
});
    return null;
  };

  const releaseRetailReservation = (appointmentId) => {
    const appointment = appointments.find((item) => item.id === appointmentId);
    if (!appointment || appointment.retailPaymentStatus !== 'Due in person') {
      return 'There are no active retail reservations to release.';
    }
    setAppointments((currentAppointments) => currentAppointments.map((item) => (
      item.id === appointmentId
        ? { ...item, retailPaymentStatus: 'Reservation cancelled' }
        : item
    )));
    return null;
  };

  const createManualAppointment = async (payload) => {
    if (workspaceStorage.mode !== 'forge') {
      return {
        created: false,
        message: 'Appointment saving is only available in the connected salon workspace.',
      };
    }
    try {
      const { invoke } = await import('@forge/bridge');
      const result = await invoke('createSalonAppointment', payload);
      if (!result || !result.appointment || !result.client) {
        throw new Error('The saved appointment response was incomplete. Reload the workspace to verify its status.');
      }
      setAppointments((currentAppointments) => mergeById(
        currentAppointments,
        [result.appointment]
      ));
      setClients((currentClients) => mergeClientsByEmail(currentClients, [result.client]));
      setWorkspaceStorage((current) => ({ ...current, error: '' }));
      return { created: true, appointment: result.appointment };
    } catch (createError) {
      const message = getErrorMessage(createError, 'The appointment could not be saved.');
      setWorkspaceStorage((current) => ({ ...current, error: message }));
      return { created: false, message };
    }
  };

  const cancelAppointment = async (appointmentId) => {
    const appointment = appointments.find((item) => item.id === appointmentId);
    if (!appointment) {
      return 'That appointment is no longer available.';
    }
    if (appointment.status === 'Completed') {
      return 'A completed appointment cannot be cancelled.';
    }
    if (appointment.status === 'Cancelled') {
      return 'This appointment is already cancelled.';
    }
    if (workspaceStorage.mode === 'loading') {
      return 'The saved salon workspace is still loading. Try again in a moment.';
    }
    if (workspaceStorage.mode === 'unavailable') {
      return workspaceStorage.error || 'Salon workspace saving is unavailable.';
    }

    const client = clients.find((item) => item.id === appointment.clientId);
    const stylistName = appointment.stylistName || 'the assigned stylist';

    try {
      const timestamp = new Date().toISOString();
      let cancelledAppointment = { ...appointment, status: 'Cancelled', cancelledAt: timestamp };
      let updatedRequests = promotionBookingRequests.map((request) => (
        request.id === appointment.serviceBookingRequestId
          ? { ...request, status: 'Cancelled', respondedAt: timestamp }
          : request
      ));

      if (workspaceStorage.mode === 'forge') {
        const { invoke } = await import('@forge/bridge');
        const cancellation = await invoke('cancelSalonAppointment', { appointmentId });
        if (!cancellation || !cancellation.appointment) {
          throw new Error('The saved cancellation response was incomplete. Reload the workspace to verify its status.');
        }
        cancelledAppointment = cancellation.appointment;
        if (cancellation.request) {
          updatedRequests = updatedRequests.map((request) => (
            request.id === cancellation.request.id ? cancellation.request : request
          ));
        }
        setAppointments((currentAppointments) => mergeById(
          currentAppointments,
          [cancelledAppointment]
        ));
        if (appointment.serviceBookingRequestId) {
          setPromotionBookingRequests(updatedRequests);
        }
        try {
          const delivery = await invoke('sendAppointmentCancellation', { appointmentId });
          if (!delivery.emailSent && !delivery.smsSent) {
            addPreviewNotification(
              'booking-request',
              'Live cancellation delivery unavailable',
              delivery.message || 'Email and text providers are not configured.'
            );
          }
        } catch (deliveryError) {
          addPreviewNotification(
            'booking-request',
            'Cancellation saved; notice delivery failed',
            getErrorMessage(deliveryError, 'The cancellation was saved, but the live client notice could not be sent.')
          );
        }
      } else {
        const updatedAppointments = appointments.map((item) => (
          item.id === appointmentId ? cancelledAppointment : item
        ));
        setAppointments(updatedAppointments);
        setPromotionBookingRequests(updatedRequests);
        saveBrowserServiceWorkspace({
          appointments: updatedAppointments
            .filter((item) => Boolean(item.serviceBookingRequestId)),
          bookingRequests: updatedRequests
            .filter((request) => Boolean(request.serviceOfferingId) && !request.promotionId),
        });
      }

      addPreviewNotification(
        'booking-request',
        'Appointment cancelled',
        `${client ? client.name : 'The client'}'s ${appointment.service} appointment on ${appointment.date} at ${formatTimeAMPM(appointment.time)} was cancelled for ${stylistName}.`
      );
      setInboxMessages((currentMessages) => [{
        id: `cancellation-${appointmentId}-${Date.now()}`,
        clientId: appointment.clientId,
        clientName: client ? client.name : 'Sasso client',
        subject: 'Your appointment was cancelled',
        body: `Your ${appointment.service} appointment on ${appointment.date} at ${formatTimeAMPM(appointment.time)} with ${stylistName} has been cancelled. If you need help rebooking, reply to Sasso Pro.`,
        isRead: false,
        replies: [],
      }, ...currentMessages]);
      return null;
    } catch (cancelError) {
      return getErrorMessage(cancelError, 'The appointment could not be cancelled.');
    }
  };

  const completeAppointment = (appointmentId) => {
    const appointment = appointments.find((currentAppointment) => currentAppointment.id === appointmentId);
    if (!appointment || appointment.status === 'Completed'
      || completedAppointmentIds.current.has(appointmentId)) {
      return 'This appointment has already been completed.';
    }
    if (appointment.retailPaymentStatus === 'Due in person') {
      return 'Mark the reserved retail products paid in person or cancel their reservation before completing this appointment.';
    }

    const tracksInventory = inventoryTrackingEnabled
      && (appointment.formulaItems || []).length > 0;

    const usageByItem = tracksInventory
      ? (appointment.formulaItems || []).reduce((usage, formulaItem) => {
        if (!formulaItem.inventoryItemId) {
          return usage;
        }
        usage[formulaItem.inventoryItemId] = (usage[formulaItem.inventoryItemId] || 0) + formulaItem.amount;
        return usage;
      }, {})
      : {};

    for (const [itemId, amount] of Object.entries(usageByItem)) {
      if (!Number.isFinite(amount) || amount <= 0) {
        return 'The formula contains an invalid amount. Review it before completing.';
      }
      const item = inventoryItems.find((currentItem) => currentItem.id === itemId);
      if (!item) {
        return 'A formula product is no longer in inventory. Review the formula before completing.';
      }
      const available = (item.unopenedPackages * item.packageSize) + item.openedRemainder;
      if (amount > available + 0.000001) {
        return `Not enough ${item.product} in stock. The appointment is still open and nothing was deducted.`;
      }
      const reservedAmount = getRetailReservedQuantity(itemId) * item.packageSize;
      if (available - amount + 0.000001 < reservedAmount) {
        return `Some ${item.product} stock is reserved for retail appointments. The appointment is still open and nothing was deducted.`;
      }
    }
    if (tracksInventory
      && (appointment.formulaItems || []).some((formulaItem) => !formulaItem.inventoryItemId)) {
      return 'Inventory is on, so every formula item must use an Inventory product. Remove manual entries and add tracked products.';
    }

    completedAppointmentIds.current.add(appointmentId);
    const timestamp = new Date().toISOString();
    const client = clients.find((currentClient) => currentClient.id === appointment.clientId);
    const transactionItems = tracksInventory
      ? (appointment.formulaItems || []).map((formulaItem) => ({
      productName: formulaItem.productName,
      amount: formulaItem.amount,
      unit: formulaItem.unit,
      }))
      : [];

    if (tracksInventory) {
      setInventoryItems((currentItems) => currentItems.map((item) => {
        const amountUsed = usageByItem[item.id] || 0;
        if (amountUsed === 0) {
          return item;
        }
        const remaining = Math.max(
          0,
          (item.unopenedPackages * item.packageSize) + item.openedRemainder - amountUsed
        );
        const unopenedPackages = Math.floor((remaining + 0.000001) / item.packageSize);
        const openedRemainder = Math.round(
          (remaining - (unopenedPackages * item.packageSize) + Number.EPSILON) * 1000
        ) / 1000;
        return { ...item, unopenedPackages, openedRemainder };
      }));
    }
    setAppointments((currentAppointments) => currentAppointments.map((currentAppointment) => (
      currentAppointment.id === appointmentId
      ? {
        ...currentAppointment,
        status: 'Completed',
        completedAt: timestamp,
        tracksInventory,
      }
        : currentAppointment
    )));
    if (transactionItems.length) {
      saveInventoryHistoryEntry({
id: `appointment-usage-${appointmentId}`,
        type: 'appointment',
        at: timestamp,
        appointmentDate: appointment.date,
        service: appointment.service,
        clientName: client ? client.name : 'Unknown client',
        items: transactionItems,
});
    }
    return null;
  };
  const isReceptionist = workspaceStorage.role === 'receptionist';
  const isStylist = workspaceStorage.role === 'stylist';
  const canManageSalon = workspaceStorage.role === 'owner'
    || workspaceStorage.role === 'manager';
  const visibleAppointments = isStylist
    ? appointments.filter((appointment) => (
      Array.isArray(appointment.stylistIds)
        ? appointment.stylistIds.includes(workspaceStorage.stylistId)
        : appointment.stylistId === workspaceStorage.stylistId
    ))
    : appointments;
  const visibleClientIds = new Set(visibleAppointments.map((appointment) => appointment.clientId));
  const visibleClients = isStylist
    ? clients.filter((client) => visibleClientIds.has(client.id))
    : clients;
  const visibleStylists = isStylist
    ? stylists.filter((stylist) => stylist.id === workspaceStorage.stylistId)
    : stylists;

  return (
    <div className="app-shell" data-theme={themePreview || userPreferences.theme}>
      <aside className="sidebar">
        <button
          className="brand"
          type="button"
          onClick={() => navigateTo('salon')}
          aria-label="Sasso Pro workspace"
        >
          <span className="brand-mark" aria-hidden="true">s</span>
          <span className="brand-name">
            <span className="brand-title">sasso<span>.</span><small>PRO</small></span>
            <small className="brand-specialty">Cosmetology</small>
          </span>
        </button>

        <div className="workspace-label">PROFESSIONAL WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          <button
            type="button"
            className={`salon-workspace-nav ${activeSection === 'salon' ? 'is-active' : ''}`}
            onClick={() => navigateTo('salon')}
            aria-current={activeSection === 'salon' ? 'page' : undefined}
          >
            <span className="salon-workspace-mark">{getNameInitials(salonProfile.name)}</span>
            <span className="salon-workspace-name">{salonProfile.name}</span>
          </button>
          {orderedSections
            .filter((section) => (
              !(isReceptionist && section.id === 'clients')
              && !(isReceptionist && section.id === 'promotions')
              && !((isReceptionist || isStylist)
                && (section.id === 'inventory' || section.id === 'retail'))
              && liveDashboardConfig.enabledSections[section.id]
            ))
            .map((section) => (
              <button
                type="button"
                className={`nav-item ${activeSection === section.id ? 'is-active' : ''}`}
                onClick={() => navigateTo(section.id)}
                key={section.id}
                aria-current={activeSection === section.id ? 'page' : undefined}
              >
                <span>{section.name}</span>
              </button>
            ))}
        </nav>

        <div className="sidebar-footer">
          <span className="footer-orbit" aria-hidden="true">✳</span>
          <p>Tools for the people<br />behind the beauty.</p>
          <span className="forge-label">ATLASSIAN FORGE APP</span>
          <button
            type="button"
            className="sidebar-why-link"
            onClick={() => navigateTo('why-sasso')}
            aria-current={activeSection === 'why-sasso' ? 'page' : undefined}
          >
            Why Choose Sasso Pro <span aria-hidden="true">↗</span>
          </button>
          <button
            type="button"
            className={`sidebar-ops-link ${activeSection === 'salon-operations' ? 'is-active' : ''}`}
            onClick={() => navigateTo('salon-operations')}
            aria-current={activeSection === 'salon-operations' ? 'page' : undefined}
          >
            Salon Operations <span aria-hidden="true">↗</span>
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            SASSO PRO <span>/</span> {
              activeSection === 'salon'
                ? salonProfile.name.toUpperCase()
                : activeSection === 'salon-operations'
                  ? 'SALON OPERATIONS'
                : activeSection === 'why-sasso'
                ? 'WHY CHOOSE SASSO PRO'
                : activePage ? activePage.name.toUpperCase() : 'CLIENTS'
            }
          </div>
          <div className="topbar-actions">
            <div className="preview-pill"><span /> {
                activeSection === 'salon'
                  ? 'SALON WORKSPACE'
                  : activeSection === 'promotions'
                      ? 'PROMOTIONS & COLLABORATION'
                    : activeSection === 'salon-operations'
                      ? 'ACCOUNT ACCESS'
                      : activeSection === 'why-sasso'
                        ? 'PRODUCT INFORMATION'
                        : activeSection === 'retail'
                          ? 'RETAIL PREVIEW'
                          : activeSection === 'education'
                            ? 'EDUCATION PREVIEW'
                          : 'PRODUCT OUTLINE'
            }</div>
            <WorkspaceCommunications
                messages={inboxMessages}
                notifications={notifications}
                onMarkMessageRead={markInboxMessageRead}
                onSendReply={sendInboxReply}
                onMarkNotificationRead={markNotificationRead}
                onMarkAllNotificationsRead={markAllNotificationsRead}
            />
          </div>
        </header>

        {activeSection === 'salon' ? (
          <ClientsPage
            key="salon-workspace"
            clients={visibleClients}
            setClients={setClients}
            appointments={visibleAppointments}
            setAppointments={setAppointments}
            inventoryItems={inventoryItems}
            inventoryTrackingEnabled={inventoryTrackingEnabled}
            onSaveFormula={saveAppointmentFormula}
            onCompleteAppointment={completeAppointment}
            onCreateAppointment={createManualAppointment}
            onCancelAppointment={cancelAppointment}
            onSaveClientComment={saveAppointmentClientComment}
            onMarkRetailPaid={markRetailPaid}
            onReleaseRetailReservation={releaseRetailReservation}
            salonWorkspace
            salon={salonProfile}
            setSalon={setSalonProfile}
            stylists={visibleStylists}
            setStylists={setStylists}
            serviceCatalog={serviceCatalog}
            promotions={promotions}
            bookingRequests={promotionBookingRequests}
            appointmentPreferences={userPreferences}
            workspaceStorage={workspaceStorage}
            userRole={workspaceStorage.role}
            onNavigate={navigateTo}
          />
        ) : activeSection === 'clients' ? (
          <ClientsPage
            key="clients-directory"
            clients={visibleClients}
            setClients={setClients}
            appointments={visibleAppointments}
            setAppointments={setAppointments}
            inventoryItems={inventoryItems}
            inventoryTrackingEnabled={inventoryTrackingEnabled}
            onSaveFormula={saveAppointmentFormula}
            onCompleteAppointment={completeAppointment}
            onCancelAppointment={cancelAppointment}
            onSaveClientComment={saveAppointmentClientComment}
            onMarkRetailPaid={markRetailPaid}
            onReleaseRetailReservation={releaseRetailReservation}
            stylists={visibleStylists}
            serviceCatalog={serviceCatalog}
            appointmentPreferences={userPreferences}
            workspaceStorage={workspaceStorage}
            userRole={workspaceStorage.role}
          />
        ) : activeSection === 'inventory' ? (
          <>
            {inventoryHistoryError && <p role="alert">{inventoryHistoryError}</p>}
            <InventoryPage
              items={inventoryItems}
              history={inventoryHistory}
              onAddItem={addInventoryItem}
              onAdjustUnopenedPackages={adjustUnopenedPackages}
            />
          </>
        ) : activeSection === 'retail' ? (
          <RetailPage
            items={inventoryItems}
            retailProducts={retailProducts}
            getAvailableQuantity={getAvailableRetailQuantity}
            onAddRetailProduct={addRetailProduct}
            onUpdateRetailProduct={updateRetailProduct}
            onNavigate={navigateTo}
          />
        ) : activeSection === 'education' ? (
          <>
            {educationLibraryError && <p role="alert">{educationLibraryError}</p>}
            {workspaceStorage.mode === 'unavailable' && (
              <p role="alert">{workspaceStorage.error || 'Salon workspace saving is unavailable.'}</p>
            )}
            <EducationPage
              library={educationLibrary}
              setLibrary={setEducationLibrary}
              onCourseActivity={notifyCourseActivity}
            />
          </>
        ) : activeSection === 'community' ? (
          <CommunityPage onEventSignup={addEventSignupNotification} communityEvents={communityEvents} setCommunityEvents={setCommunityEvents} workspaceStorage={workspaceStorage} />
        ) : activeSection === 'promotions' ? (
          <PromotionsPage
            salon={salonProfile}
            setSalon={setSalonProfile}
            stylists={stylists}
            serviceCatalog={serviceCatalog}
            serviceBookingProfiles={serviceBookingProfiles}
            currentStylistId={workspaceStorage.stylistId}
            onSaveServiceCatalog={saveServiceCatalogEntry}
            onSaveBookingPreferences={saveStylistBookingPreferences}
            onDeleteServiceCatalog={deleteServiceCatalogEntry}
            workspaceStorage={workspaceStorage}
            promotions={promotions}
            setPromotions={setPromotions}
            collaborationWorkspace={collaborationWorkspace}
            onCreateCollaborationRequest={createCollaborationRequest}
            onRespondToCollaborationRequest={respondToCollaborationRequest}
            onCreateCollaborationBookingRequest={createCollaborationBookingRequest}
            bookingRequests={promotionBookingRequests}
            promotionUsage={promotionUsage}
            inventoryItems={inventoryItems}
            retailProducts={retailProducts}
            retailEnabled={retailEnabled}
            getAvailableRetailQuantity={getAvailableRetailQuantity}
            onCreateBookingRequest={addPromotionBookingRequest}
            onRespondToBookingRequest={respondToPromotionBookingRequest}
            onCreateAppointment={createManualAppointment}
            publicClientComments={publicClientComments}
          />
        ) : activeSection === 'salon-operations' ? (
          <SalonOperationsPage
            stylists={stylists}
            userPreferences={userPreferences}
            preferenceError={userPreferencesError}
            onUserPreferencesChange={applyUserPreferences}
            onThemePreviewChange={previewTheme}
            dashboardConfig={dashboardConfig}
            onSaveDashboardConfig={saveConfiguredDashboard}
            onDashboardDraftChange={updateLiveDashboardConfig}
          />
        ) : activeSection === 'why-sasso' ? (
          <WhyChoosePage
            onNavigate={navigateTo}
            enabledSections={liveDashboardConfig.enabledSections}
          />
        ) : activePage ? (
          <SectionPage
            section={activePage}
            onBack={() => navigateTo(
              liveDashboardConfig.enabledSections.clients ? 'clients' : 'salon'
            )}
          />
        ) : (
          <WhyChoosePage
            onNavigate={navigateTo}
            enabledSections={liveDashboardConfig.enabledSections}
          />
        )}
      </main>
    </div>
  );
}

function ClientsPage({
  clients,
  setClients,
  appointments,
  setAppointments,
  inventoryItems,
  inventoryTrackingEnabled,
  serviceCatalog = [],
  onSaveFormula,
  onCompleteAppointment,
  onCreateAppointment,
  onCancelAppointment,
  onSaveClientComment,
  onMarkRetailPaid,
  onReleaseRetailReservation,
  salonWorkspace = false,
  salon,
  setSalon,
  stylists = [],
  setStylists,
  promotions = [],
  bookingRequests = [],
  appointmentPreferences = defaultUserPreferences,
  workspaceStorage = { mode: 'unavailable' },
  userRole = '',
  onNavigate,
}) {
  const isReceptionist = userRole === 'receptionist';
  const isStylist = userRole === 'stylist';
  const canManageSalon = userRole === 'owner' || userRole === 'manager';
  const canAccessClientHistory = !isReceptionist;
  const defaultAppointmentDuration = appointmentPreferences.defaultAppointmentDurationMinutes || 60;
  const pendingBookingRequests = bookingRequests.filter(
    (request) => request.status === 'Pending confirmation'
  );
  const [view, setView] = useState(salonWorkspace ? 'calendar' : 'clients');
  const [query, setQuery] = useState('');
  const [isAddingClient, setIsAddingClient] = useState(false);
  const [newClientDraft, setNewClientDraft] = useState({
    name: '',
    email: '',
    phone: '',
    preference: '',
    birthday: '',
  });
  const [newClientError, setNewClientError] = useState('');
  const [newClientFeedback, setNewClientFeedback] = useState('');
  const [selectedClientId, setSelectedClientId] = useState(sampleClients[0].id);
  const [isEditingClient, setIsEditingClient] = useState(false);
  const [clientDraft, setClientDraft] = useState(null);
  const [clientError, setClientError] = useState('');
  const [clientFeedback, setClientFeedback] = useState('');
  const [selectedAppointmentId, setSelectedAppointmentId] = useState(null);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(() => toDateKey(new Date()));
  const [appointmentClientId, setAppointmentClientId] = useState(sampleClients[0].id);
  const [appointmentStylistId, setAppointmentStylistId] = useState(
    stylists.length ? stylists[0].id : ''
  );
  const [appointmentStylistFilter, setAppointmentStylistFilter] = useState('all');
  const [appointmentStatusFilter, setAppointmentStatusFilter] = useState('day');
  const [appointmentServiceIds, setAppointmentServiceIds] = useState([]);
  const [appointmentPricingMode, setAppointmentPricingMode] = useState('salon');
  const [appointmentCustomPrice, setAppointmentCustomPrice] = useState('');
  const [appointmentPriceUndetermined, setAppointmentPriceUndetermined] = useState(false);
  const [appointmentCustomServiceEnabled, setAppointmentCustomServiceEnabled] = useState(false);
  const [appointmentCustomServiceName, setAppointmentCustomServiceName] = useState('');
  const [appointmentCustomServicePrice, setAppointmentCustomServicePrice] = useState('');
  const [appointmentCustomServiceDuration, setAppointmentCustomServiceDuration] = useState('60');
  const [appointmentServiceAddOnId, setAppointmentServiceAddOnId] = useState('');
  const [appointmentTime, setAppointmentTime] = useState('09:00');
  const [appointmentDurationHours, setAppointmentDurationHours] = useState(
    String(Math.floor(defaultAppointmentDuration / 60))
  );
  const [appointmentDurationRemainder, setAppointmentDurationRemainder] = useState(
    String(defaultAppointmentDuration % 60)
  );
  useEffect(() => {
    setAppointmentDurationHours(String(Math.floor(defaultAppointmentDuration / 60)));
    setAppointmentDurationRemainder(String(defaultAppointmentDuration % 60));
  }, [defaultAppointmentDuration]);
  const [appointmentFeedback, setAppointmentFeedback] = useState('');
  const [appointmentError, setAppointmentError] = useState('');
  const [overlapConflicts, setOverlapConflicts] = useState([]);
  const [showOverlapConfirmation, setShowOverlapConfirmation] = useState(false);
  const [pendingAppointmentData, setPendingAppointmentData] = useState(null);
  const [cancelConfirmationAppointmentId, setCancelConfirmationAppointmentId] = useState(null);
  const [clientCommentDraft, setClientCommentDraft] = useState('');
  const [clientCommentVisibility, setClientCommentVisibility] = useState('private');
  const [clientCommentError, setClientCommentError] = useState('');
  const [clientCommentFeedback, setClientCommentFeedback] = useState('');
  const [isEditingClientComment, setIsEditingClientComment] = useState(false);
  const [formulaProductId, setFormulaProductId] = useState('');
  const [formulaProductName, setFormulaProductName] = useState('');
  const [formulaAmount, setFormulaAmount] = useState('');
  const [formulaUnit, setFormulaUnit] = useState('g');
  const [formulaError, setFormulaError] = useState('');
  const [retailReservationError, setRetailReservationError] = useState('');
  const [retailReservationFeedback, setRetailReservationFeedback] = useState('');
  const [isEditingSalon, setIsEditingSalon] = useState(false);
  const [salonDraft, setSalonDraft] = useState(salon || { name: '', location: '', about: '' });
  const [salonError, setSalonError] = useState('');
  const [isAddingStylist, setIsAddingStylist] = useState(false);
  const [isSavingStylist, setIsSavingStylist] = useState(false);
  const [stylistDraft, setStylistDraft] = useState({
    name: '',
    role: '',
    bio: '',
    photoDataUrl: '',
  });
  const [stylistError, setStylistError] = useState('');
  const normalizedQuery = query.trim().toLowerCase();
  const filteredClients = clients.filter((client) => (
    `${client.name} ${client.email} ${client.phone} ${client.preference}`
      .toLowerCase()
      .includes(normalizedQuery)
  ));
  const selectedClient = clients.find((client) => client.id === selectedClientId)
    || filteredClients[0];
  const calendarDays = getCalendarDays(calendarMonth, appointmentPreferences.weekStartsOn);
  const firstDayIndex = appointmentPreferences.weekStartsOn === 'monday' ? 1 : 0;
  const orderedWeekdays = [
    ...calendarWeekdays.slice(firstDayIndex),
    ...calendarWeekdays.slice(0, firstDayIndex),
  ];
  const appointmentsForCalendar = salonWorkspace && appointmentStylistFilter !== 'all'
    ? appointments.filter((appointment) => (
      Array.isArray(appointment.stylistIds)
        ? appointment.stylistIds.includes(appointmentStylistFilter)
        : appointment.stylistId === appointmentStylistFilter
    ))
    : appointments;
  const selectedDateAppointments = appointmentsForCalendar
    .filter((appointment) => appointment.date === selectedDate)
    .sort((left, right) => left.time.localeCompare(right.time));
  const cancelledAppointments = appointmentsForCalendar
    .filter((appointment) => appointment.status === 'Cancelled')
    .sort((left, right) => (
      left.date.localeCompare(right.date) || left.time.localeCompare(right.time)
    ));
  const displayedAppointments = appointmentStatusFilter === 'cancelled'
    ? cancelledAppointments
    : selectedDateAppointments;
  const selectedAppointment = displayedAppointments.find(
    (appointment) => appointment.id === selectedAppointmentId
  );
  const selectedAppointmentFormula = selectedAppointment
    ? selectedAppointment.formulaItems || []
    : [];
  const selectedAppointmentRetailItems = selectedAppointment
    ? selectedAppointment.retailItems || []
    : [];
  const selectedServiceAddOn = sampleBookingAddOns.find(
    (addOn) => addOn.id === appointmentServiceAddOnId
  );
  const selectedAppointmentServices = appointmentServiceIds
    .map((serviceId) => serviceCatalog.find((service) => service.id === serviceId))
    .filter(Boolean);
  const isSelectedAppointmentTrackingInventory = inventoryTrackingEnabled
    && Boolean(selectedAppointment);
  const clientForAppointment = (clientId) => (
    clients.find((client) => client.id === clientId)
  );
  const selectedAppointmentClient = selectedAppointment
    ? clientForAppointment(selectedAppointment.clientId)
    : null;
  const hasSavedBookingAppointments = appointments.some(
    (appointment) => Boolean(appointment.serviceBookingRequestId)
  );
  const hasSavedBookingClients = clients.some((client) => Boolean(client.serviceBookingClient));
  const serviceBookingStorageDescription = workspaceStorage.mode === 'forge'
    ? 'saved to Forge for authorized salon accounts'
    : workspaceStorage.mode === 'browser-preview'
      ? 'saved only in this browser preview'
      : 'not available until the salon workspace is connected';

  const openAddClient = () => {
    setIsAddingClient(true);
    setNewClientDraft({ name: '', email: '', phone: '', preference: '', birthday: '' });
    setNewClientError('');
    setNewClientFeedback('');
  };

  const closeAddClient = () => {
    setIsAddingClient(false);
    setNewClientError('');
  };

  const saveNewClient = async (event) => {
    event.preventDefault();
    const name = newClientDraft.name.trim();
    const email = newClientDraft.email.trim();
    if (!name || !email) {
      setNewClientError('Enter a client name and email address.');
      return;
    }

    if (workspaceStorage.mode !== 'forge') {
      setNewClientError('Client creation requires a connected salon workspace.');
      return;
    }

    setNewClientError('');
    setNewClientFeedback('Saving...');

    try {
      const { invoke } = await import('@forge/bridge');
      const savedClient = await invoke('saveNewSalonClient', {
        name,
        email,
        phone: newClientDraft.phone.trim(),
        birthday: newClientDraft.birthday,
        preference: newClientDraft.preference.trim(),
      });

      setClients((currentClients) => [savedClient, ...currentClients]);
      setQuery('');
      const shouldSelectClient = view === 'clients' && !isEditingClient;
      if (shouldSelectClient) {
        setSelectedClientId(savedClient.id);
      }
      if (view === 'calendar') {
        setAppointmentClientId(savedClient.id);
      }
      setIsAddingClient(false);
      setNewClientDraft({ name: '', email: '', phone: '', preference: '', birthday: '' });
      setNewClientFeedback(`${name} has been added to your client list.`);
    } catch (err) {
      const message = getErrorMessage(err, 'Could not add client.');
      setNewClientError(message);
      setNewClientFeedback('');
    }
  };

  const selectClient = (clientId) => {
    setSelectedClientId(clientId);
    setIsEditingClient(false);
    setClientDraft(null);
    setClientError('');
    setClientFeedback('');
  };

  const openClientCard = (clientId) => {
    if (!canAccessClientHistory) {
      return;
    }
    setView('clients');
    setQuery('');
    selectClient(clientId);
  };

  const startEditingClient = (client) => {
    setClientDraft({
      name: client.name,
      email: client.email,
      phone: client.phone,
      preference: client.preference,
      birthday: client.birthday || '',
    });
    setIsEditingClient(true);
    setClientError('');
    setClientFeedback('');
  };

  const cancelEditingClient = () => {
    setIsEditingClient(false);
    setClientDraft(null);
    setClientError('');
  };

  const saveClient = async (event) => {
    event.preventDefault();
    if (!clientDraft || !selectedClientId) {
      return;
    }

    const name = clientDraft.name.trim();
    const email = clientDraft.email.trim();
    if (!name || !email) {
      setClientError('Enter a client name and email address.');
      return;
    }

    if (workspaceStorage.mode !== 'forge') {
      setClientError('Client updates require a connected salon workspace.');
      return;
    }

    setClientError('');
    setClientFeedback('Saving...');

    try {
      const { invoke } = await import('@forge/bridge');
      const updatedClient = await invoke('updateSalonClient', {
        clientId: selectedClientId,
        name,
        email,
        phone: clientDraft.phone.trim(),
        birthday: clientDraft.birthday || '',
        preference: clientDraft.preference.trim(),
      });

      setClients((currentClients) => currentClients.map((client) => (
        client.id === selectedClientId ? updatedClient : client
      )));
      setIsEditingClient(false);
      setClientDraft(null);
      setQuery('');
      setClientFeedback(`${name} has been updated.`);
    } catch (err) {
      const message = getErrorMessage(err, 'Could not update client.');
      setClientError(message);
      setClientFeedback('');
    }
  };

  const saveSalonProfile = (event) => {
    event.preventDefault();
    const name = salonDraft.name.trim();
    const location = salonDraft.location.trim();
    const about = salonDraft.about.trim();
    if (!name || !location || !about) {
      setSalonError('Enter a salon name, location, and short description.');
      return;
    }
    setSalon((currentSalon) => ({ ...currentSalon, name, location, about }));
    setIsEditingSalon(false);
    setSalonError('');
  };

  const readStylistPhoto = (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) {
      return;
    }
    if (!file.type.startsWith('image/')) {
      setStylistError('Choose an image file for the profile photo.');
      event.target.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setStylistError('Choose an image smaller than 2 MB.');
      event.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setStylistError('The selected photo could not be loaded. Choose another image.');
        return;
      }
      setStylistDraft((currentDraft) => ({
        ...currentDraft,
        photoDataUrl: reader.result,
      }));
      setStylistError('');
    };
    reader.onerror = () => setStylistError('The selected photo could not be read. Choose another image.');
    reader.readAsDataURL(file);
  };

  const addStylist = async (event) => {
    event.preventDefault();
    if (isSavingStylist) return;
    const name = stylistDraft.name.trim();
    const role = stylistDraft.role.trim();
    const bio = stylistDraft.bio.trim();
    if (!name || !role || !bio) {
      setStylistError('Add an employee name, role or specialty, and a short bio.');
      return;
    }
    setIsSavingStylist(true);
    try {
      let stylist;
      if (workspaceStorage.mode === 'forge') {
        const { invoke } = await import('@forge/bridge');
        stylist = await invoke('saveSalonStylist', { name, role, bio });
        if (!stylist || typeof stylist.id !== 'string' || !stylist.id) {
          throw new Error('The saved team profile response was incomplete. Refresh to check the team.');
        }
      } else if (workspaceStorage.mode === 'browser-preview') {
        stylist = { id: `preview-stylist-${Date.now()}`, name, role, bio };
      } else {
        throw new Error(workspaceStorage.error || 'The salon team is not available for saving.');
      }
      setStylists((currentStylists) => [{
        ...stylist,
        photoDataUrl: stylistDraft.photoDataUrl,
      }, ...currentStylists.filter((item) => item.id !== stylist.id)]);
      setStylistDraft({ name: '', role: '', bio: '', photoDataUrl: '' });
      setIsAddingStylist(false);
      setStylistError('');
    } catch (saveError) {
      setStylistError(getErrorMessage(saveError, 'Could not save this team profile.'));
    } finally {
      setIsSavingStylist(false);
    }
  };

  const changeMonth = (amount) => {
    const nextMonth = new Date(
      calendarMonth.getFullYear(),
      calendarMonth.getMonth() + amount,
      1
    );
    setCalendarMonth(nextMonth);
    setSelectedDate(toDateKey(nextMonth));
    setSelectedAppointmentId(null);
  };

  const selectCalendarDay = (date) => {
    setSelectedDate(toDateKey(date));
    if (date.getMonth() !== calendarMonth.getMonth()
      || date.getFullYear() !== calendarMonth.getFullYear()) {
      setCalendarMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    }
    setAppointmentFeedback('');
    setAppointmentError('');
    setFormulaError('');
    setSelectedAppointmentId(null);
  };

  const setAppointmentDurationMinutes = (durationMinutes) => {
    setAppointmentDurationHours(String(Math.floor(durationMinutes / 60)));
    setAppointmentDurationRemainder(String(durationMinutes % 60));
  };

  const createAppointmentWithData = async (appointmentData, forceOverride = false) => {
    const {
      selectedServiceIds,
      customService,
      appointmentServices,
      service,
      defaultServicePrice,
      customAppointmentPrice,
      serviceAddOn,
      stylist,
      client,
      durationMinutes,
      selectedDate,
      appointmentTime,
      appointmentPricingMode,
      appointmentPriceUndetermined,
    } = appointmentData;

    if (salonWorkspace && workspaceStorage.mode === 'forge') {
      if (typeof onCreateAppointment !== 'function') {
        setAppointmentError('Appointment saving is unavailable. Reload the salon workspace and try again.');
        setAppointmentFeedback('');
        return;
      }
      const result = await onCreateAppointment({
        client,
        serviceOfferingIds: selectedServiceIds,
        customService,
        stylistId: stylist.id,
        stylistName: stylist.name,
        date: selectedDate,
        time: appointmentTime,
        durationMinutes,
        serviceAddOnId: appointmentServiceAddOnId,
        appointmentPricingMode,
        customAppointmentPrice: appointmentPricingMode === 'custom'
          && !appointmentPriceUndetermined
          ? customAppointmentPrice
          : null,
        priceUndetermined: appointmentPricingMode === 'custom'
          && appointmentPriceUndetermined,
        forceOverride,
      });
      if (!result.created) {
        setAppointmentError(result.message || 'The appointment could not be saved.');
        setAppointmentFeedback('');
        return;
      }
      setSelectedAppointmentId(result.appointment.id);
      setAppointmentStylistFilter(stylist.id);
      setAppointmentServiceIds([]);
      setAppointmentCustomServiceEnabled(false);
      setAppointmentCustomServiceName('');
      setAppointmentCustomServicePrice('');
      setAppointmentPricingMode('salon');
      setAppointmentCustomPrice('');
      setAppointmentPriceUndetermined(false);
      setAppointmentServiceAddOnId('');
      setAppointmentDurationHours(String(Math.floor(defaultAppointmentDuration / 60)));
      setAppointmentDurationRemainder(String(defaultAppointmentDuration % 60));
      setAppointmentFeedback('Appointment saved to the salon workspace.');
      setAppointmentError('');
      return;
    }

    const newAppointment = {
      id: `preview-${Date.now()}-${appointments.length}`,
      clientId: client.id,
      date: selectedDate,
      time: appointmentTime,
      service,
      services: appointmentServices,
      serviceOfferingIds: selectedServiceIds,
      servicePrice: appointmentPricingMode === 'custom'
        ? (appointmentPriceUndetermined ? null : customAppointmentPrice)
        : defaultServicePrice,
      appointmentPricing: {
        mode: appointmentPricingMode,
        undetermined: appointmentPricingMode === 'custom' && appointmentPriceUndetermined,
        customPrice: appointmentPricingMode === 'custom' && !appointmentPriceUndetermined
          ? customAppointmentPrice
          : null,
        defaultServicePrice,
      },
      durationMinutes,
      status: 'Scheduled',
      notes: 'Added to this Sasso Pro preview.',
      stylistId: stylist.id,
      stylistName: stylist.name,
      serviceAddOn: serviceAddOn
        ? { id: serviceAddOn.id, name: serviceAddOn.name, price: serviceAddOn.price }
        : null,
      formulaItems: [],
    };
    setAppointments((currentAppointments) => [...currentAppointments, newAppointment]);
    setSelectedAppointmentId(newAppointment.id);
    if (salonWorkspace) {
      setAppointmentStylistFilter(stylist.id);
    }
    setAppointmentServiceIds([]);
    setAppointmentCustomServiceEnabled(false);
    setAppointmentCustomServiceName('');
    setAppointmentCustomServicePrice('');
    setAppointmentServiceAddOnId('');
    setAppointmentDurationHours(String(Math.floor(defaultAppointmentDuration / 60)));
    setAppointmentDurationRemainder(String(defaultAppointmentDuration % 60));
    setAppointmentFeedback('Added to this preview only. It has not been saved.');
    setAppointmentError('');
  };

  const addAppointment = async (event) => {
    event.preventDefault();
    const selectedServiceIds = selectedAppointmentServices.map((service) => service.id);
    const customService = appointmentCustomServiceEnabled
      ? {
        name: appointmentCustomServiceName.trim(),
        price: Number(appointmentCustomServicePrice),
        durationMinutes: Number(appointmentCustomServiceDuration),
      }
      : null;
    if (appointmentCustomServiceEnabled
      && (!customService.name || customService.name.length > 100
        || !Number.isFinite(customService.price) || customService.price < 0
        || !Number.isInteger(customService.durationMinutes)
        || customService.durationMinutes < 5 || customService.durationMinutes > 1440)) {
      setAppointmentError('Enter a custom service name, valid price, and duration between 5 minutes and 24 hours.');
      setAppointmentFeedback('');
      return;
    }
    if (!selectedServiceIds.length && !customService) {
      setAppointmentError('Choose one or more salon catalog services, or enter an Other / Custom Service.');
      setAppointmentFeedback('');
      return;
    }
    const appointmentServices = [
      ...selectedAppointmentServices.map((service) => ({
        id: service.id,
        name: service.name,
        price: service.price,
        durationMinutes: service.durationMinutes,
      })),
      ...(customService ? [{ ...customService, id: null, isCustom: true }] : []),
    ];
    const service = appointmentServices.map((item) => item.name).join(' + ');
    const minimumDurationMinutes = appointmentServices.reduce(
      (total, item) => total + item.durationMinutes,
      0
    );
    const defaultServicePrice = appointmentServices.reduce(
      (total, item) => total + item.price,
      0
    );
    const customAppointmentPrice = Number(appointmentCustomPrice);
    if (appointmentPricingMode === 'custom'
      && !appointmentPriceUndetermined
      && (!Number.isFinite(customAppointmentPrice)
        || customAppointmentPrice < 0
        || customAppointmentPrice > 100000)) {
      setAppointmentError('Enter a valid custom appointment price or mark the price as undetermined.');
      setAppointmentFeedback('');
      return;
    }
    const serviceAddOn = sampleBookingAddOns.find(
      (addOn) => addOn.id === appointmentServiceAddOnId
    );
    const stylist = stylists.find((currentStylist) => currentStylist.id === appointmentStylistId);
    if (appointmentServiceAddOnId && !serviceAddOn) {
      setAppointmentError('Choose an available service add-on or select no add-on.');
      setAppointmentFeedback('');
      return;
    }
    if (!stylist) {
      setAppointmentError('Choose an employee for this appointment.');
      setAppointmentFeedback('');
      return;
    }
    const client = clients.find((item) => item.id === appointmentClientId);
    if (!client) {
      setAppointmentError('Choose a client for this appointment.');
      setAppointmentFeedback('');
      return;
    }
    const durationMinutes = Number(appointmentDurationHours) * 60
      + Number(appointmentDurationRemainder);
    if (!Number.isInteger(durationMinutes) || durationMinutes < minimumDurationMinutes
      || durationMinutes > 1440) {
      setAppointmentError(`Set a duration of at least ${minimumDurationMinutes} minutes and no more than 24 hours.`);
      setAppointmentFeedback('');
      return;
    }
    if (!isValidAppointmentDateTime(selectedDate, appointmentTime)) {
      setAppointmentError('Choose a valid appointment date and time.');
      setAppointmentFeedback('');
      return;
    }
    if (salonWorkspace && workspaceStorage.mode === 'loading') {
      setAppointmentError('The saved salon workspace is still loading. Try again in a moment.');
      setAppointmentFeedback('');
      return;
    }
    if (salonWorkspace && workspaceStorage.mode === 'unavailable') {
      setAppointmentError(workspaceStorage.error || 'Salon workspace saving is unavailable.');
      setAppointmentFeedback('');
      return;
    }
    if (hasAppointmentOverlap([...appointments, ...pendingBookingRequests], {
      date: selectedDate,
      time: appointmentTime,
      durationMinutes,
      stylistId: stylist.id,
    })) {
      const conflicts = getConflictingAppointments([...appointments, ...pendingBookingRequests], {
        date: selectedDate,
        time: appointmentTime,
        durationMinutes,
        stylistId: stylist.id,
      });
      setOverlapConflicts(conflicts);
      setPendingAppointmentData({
        selectedServiceIds,
        customService,
        appointmentServices,
        service,
        minimumDurationMinutes,
        defaultServicePrice,
        customAppointmentPrice,
        serviceAddOn,
        stylist,
        client,
        durationMinutes,
        selectedDate,
        appointmentTime,
        appointmentPricingMode,
        appointmentPriceUndetermined,
      });
      setShowOverlapConfirmation(true);
      setAppointmentError('');
      setAppointmentFeedback('');
      return;
    }

    // All validation passed, proceed with creating the appointment
    await createAppointmentWithData({
      selectedServiceIds,
      customService,
      appointmentServices,
      service,
      minimumDurationMinutes,
      defaultServicePrice,
      customAppointmentPrice,
      serviceAddOn,
      stylist,
      client,
      durationMinutes,
      selectedDate,
      appointmentTime,
      appointmentPricingMode,
      appointmentPriceUndetermined,
    });
  };

  const handleOverlapConfirmation = async (confirmed) => {
    setShowOverlapConfirmation(false);
    if (!confirmed || !pendingAppointmentData) {
      setOverlapConflicts([]);
      setPendingAppointmentData(null);
      return;
    }
    // Create the appointment despite the overlap
    await createAppointmentWithData(pendingAppointmentData, true);
    setOverlapConflicts([]);
    setPendingAppointmentData(null);
  };

  const addFormulaItem = (event) => {
    event.preventDefault();
    const inventoryItem = isSelectedAppointmentTrackingInventory
      ? inventoryItems.find((item) => item.id === formulaProductId)
      : null;
    const productName = isSelectedAppointmentTrackingInventory
      ? inventoryItem && `${inventoryItem.brandLine ? `${inventoryItem.brandLine} · ` : ''}${inventoryItem.product}`
      : formulaProductName.trim();
    const amount = Number(formulaAmount);
    if (!selectedAppointment || selectedAppointment.status === 'Completed') {
      setFormulaError('Completed appointment formulas are locked to protect inventory history.');
      return;
    }
    if (!productName) {
      setFormulaError(
        isSelectedAppointmentTrackingInventory
          ? 'Choose a product from your inventory.'
          : 'Enter a product or shade for the formula.'
      );
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormulaError('Enter an amount greater than zero.');
      return;
    }

    const formulaItems = selectedAppointment.formulaItems || [];
    onSaveFormula(selectedAppointment.id, [
      ...formulaItems,
      {
        id: `formula-${Date.now()}-${formulaItems.length}`,
        inventoryItemId: inventoryItem ? inventoryItem.id : null,
        productName,
        amount,
        unit: inventoryItem ? inventoryItem.packageUnit : formulaUnit,
      },
    ]);
    setFormulaProductName('');
    setFormulaAmount('');
    setFormulaError('');
    setAppointmentFeedback(isSelectedAppointmentTrackingInventory
      ? 'Formula saved. Inventory will be updated automatically when you complete the appointment.'
      : 'Formula saved to this preview only. Inventory is off, so stock will not change.');
  };

  const removeFormulaItem = (formulaItemId) => {
    if (!selectedAppointment || selectedAppointment.status === 'Completed') {
      return;
    }
    onSaveFormula(
      selectedAppointment.id,
      (selectedAppointment.formulaItems || []).filter((item) => item.id !== formulaItemId)
    );
    setFormulaError('');
  };

  const finishAppointment = () => {
    if (!selectedAppointment) {
      return;
    }
    const errorMessage = onCompleteAppointment(selectedAppointment.id);
    if (errorMessage) {
      setFormulaError(errorMessage);
      return;
    }
    setClientCommentDraft('');
    setClientCommentVisibility('private');
    setClientCommentError('');
    setClientCommentFeedback('');
    setIsEditingClientComment(true);
    setFormulaError('');
  };

  const cancelSelectedAppointment = () => {
    if (!selectedAppointment) {
      return;
    }
    setCancelConfirmationAppointmentId(selectedAppointment.id);
  };

  const confirmCancelAppointment = async () => {
    if (!cancelConfirmationAppointmentId) {
      return;
    }
    const errorMessage = await onCancelAppointment(cancelConfirmationAppointmentId);
    setCancelConfirmationAppointmentId(null);
    if (errorMessage) {
      setAppointmentFeedback('');
      setAppointmentError(errorMessage);
      return;
    }
    setAppointmentError('');
    setAppointmentFeedback(workspaceStorage.mode === 'forge'
      ? 'Appointment cancelled and saved. Availability has been released.'
      : 'Appointment cancelled in this preview. Availability has been released.');
  };

  const openClientCommentForm = () => {
    setClientCommentDraft(selectedAppointment.clientComment || '');
    setClientCommentVisibility(selectedAppointment.clientCommentVisibility || 'private');
    setClientCommentError('');
    setClientCommentFeedback('');
    setIsEditingClientComment(true);
  };

  const saveClientComment = (event) => {
    event.preventDefault();
    const errorMessage = onSaveClientComment(
      selectedAppointment.id,
      clientCommentDraft,
      clientCommentVisibility
    );
    if (errorMessage) {
      setClientCommentError(errorMessage);
      setClientCommentFeedback('');
      return;
    }

    setClientCommentError('');
    setClientCommentFeedback('Comment saved in this preview only; it was not sent or published.');
    setIsEditingClientComment(false);
  };

  const handleMarkRetailPaid = () => {
    if (!selectedAppointment) {
      return;
    }
    const errorMessage = onMarkRetailPaid(selectedAppointment.id);
    setRetailReservationError(errorMessage || '');
    setRetailReservationFeedback(errorMessage
      ? ''
      : 'Payment recorded in person and retail stock deducted in this preview.');
  };

  const handleReleaseRetailReservation = () => {
    if (!selectedAppointment) {
      return;
    }
    const errorMessage = onReleaseRetailReservation(selectedAppointment.id);
    setRetailReservationError(errorMessage || '');
    setRetailReservationFeedback(errorMessage
      ? ''
      : 'Product reservation cancelled; inventory was not deducted.');
  };

  return (
    <div className={`page-wrap clients-page${salonWorkspace ? ' salon-workspace-page' : ''}`}>
      <div className="clients-heading">
        <div>
          <div className="eyebrow">
            {salonWorkspace && view === 'calendar' ? 'SALON WORKSPACE' : 'CLIENT MANAGEMENT'}
          </div>
          <h1>{salonWorkspace && view === 'calendar'
            ? `${salon.name} calendar.`
            : 'Your client address book.'}</h1>
          <p className="welcome-copy">
            {salonWorkspace && view === 'calendar'
              ? isReceptionist
                ? 'Review the salon schedule and help clients with booking requests and cancellations.'
                : isStylist
                  ? 'Review your appointments and the client information connected to your work.'
                  : 'Review the full salon schedule, assign appointments to your team, and manage employee profiles.'
              : 'Keep contact details, preferences, and service history together in one place.'}
          </p>
        </div>
        <div className="clients-heading-actions">
          <span className="sample-label">
            <span /> {view === 'clients'
              ? hasSavedBookingClients
                ? 'SAMPLE CONTACTS + SAVED BOOKING CLIENTS'
                : 'SAMPLE CONTACTS — NOT SAVED'
              : workspaceStorage.mode === 'forge'
                ? 'SAVED APPOINTMENTS'
                : hasSavedBookingAppointments
                  ? 'SAMPLE APPOINTMENTS + SAVED SERVICE BOOKINGS'
                  : 'SAMPLE APPOINTMENTS — NOT SAVED'}
          </span>
          {salonWorkspace && view === 'calendar' && canManageSalon && (
            <button
              className="salon-profile-edit-trigger"
              type="button"
              onClick={() => {
                setSalonDraft(salon);
                setSalonError('');
                setIsEditingSalon((current) => !current);
              }}
            >
              Edit salon profile
            </button>
          )}
          {salonWorkspace && view === 'clients' && (
            <button
              className="salon-profile-edit-trigger"
              type="button"
              onClick={() => setView('calendar')}
            >
              Back to salon calendar
            </button>
          )}
          {!isReceptionist && <button
            className="add-client-trigger"
            type="button"
            onClick={openAddClient}
            aria-expanded={isAddingClient}
            aria-controls={isAddingClient ? 'add-client-panel' : undefined}
          >
            <span aria-hidden="true">+</span> Add client
          </button>}
        </div>
      </div>

      {salonWorkspace && view === 'calendar' && canManageSalon && isEditingSalon && (
        <form className="salon-profile-form" onSubmit={saveSalonProfile}>
          <h2>Salon profile</h2>
          <label>
            Salon name
            <input
              type="text"
              value={salonDraft.name}
              onChange={(event) => setSalonDraft({ ...salonDraft, name: event.target.value })}
              maxLength={60}
              required
            />
          </label>
          <label>
            Location
            <input
              type="text"
              value={salonDraft.location}
              onChange={(event) => setSalonDraft({ ...salonDraft, location: event.target.value })}
              maxLength={100}
              required
            />
          </label>
          <label>
            About the salon
            <textarea
              value={salonDraft.about}
              onChange={(event) => setSalonDraft({ ...salonDraft, about: event.target.value })}
              maxLength={240}
              rows={3}
              required
            />
          </label>
          {salonError && <p className="form-message is-error" role="alert">{salonError}</p>}
          <div className="salon-form-actions">
            <button type="button" className="cancel-edit-button" onClick={() => setIsEditingSalon(false)}>
              Cancel
            </button>
            <button type="submit" className="save-contact-button">Save salon profile</button>
          </div>
          <p className="salon-preview-note">Preview only — changes are not saved after leaving this session.</p>
        </form>
      )}

      {newClientFeedback && (
        <p className="client-feedback add-client-feedback" role="status">{newClientFeedback}</p>
      )}

      {isAddingClient && (
        <section className="add-client-panel" id="add-client-panel" aria-labelledby="add-client-heading">
          <div className="add-client-panel-heading">
            <div>
              <div className="eyebrow">CLIENT ADDRESS BOOK</div>
              <h2 id="add-client-heading">Add a client</h2>
            </div>
            <button
              className="close-add-client"
              type="button"
              onClick={closeAddClient}
              aria-label="Close add client form"
            >
              ×
            </button>
          </div>
          <form className="add-client-form" onSubmit={saveNewClient}>
            <label>
              Name
              <input
                type="text"
                value={newClientDraft.name}
                onChange={(event) => setNewClientDraft({ ...newClientDraft, name: event.target.value })}
                required
              />
            </label>
            <label>
              Email
              <input
                type="email"
                value={newClientDraft.email}
                onChange={(event) => setNewClientDraft({ ...newClientDraft, email: event.target.value })}
                required
              />
            </label>
            <label>
              Phone
              <input
                type="tel"
                value={newClientDraft.phone}
                onChange={(event) => setNewClientDraft({ ...newClientDraft, phone: event.target.value })}
              />
            </label>
            <label>
              Birthday <span>(optional)</span>
              <input
                type="date"
                value={newClientDraft.birthday}
                onChange={(event) => setNewClientDraft({
                  ...newClientDraft,
                  birthday: event.target.value,
                })}
              />
              <small className="birthday-note">Birthday texts are not enabled.</small>
            </label>
            <label>
              Details
              <input
                type="text"
                value={newClientDraft.preference}
                onChange={(event) => setNewClientDraft({ ...newClientDraft, preference: event.target.value })}
              />
            </label>
            {newClientError && <p className="form-message is-error" role="alert">{newClientError}</p>}
            <div className="add-client-form-actions">
              <button className="cancel-edit-button" type="button" onClick={closeAddClient}>Cancel</button>
              <button className="save-contact-button" type="submit">Add client</button>
            </div>
          </form>
        </section>
      )}

      {view === 'clients' ? (
        <div className="client-workspace">
        <section className="address-book-card" aria-label="Client address book">
          <div className="address-book-heading">
            <div>
              <div className="eyebrow">ADDRESS BOOK</div>
              <h2>Clients</h2>
            </div>
            <span className="client-count">{filteredClients.length}</span>
          </div>
          <label className="client-search">
            <span className="visually-hidden">Search clients</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search clients"
            />
          </label>

          <div className="client-list">
            {filteredClients.map((client) => (
              <button
                type="button"
                className={`client-list-item ${selectedClient && selectedClient.id === client.id ? 'is-selected' : ''}`}
                key={client.id}
                onClick={() => selectClient(client.id)}
                aria-pressed={selectedClient && selectedClient.id === client.id}
              >
                <span className="client-avatar">{client.initials}</span>
                <span className="client-list-copy">
                  <strong>{client.name}</strong>
                  <span>{client.history[0] ? client.history[0].service : 'New client'}</span>
                </span>
                <span className="client-chevron" aria-hidden="true">›</span>
              </button>
            ))}
            {filteredClients.length === 0 && (
              <p className="client-empty">No sample clients match that search.</p>
            )}
          </div>
        </section>

        <section className="contact-card" aria-label="Selected client contact card">
          {selectedClient ? (
            <>
              <div className="contact-card-top">
                <div className="contact-identity">
                  <span className="client-avatar client-avatar-large">{selectedClient.initials}</span>
                  <div>
                    <span className="eyebrow">CLIENT PROFILE</span>
                    <h2>{isEditingClient && clientDraft ? clientDraft.name : selectedClient.name}</h2>
                  </div>
                </div>
                <div className="contact-card-actions">
                  <span className="sample-profile-tag">
                    {selectedClient.serviceBookingClient ? 'SAVED BOOKING CLIENT' : 'SAMPLE PROFILE'}
                  </span>
                  {!isEditingClient && (
                    <button
                      className="edit-contact-button"
                      type="button"
                      onClick={() => startEditingClient(selectedClient)}
                    >
                      Edit contact
                    </button>
                  )}
                </div>
              </div>

              {isEditingClient && clientDraft ? (
                <form className="client-edit-form" onSubmit={saveClient}>
                  <label>
                    Name
                    <input
                      type="text"
                      value={clientDraft.name}
                      onChange={(event) => setClientDraft({ ...clientDraft, name: event.target.value })}
                      required
                    />
                  </label>
                  <label>
                    Email
                    <input
                      type="email"
                      value={clientDraft.email}
                      onChange={(event) => setClientDraft({ ...clientDraft, email: event.target.value })}
                      required
                    />
                  </label>
                  <label>
                    Phone
                    <input
                      type="tel"
                      value={clientDraft.phone}
                      onChange={(event) => setClientDraft({ ...clientDraft, phone: event.target.value })}
                    />
                  </label>
                  <label>
                    Birthday <span>(optional)</span>
                    <input
                      type="date"
                      value={clientDraft.birthday}
                      onChange={(event) => setClientDraft({
                        ...clientDraft,
                        birthday: event.target.value,
                      })}
                    />
                    <small className="birthday-note">Birthday texts are not enabled.</small>
                  </label>
                  <label>
                    Details
                    <textarea
                      value={clientDraft.preference}
                      onChange={(event) => setClientDraft({ ...clientDraft, preference: event.target.value })}
                      rows="2"
                    />
                  </label>
                  {clientError && <p className="form-message is-error" role="alert">{clientError}</p>}
                  <div className="client-edit-actions">
                    <button type="button" className="cancel-edit-button" onClick={cancelEditingClient}>
                      Cancel
                    </button>
                    <button type="submit" className="save-contact-button">Save changes</button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="contact-details">
                    <div>
                      <span className="detail-label">EMAIL</span>
                      <span>{selectedClient.email}</span>
                    </div>
                    <div>
                      <span className="detail-label">PHONE</span>
                      <span>{selectedClient.phone || 'Not provided'}</span>
                    </div>
                    <div>
                      <span className="detail-label">BIRTHDAY</span>
                      <span>{formatBirthday(selectedClient.birthday)}</span>
                    </div>
                    <div>
                      <span className="detail-label">CLIENT SINCE</span>
                      <span>{selectedClient.clientSince}</span>
                    </div>
                    <div>
                      <span className="detail-label">LAST VISIT</span>
                      <span>{selectedClient.lastVisit}</span>
                    </div>
                  </div>

                  <div className="client-preference">
                    <span className="detail-label">DETAILS</span>
                    <p>{selectedClient.preference || 'No preference added yet.'}</p>
                  </div>
                  {clientFeedback && <p className="client-feedback" role="status">{clientFeedback}</p>}
                </>
              )}

              <div className="visit-history">
                <div className="visit-history-heading">
                  <h3>Service history</h3>
                  <span>{selectedClient.serviceBookingClient ? 'Saved booking client' : 'Sample records'}</span>
                </div>
                {selectedClient.history.map((visit) => (
                  <div className="visit-row" key={`${visit.date}-${visit.service}`}>
                    <span className="visit-marker" aria-hidden="true" />
                    <strong>{visit.service}</strong>
                    <span>{visit.date}</span>
                  </div>
                ))}
                {selectedClient.history.length === 0 && (
                  <p className="client-empty">No service history recorded yet.</p>
                )}
              </div>

              <div className="appointments-next">
                <span className="appointments-mark" aria-hidden="true">✳</span>
                <p>
                  Use the salon workspace calendar to review or add appointments. Reminder controls
                  can come next.
                </p>
              </div>
            </>
          ) : (
            <div className="client-empty contact-empty">
              <h2>No client selected</h2>
              <p>Try another search or clear the search field to see sample profiles.</p>
            </div>
          )}
        </section>
        </div>
      ) : (
        <div className={`calendar-workspace${salonWorkspace ? ' salon-calendar-workspace' : ''}`}>
          <section className="calendar-card" aria-label="Appointment calendar">
            <div className="calendar-toolbar">
              <h2>{formatMonth(calendarMonth)}</h2>
              <div className="calendar-month-controls">
                <button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month">‹</button>
                <button type="button" onClick={() => changeMonth(1)} aria-label="Next month">›</button>
              </div>
            </div>
            {salonWorkspace && view === 'calendar' && !isStylist && (
              <label className="salon-schedule-filter">
                Show appointments for
                <select
                  value={appointmentStylistFilter}
                  onChange={(event) => {
                    setAppointmentStylistFilter(event.target.value);
                    setSelectedAppointmentId(null);
                  }}
                >
                  <option value="all">Everyone</option>
                  {stylists.map((stylist) => (
                    <option value={stylist.id} key={stylist.id}>{stylist.name}</option>
                  ))}
                </select>
              </label>
            )}
            <div className="calendar-grid">
              {orderedWeekdays.map((day) => (
                <span className="calendar-weekday" key={day}>{day}</span>
              ))}
              {calendarDays.map((date) => {
                const dateValue = toDateKey(date);
                const dayAppointments = appointmentsForCalendar
                  .filter((appointment) => appointment.date === dateValue);
                const activeAppointmentCount = dayAppointments.filter(
                  (appointment) => appointment.status !== 'Cancelled'
                ).length;
                const cancelledAppointmentCount = dayAppointments.length - activeAppointmentCount;
                const isCurrentMonth = date.getMonth() === calendarMonth.getMonth();
                const isSelected = dateValue === selectedDate;
                const appointmentSummary = [
                  activeAppointmentCount
                    ? `${activeAppointmentCount} appointment${activeAppointmentCount === 1 ? '' : 's'}`
                    : '',
                  cancelledAppointmentCount ? `${cancelledAppointmentCount} cancelled` : '',
                ].filter(Boolean).join(', ');
                const classNames = [
                  'calendar-day',
                  isCurrentMonth ? '' : 'is-outside',
                  isSelected ? 'is-selected' : '',
                  activeAppointmentCount ? 'has-appointments' : '',
                  activeAppointmentCount ? 'has-active-appointments' : '',
                  cancelledAppointmentCount ? 'has-cancelled-appointments' : '',
                ].filter(Boolean).join(' ');

                return (
                  <button
                    className={classNames}
                    type="button"
                    key={dateValue}
                    onClick={() => selectCalendarDay(date)}
                    aria-pressed={isSelected}
                    aria-label={`${formatDay(date)}${appointmentSummary ? `, ${appointmentSummary}` : ''}`}
                  >
                    <span>{date.getDate()}</span>
                    {activeAppointmentCount > 0 && (
                      <span className="calendar-day-dot" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
            <p className="calendar-sample-note">
              Terracotta dots mark scheduled appointments.
              Service-menu bookings are {serviceBookingStorageDescription}; manual calendar entries remain preview-only.
            </p>
          </section>

          <aside className="day-agenda">
            <div className="agenda-heading">
              <div>
                <div className="eyebrow">
                  {appointmentStatusFilter === 'cancelled' ? 'CANCELLED APPOINTMENTS' : 'DAY PLAN'}
                </div>
                <h2>{appointmentStatusFilter === 'cancelled'
                  ? 'Cancelled appointments'
                  : formatDay(new Date(`${selectedDate}T12:00:00`))}</h2>
                <p className="agenda-hint">
                  {appointmentStatusFilter === 'cancelled'
                    ? 'Select a cancelled appointment to review its details.'
                    : 'Select an appointment to view its details.'}
                </p>
              </div>
              <span className="agenda-count">{displayedAppointments.length}</span>
            </div>

            <div className="appointment-status-filters" role="group" aria-label="Appointment filter">
              <button
                type="button"
                className={appointmentStatusFilter === 'day' ? 'is-active' : ''}
                aria-pressed={appointmentStatusFilter === 'day'}
                onClick={() => {
                  setAppointmentStatusFilter('day');
                  setSelectedAppointmentId(null);
                }}
              >
                Selected day
              </button>
              <button
                type="button"
                className={appointmentStatusFilter === 'cancelled' ? 'is-active' : ''}
                aria-pressed={appointmentStatusFilter === 'cancelled'}
                onClick={() => {
                  setAppointmentStatusFilter('cancelled');
                  setSelectedAppointmentId(null);
                }}
              >
                Cancelled ({cancelledAppointments.length})
              </button>
            </div>

            <div className="agenda-appointments">
              {displayedAppointments.length ? displayedAppointments.map((appointment) => {
                const client = clientForAppointment(appointment.clientId);
                const isCancelled = appointment.status === 'Cancelled';
                return (
                  <button
                    className={`agenda-appointment ${isCancelled ? 'is-cancelled' : ''} ${selectedAppointmentId === appointment.id ? 'is-selected' : ''}`}
                    type="button"
                    key={appointment.id}
                    onClick={() => {
                      setSelectedAppointmentId(appointment.id);
                      setFormulaError('');
                      setAppointmentFeedback('');
                      setClientCommentDraft('');
                      setClientCommentVisibility('private');
                      setClientCommentError('');
                      setClientCommentFeedback('');
                      setIsEditingClientComment(false);
                      setRetailReservationError('');
                      setRetailReservationFeedback('');
                    }}
                    aria-pressed={selectedAppointmentId === appointment.id}
                  >
                    <span className="appointment-time">{formatTimeAMPM(appointment.time)}</span>
                    <div>
                      {isCancelled && (
                        <span className="appointment-cancelled-label">CANCELLED</span>
                      )}
                      <strong>{appointment.service}</strong>
                      <span>{client ? client.name : 'Unknown client'}</span>
                      {appointment.stylistName && <span>with {appointment.stylistName}</span>}
                    </div>
                  </button>
                );
              }) : (
                <p className="agenda-empty">Nothing scheduled for this day yet.</p>
              )}
            </div>

            {selectedAppointment && (
              <section
                className={`appointment-detail ${selectedAppointment.status === 'Cancelled' ? 'is-cancelled' : ''}`}
                aria-label="Selected appointment details"
              >
                <div className="appointment-detail-heading">
                  <div>
                    <div className="eyebrow">APPOINTMENT DETAILS</div>
                    <h3>{selectedAppointment.service}</h3>
                  </div>
                  <span className={`appointment-status ${selectedAppointment.status === 'Cancelled' ? 'is-cancelled' : ''}`}>
                    {selectedAppointment.status === 'Cancelled' ? 'CANCELLED' : selectedAppointment.status}
                  </span>
                </div>
                {selectedAppointment.status === 'Cancelled' && (
                  <div className="appointment-cancellation-meta">
                    <span className="detail-label">CANCELLATION</span>
                    <span>
                      {selectedAppointment.cancelledAt
                        ? new Date(selectedAppointment.cancelledAt).toLocaleString()
                        : 'Cancellation time not recorded'}
                    </span>
                  </div>
                )}
                <div className="appointment-facts">
                  <div>
                    <span className="detail-label">DATE</span>
                    <span>{formatDay(new Date(`${selectedAppointment.date}T12:00:00`))}</span>
                  </div>
                  <div>
                    <span className="detail-label">TIME</span>
                    <span>{formatTimeAMPM(selectedAppointment.time)}</span>
                  </div>
                  <div>
                    <span className="detail-label">DURATION</span>
                    <span>{formatDuration(selectedAppointment.durationMinutes)}</span>
                  </div>
                  {!isReceptionist && Number.isFinite(selectedAppointment.servicePrice) && (
                    <div>
                      <span className="detail-label">SERVICE PRICE</span>
                      <span>${selectedAppointment.servicePrice.toFixed(2)}</span>
                    </div>
                  )}
                  {!isReceptionist && selectedAppointment.priceUndetermined && (
                    <div>
                      <span className="detail-label">SERVICE PRICE</span>
                      <span>Consultation needed</span>
                    </div>
                  )}
                  {selectedAppointment.stylistName && (
                    <div>
                      <span className="detail-label">STYLIST</span>
                      <span>{selectedAppointment.stylistName}</span>
                    </div>
                  )}
                </div>
                {!isReceptionist && selectedAppointment.serviceAddOn && (
                  <div className="appointment-service-addon">
                    <div>
                      <span className="detail-label">SERVICE ADD-ON</span>
                      <strong>{selectedAppointment.serviceAddOn.name}</strong>
                    </div>
                    <strong>+${selectedAppointment.serviceAddOn.price.toFixed(2)}</strong>
                  </div>
                )}
                <div className="appointment-client-detail">
                  <span className="detail-label">CLIENT</span>
                  <strong>{selectedAppointmentClient ? selectedAppointmentClient.name : 'Unknown client'}</strong>
                  <span>{selectedAppointmentClient ? selectedAppointmentClient.email : 'No email on file'}</span>
                  <span>{selectedAppointmentClient ? selectedAppointmentClient.phone : 'No phone on file'}</span>
                  {canAccessClientHistory && selectedAppointmentClient && (
                    <button
                      className="open-client-card-button"
                      type="button"
                      onClick={() => openClientCard(selectedAppointment.clientId)}
                    >
                      Open contact card
                    </button>
                  )}
                </div>
                {!isReceptionist && selectedAppointmentRetailItems.length > 0 && (
                  <section className="appointment-retail-reservation" aria-label="Reserved retail products">
                    <div className="appointment-retail-heading">
                      <div>
                        <span className="detail-label">RETAIL RESERVATION</span>
                        <h4>
                          {selectedAppointment.retailPaymentStatus === 'Paid in person'
                            ? 'Payment received at pickup'
                            : selectedAppointment.retailPaymentStatus === 'Reservation cancelled'
                              ? 'Reservation cancelled'
                              : 'Pay at salon pickup'}
                        </h4>
                      </div>
                      <span className={`appointment-retail-status ${
                        selectedAppointment.retailPaymentStatus === 'Paid in person' ? 'is-paid' : ''
                      }`}>
                        {selectedAppointment.retailPaymentStatus || 'Due in person'}
                      </span>
                    </div>
                    <ul>
                      {selectedAppointmentRetailItems.map((item) => (
                        <li key={item.inventoryItemId}>
                          <span>{item.productName} × {item.quantity}</span>
                          <strong>${(item.unitPrice * item.quantity).toFixed(2)}</strong>
                        </li>
                      ))}
                    </ul>
                    <p className="appointment-retail-total">
                      {selectedAppointment.retailPaymentStatus === 'Due in person'
                        ? 'Total due in person'
                        : 'Reservation total'}
                      <strong>
                        ${selectedAppointmentRetailItems.reduce(
                          (total, item) => total + (item.unitPrice * item.quantity),
                          0
                        ).toFixed(2)}
                      </strong>
                    </p>
                    {selectedAppointment.retailPaymentStatus === 'Due in person' && (
                      <div className="appointment-retail-actions">
                        <button
                          type="button"
                          className="retail-payment-button"
                          onClick={handleMarkRetailPaid}
                        >
                          Mark paid in person
                        </button>
                        <button
                          type="button"
                          className="retail-release-button"
                          onClick={handleReleaseRetailReservation}
                        >
                          Cancel product reservation
                        </button>
                      </div>
                    )}
                    {retailReservationError && (
                      <p className="form-message is-error" role="alert">{retailReservationError}</p>
                    )}
                    {retailReservationFeedback && (
                      <p className="form-message" role="status">{retailReservationFeedback}</p>
                    )}
                  </section>
                )}
                {!isReceptionist && <div className="appointment-detail-notes">
                  <span className="detail-label">NOTES</span>
                  <p>{selectedAppointment.notes}</p>
                </div>}
                {selectedAppointment.status !== 'Completed'
                  && selectedAppointment.status !== 'Cancelled' && (
                  <div className="appointment-cancellation-actions">
                    <button
                      type="button"
                      className="cancel-appointment-button"
                      onClick={cancelSelectedAppointment}
                    >
                      Cancel appointment
                    </button>
                  </div>
                )}
                {appointmentFeedback && (
                  <p className="form-message" role="status">{appointmentFeedback}</p>
                )}
                {appointmentError && (
                  <p className="form-message is-error" role="alert">{appointmentError}</p>
                )}
                {!isReceptionist && <section className="appointment-formula" aria-label="Appointment formula">
                  <div className="appointment-formula-heading">
                    <div>
                      <span className="detail-label">PRODUCTS USED</span>
                      <h4>Color formula</h4>
                    </div>
                    {selectedAppointment.status === 'Completed' && (
                      <span className="formula-locked-label">LOCKED</span>
                    )}
                  </div>
                  {selectedAppointmentFormula.length > 0 ? (
                    <ul className="appointment-formula-list">
                      {selectedAppointmentFormula.map((formulaItem) => (
                        <li key={formulaItem.id}>
                          <span>{formulaItem.productName}</span>
                          <strong>{formulaItem.amount} {formulaItem.unit}</strong>
                          {selectedAppointment.status !== 'Completed' && selectedAppointment.status !== 'Cancelled' && (
                            <button
                              type="button"
                              onClick={() => removeFormulaItem(formulaItem.id)}
                              aria-label={`Remove ${formulaItem.productName} from formula`}
                            >
                              Remove
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="formula-empty">No formula recorded for this appointment yet.</p>
                  )}
                  {selectedAppointment.status !== 'Completed'
                    && selectedAppointment.status !== 'Cancelled'
                    && isSelectedAppointmentTrackingInventory
                    && inventoryItems.length > 0 && (
                      <form className="formula-entry-form" onSubmit={addFormulaItem}>
                      <label>
                        Tracked inventory product
                        <select
                          value={formulaProductId}
                          onChange={(event) => setFormulaProductId(event.target.value)}
                          required
                        >
                          <option value="">Select a product</option>
                          {inventoryItems.map((item) => (
                            <option value={item.id} key={item.id}>
                              {item.brandLine ? `${item.brandLine} · ` : ''}{item.product} ({item.packageUnit})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Amount used
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          value={formulaAmount}
                          onChange={(event) => setFormulaAmount(event.target.value)}
                          placeholder="e.g. 30"
                          required
                        />
                      </label>
                      <button type="submit" className="formula-add-button">Add to formula</button>
                      </form>
                  )}
                  {selectedAppointment.status !== 'Completed'
                    && selectedAppointment.status !== 'Cancelled'
                    && !isSelectedAppointmentTrackingInventory && (
                      <form className="formula-entry-form is-manual" onSubmit={addFormulaItem}>
                        <label>
                          Product / shade
                          <input
                            type="text"
                            value={formulaProductName}
                            onChange={(event) => setFormulaProductName(event.target.value)}
                            placeholder="e.g. Color A"
                            required
                          />
                        </label>
                        <label>
                          Amount
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            value={formulaAmount}
                            onChange={(event) => setFormulaAmount(event.target.value)}
                            placeholder="e.g. 30"
                            required
                          />
                        </label>
                        <label>
                          Unit
                          <select
                            value={formulaUnit}
                            onChange={(event) => setFormulaUnit(event.target.value)}
                          >
                            <option value="g">Grams (g)</option>
                            <option value="ml">Milliliters (ml)</option>
                            <option value="oz">Ounces (oz)</option>
                          </select>
                        </label>
                        <button type="submit" className="formula-add-button">Add to formula</button>
                      </form>
                  )}
                  {selectedAppointment.status !== 'Completed'
                    && selectedAppointment.status !== 'Cancelled'
                    && isSelectedAppointmentTrackingInventory
                    && inventoryItems.length === 0 && (
                    <p className="formula-empty">
                      Add products in Inventory before recording an inventory-linked formula.
                    </p>
                  )}
                  <p className="formula-stock-note">
                    {selectedAppointment.status === 'Completed'
                      ? selectedAppointmentFormula.length && selectedAppointment.tracksInventory
                        ? 'This formula is locked with the completed appointment. Its stock deduction was recorded once.'
                        : selectedAppointmentFormula.length
                          ? 'This formula is saved with the appointment for reference. Inventory was off, so stock was not changed.'
                        : 'This appointment is complete; no inventory formula was recorded.'
                      : isSelectedAppointmentTrackingInventory
                        ? 'Inventory is on. Formulas use inventory products and are deducted automatically when the appointment is completed.'
                        : selectedAppointmentFormula.length
                          ? 'Inventory is off. This manual formula is for reference only; it will not change stock.'
                          : 'Inventory is off. You may save a manual formula here without changing stock.'}
                  </p>
                  {formulaError && <p className="form-message is-error" role="alert">{formulaError}</p>}
                  {selectedAppointment.status === 'Cancelled' ? (
                    <p className="formula-completed-note">
                      Cancelled {selectedAppointment.cancelledAt
                        ? new Date(selectedAppointment.cancelledAt).toLocaleString()
                        : ''}. This appointment is no longer scheduled.
                    </p>
                  ) : selectedAppointment.status !== 'Completed' ? (
                    <button
                      type="button"
                      className="complete-appointment-button"
                      onClick={finishAppointment}
                    >
                      Mark appointment complete
                    </button>
                  ) : (
                    <>
                      <p className="formula-completed-note">
                        Completed {selectedAppointment.completedAt
                          ? new Date(selectedAppointment.completedAt).toLocaleString()
                          : ''}. This formula can’t change current stock again.
                      </p>
                      <section className="client-comment-preview" aria-label="Client feedback preview">
                        <div className="client-comment-preview-heading">
                          <div>
                            <span className="detail-label">PREVIEW ONLY</span>
                            <h4>Optional client comment</h4>
                          </div>
                        </div>
                        <p>
                          Simulates an optional post-visit client comment. The client form is not
                          connected; comments are saved only in this browser preview.
                        </p>
                        {selectedAppointment.clientComment && !isEditingClientComment ? (
                          <div className="client-comment-saved">
                            <span className={`client-comment-visibility is-${selectedAppointment.clientCommentVisibility}`}>
                              {selectedAppointment.clientCommentVisibility === 'public'
                                ? 'Public profile preview'
                                : 'Private · salon only'}
                            </span>
                            <blockquote>{selectedAppointment.clientComment}</blockquote>
                            <button type="button" className="client-comment-edit-button" onClick={openClientCommentForm}>
                              Edit comment
                            </button>
                          </div>
                        ) : isEditingClientComment ? (
                          <form className="client-comment-form" onSubmit={saveClientComment}>
                            <label>
                              Client comment
                              <textarea
                                value={clientCommentDraft}
                                onChange={(event) => setClientCommentDraft(event.target.value)}
                                rows="3"
                                maxLength="1000"
                                placeholder="Enter the comment the client would like to leave"
                                required
                              />
                            </label>
                            <label>
                              Visibility · chosen by stylist
                              <select
                                value={clientCommentVisibility}
                                onChange={(event) => setClientCommentVisibility(event.target.value)}
                              >
                                <option value="private">Private — salon staff only</option>
                                <option value="public">Public — stylist profile preview</option>
                              </select>
                            </label>
                            {clientCommentError && (
                              <p className="form-message is-error" role="alert">{clientCommentError}</p>
                            )}
                            <div className="client-comment-form-actions">
                              <button
                                type="button"
                                className="client-comment-edit-button"
                                onClick={() => {
                                  setIsEditingClientComment(false);
                                  setClientCommentError('');
                                }}
                              >
                                Cancel
                              </button>
                              <button type="submit" className="complete-appointment-button">
                                Save comment preview
                              </button>
                            </div>
                          </form>
                        ) : (
                          <button
                            type="button"
                            className="complete-appointment-button"
                            onClick={openClientCommentForm}
                          >
                            Add client comment
                          </button>
                        )}
                        {clientCommentFeedback && (
                          <p className="form-message" role="status">{clientCommentFeedback}</p>
                        )}
                      </section>
                    </>
                  )}
                </section>}
              </section>
            )}

            <form className="appointment-form" onSubmit={addAppointment}>
              <h3>Add an appointment</h3>
              <label>
                Client
                <select
                  value={appointmentClientId}
                  onChange={(event) => setAppointmentClientId(event.target.value)}
                >
                  {clients.map((client) => (
                    <option value={client.id} key={client.id}>{client.name}</option>
                  ))}
                </select>
              </label>
              <label>
                Employee
                <select
                  value={appointmentStylistId}
                  onChange={(event) => {
                    setAppointmentStylistId(event.target.value);
                    setAppointmentServiceIds([]);
                  }}
                  required
                >
                  {stylists.map((stylist) => (
                    <option value={stylist.id} key={stylist.id}>{stylist.name}</option>
                  ))}
                </select>
              </label>
              <fieldset className="appointment-service-options">
                <legend>Services</legend>
                {serviceCatalog
                  .map((service) => (
                    <label key={service.id}>
                      <input
                        type="checkbox"
                        disabled={!Number.isFinite(service.price)
                          || !Number.isInteger(service.durationMinutes)
                          || service.durationMinutes < 5}
                        checked={appointmentServiceIds.includes(service.id)}
                        onChange={(event) => {
                          const nextIds = event.target.checked
                            ? [...appointmentServiceIds, service.id]
                            : appointmentServiceIds.filter((id) => id !== service.id);
                          setAppointmentServiceIds(nextIds);
                          const nextDuration = serviceCatalog
                            .filter((item) => nextIds.includes(item.id))
                            .reduce((total, item) => total + item.durationMinutes, 0)
                            + (appointmentCustomServiceEnabled
                              ? Number(appointmentCustomServiceDuration) || 0
                              : 0);
                          if (nextDuration >= 5 && nextDuration <= 1440) {
                            setAppointmentDurationMinutes(nextDuration);
                          }
                        }}
                      />
                      {service.name} · {Number.isFinite(service.price)
                        && Number.isInteger(service.durationMinutes)
                        ? `$${service.price.toFixed(2)} · ${service.durationMinutes} min`
                        : 'Price and duration needed'}
                    </label>
                  ))}
                {!serviceCatalog.length && <span>No services are in the salon catalog yet.</span>}
              </fieldset>
              <label className="appointment-custom-service-toggle">
                <input
                  type="checkbox"
                  checked={appointmentCustomServiceEnabled}
                  onChange={(event) => {
                    const enabled = event.target.checked;
                    setAppointmentCustomServiceEnabled(enabled);
                    const selectedDuration = selectedAppointmentServices.reduce(
                      (total, service) => total + service.durationMinutes,
                      0
                    );
                    const nextDuration = selectedDuration
                      + (enabled ? Number(appointmentCustomServiceDuration) || 60 : 0);
                    if (nextDuration >= 5 && nextDuration <= 1440) {
                      setAppointmentDurationMinutes(nextDuration || defaultAppointmentDuration);
                    }
                  }}
                />
                Other / Custom Service
              </label>
              {appointmentCustomServiceEnabled && (
                <>
                  <label>
                    Custom service name
                    <input
                      type="text"
                      maxLength="100"
                      value={appointmentCustomServiceName}
                      onChange={(event) => setAppointmentCustomServiceName(event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Custom service price
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={appointmentCustomServicePrice}
                      onChange={(event) => setAppointmentCustomServicePrice(event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Custom service duration (minutes)
                    <input
                      type="number"
                      min="5"
                      max="1440"
                      step="5"
                      value={appointmentCustomServiceDuration}
                      onChange={(event) => {
                        setAppointmentCustomServiceDuration(event.target.value);
                        const nextDuration = selectedAppointmentServices.reduce(
                          (total, service) => total + service.durationMinutes,
                          0
                        ) + (Number(event.target.value) || 0);
                        if (nextDuration >= 5 && nextDuration <= 1440) {
                          setAppointmentDurationMinutes(nextDuration);
                        }
                      }}
                      required
                    />
                  </label>
                </>
              )}
              {!isReceptionist && (
                <fieldset className="appointment-pricing-options">
                  <legend>Appointment pricing</legend>
                  <label>
                    <input
                      type="radio"
                      name="appointment-pricing"
                      value="salon"
                      checked={appointmentPricingMode === 'salon'}
                      onChange={() => {
                        setAppointmentPricingMode('salon');
                        setAppointmentCustomPrice('');
                        setAppointmentPriceUndetermined(false);
                      }}
                    />
                    Use Salon Pricing
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="appointment-pricing"
                      value="custom"
                      checked={appointmentPricingMode === 'custom'}
                      onChange={() => setAppointmentPricingMode('custom')}
                    />
                    Custom Price
                  </label>
                  {appointmentPricingMode === 'salon' && (
                    <span>
                      Salon total: ${(
                        selectedAppointmentServices.reduce(
                          (total, service) => total + service.price,
                          0
                        ) + (appointmentCustomServiceEnabled
                          ? Number(appointmentCustomServicePrice) || 0
                          : 0)
                      ).toFixed(2)}
                    </span>
                  )}
                  {appointmentPricingMode === 'custom' && (
                    <>
                      <label>
                        Custom appointment price
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={appointmentCustomPrice}
                          onChange={(event) => setAppointmentCustomPrice(event.target.value)}
                          disabled={appointmentPriceUndetermined}
                          required={!appointmentPriceUndetermined}
                        />
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={appointmentPriceUndetermined}
                          onChange={(event) => {
                            setAppointmentPriceUndetermined(event.target.checked);
                            if (event.target.checked) {
                              setAppointmentCustomPrice('');
                            }
                          }}
                        />
                        Price undetermined — consultation needed
                      </label>
                    </>
                  )}
                </fieldset>
              )}
              <label>
                Add-on service <span>(optional)</span>
                <select
                  value={appointmentServiceAddOnId}
                  onChange={(event) => setAppointmentServiceAddOnId(event.target.value)}
                >
                  <option value="">No add-on</option>
                  {sampleBookingAddOns.map((addOn) => (
                    <option value={addOn.id} key={addOn.id}>
                      {addOn.name} +${addOn.price.toFixed(2)}
                    </option>
                  ))}
                </select>
              </label>
              {selectedServiceAddOn && (
                <p className="appointment-service-addon-estimate">
                  Add-on fee: +${selectedServiceAddOn.price.toFixed(2)}
                </p>
              )}
              <div className="time-slot-container">
                <label className="time-slot-label">Time</label>
                <div className="time-slot-scroller">
                  {generateTimeSlots(7, 19, 15).map((slot) => (
                    <button
                      type="button"
                      key={slot.time24}
                      className={`time-slot-button ${slot.time24 === appointmentTime ? 'is-selected' : ''}`}
                      onClick={() => setAppointmentTime(slot.time24)}
                      aria-pressed={slot.time24 === appointmentTime}
                    >
                      {slot.timeAMPM}
                    </button>
                  ))}
                </div>
              </div>
              <fieldset className="duration-fieldset">
                <legend>Duration</legend>
                <div className="duration-selects">
                  <label>
                    Hours
                    <select
                      value={appointmentDurationHours}
                      onChange={(event) => {
                        setAppointmentDurationHours(event.target.value);
                        if (event.target.value === '24') {
                          setAppointmentDurationRemainder('0');
                        }
                      }}
                    >
                      {Array.from({ length: 25 }, (_, hour) => (
                        <option value={hour} key={hour}>{hour}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Minutes
                    <select
                      value={appointmentDurationRemainder}
                      onChange={(event) => setAppointmentDurationRemainder(event.target.value)}
                    >
                      {(appointmentDurationHours === '24' ? [0] : Array.from({ length: 12 }, (_, index) => index * 5))
                        .map((minute) => (
                          <option value={minute} key={minute}>{minute}</option>
                        ))}
                    </select>
                  </label>
                </div>
              </fieldset>
              {appointmentError && <p className="form-message is-error" role="alert">{appointmentError}</p>}
              {appointmentFeedback && <p className="form-message" role="status">{appointmentFeedback}</p>}
              <button className="add-appointment-button" type="submit">Add to day</button>
            </form>

            {showOverlapConfirmation && (
              <div className="overlap-confirmation-modal" role="dialog" aria-labelledby="overlap-title" aria-modal="true">
                <div className="overlap-confirmation-content">
                  <h2 id="overlap-title">Appointment Conflict</h2>
                  <div className="overlap-conflict-details">
                    <p>This time overlaps with another appointment for {pendingAppointmentData?.stylist?.name || 'this stylist'}:</p>
                    {overlapConflicts.map((conflict) => {
                      const conflictStart = formatTimeAMPM(conflict.time);
                      const conflictEnd = (() => {
                        const [hours, minutes] = (conflict.time || '').split(':').map(Number);
                        const totalMinutes = (hours * 60 + minutes) + Number(conflict.durationMinutes || 0);
                        const endHours = Math.floor(totalMinutes / 60);
                        const endMinutes = totalMinutes % 60;
                        const endTime24 = `${String(endHours).padStart(2, '0')}:${String(endMinutes).padStart(2, '0')}`;
                        return formatTimeAMPM(endTime24);
                      })();
                      const conflictClient = clients.find((item) => item.id === conflict.clientId);
                      const clientName = conflictClient?.name || 'Unknown Client';
                      return (
                        <div key={conflict.id} className="conflict-info">
                          <div className="conflict-service">{conflict.service || 'Unknown Service'}</div>
                          <div className="conflict-client">{clientName}</div>
                          <div className="conflict-time">{conflictStart} - {conflictEnd}</div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="overlap-confirmation-actions">
                    <button
                      type="button"
                      className="confirmation-button is-cancel"
                      onClick={() => handleOverlapConfirmation(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="confirmation-button is-confirm"
                      onClick={() => handleOverlapConfirmation(true)}
                    >
                      Yes, Book Anyway
                    </button>
                  </div>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {salonWorkspace && view === 'calendar' && !isReceptionist && (
       <section className="salon-team-section" aria-labelledby="salon-team-heading">
         <div className="salon-team-heading">
           <div>
             <div className="eyebrow">YOUR PEOPLE</div>
             <h2 id="salon-team-heading">Meet the team.</h2>
             <p>Employee profiles connect their appointments here with stylist promotions.</p>
           </div>
           {canManageSalon && <button
             type="button"
             className="add-employee-trigger"
             onClick={() => {
               setStylistDraft({ name: '', role: '', bio: '', photoDataUrl: '' });
               setStylistError('');
               setIsAddingStylist((current) => !current);
             }}
             disabled={isSavingStylist}
             aria-expanded={isAddingStylist}
           >
             <span aria-hidden="true">+</span> Add employee
           </button>}
         </div>

         {isAddingStylist && (
           <form className="employee-profile-form" onSubmit={addStylist}>
             <h3>New employee profile</h3>
             <div className="employee-profile-fields">
               <label>
                 Name
                 <input
                   type="text"
                   value={stylistDraft.name}
                   onChange={(event) => setStylistDraft({ ...stylistDraft, name: event.target.value })}
                   maxLength={70}
                   disabled={isSavingStylist}
                   required
                 />
               </label>
               <label>
                 Role or specialty
                 <input
                   type="text"
                   value={stylistDraft.role}
                   onChange={(event) => setStylistDraft({ ...stylistDraft, role: event.target.value })}
                   maxLength={70}
                   placeholder="e.g. Colorist"
                   disabled={isSavingStylist}
                   required
                 />
               </label>
               <label className="employee-bio-field">
                 Short bio
                 <textarea
                   value={stylistDraft.bio}
                   onChange={(event) => setStylistDraft({ ...stylistDraft, bio: event.target.value })}
                   maxLength={240}
                   rows={3}
                   disabled={isSavingStylist}
                   required
                 />
               </label>
               <label>
                 Profile photo (optional)
                 <input type="file" accept="image/*" onChange={readStylistPhoto} disabled={isSavingStylist} />
                 <span className="employee-photo-help">Image files up to 2 MB. Preview only; not uploaded.</span>
               </label>
             </div>
             {stylistDraft.photoDataUrl && (
               <div className="employee-photo-preview">
                 <img src={stylistDraft.photoDataUrl} alt="Selected employee profile preview" />
                 <button
                   type="button"
                   className="text-button"
                   onClick={() => setStylistDraft({ ...stylistDraft, photoDataUrl: '' })}
                   disabled={isSavingStylist}
                 >
                   Remove photo
                 </button>
               </div>
             )}
             {stylistError && <p className="form-message is-error" role="alert">{stylistError}</p>}
             <div className="salon-form-actions">
               <button type="button" className="cancel-edit-button" onClick={() => setIsAddingStylist(false)} disabled={isSavingStylist}>
                 Cancel
               </button>
               <button type="submit" className="save-contact-button" disabled={isSavingStylist}>
                 {isSavingStylist ? 'Saving...' : 'Add to team'}
               </button>
             </div>
             <p className="salon-preview-note">
               {workspaceStorage.mode === 'forge'
                 ? 'Team details are saved to the salon workspace. Photos remain preview-only.'
                 : 'Team profiles and photos are preview-only and are not saved.'}
             </p>
           </form>
         )}

         <div className="salon-team-grid">
           {stylists.map((stylist) => {
             const appointmentCount = appointments
               .filter((appointment) => (
                 Array.isArray(appointment.stylistIds)
                   ? appointment.stylistIds.includes(stylist.id)
                   : appointment.stylistId === stylist.id
               )).length;
             const promotionCount = promotions
               .filter((promotion) => promotion.stylistId === stylist.id).length;
             return (
               <article className="salon-employee-card" key={stylist.id}>
                 <div className="salon-employee-profile">
                   {stylist.photoDataUrl ? (
                     <img className="salon-employee-photo" src={stylist.photoDataUrl} alt="" />
                   ) : (
                     <span className="salon-employee-initials" aria-hidden="true">
                       {getNameInitials(stylist.name)}
                     </span>
                   )}
                   <div>
                     <h3>{stylist.name}</h3>
                     <span>{stylist.role}</span>
                   </div>
                 </div>
                 <p className="salon-employee-bio">{stylist.bio}</p>
                 <div className="salon-employee-stats">
                   <span><strong>{appointmentCount}</strong> appointments</span>
                   <span><strong>{promotionCount}</strong> promotions</span>
                 </div>
                 {!isReceptionist && <button
                   type="button"
                   className="employee-promotions-link"
                   onClick={() => onNavigate('promotions')}
                 >
                   Manage promotions <span aria-hidden="true">→</span>
                 </button>}
               </article>
             );
           })}
         </div>
         <p className="salon-preview-note">
           {workspaceStorage.mode === 'forge'
             ? 'Saved team profiles are shared with Promotions. Photos remain preview-only.'
             : 'Employee profiles and photos are preview data and will reset when this app is refreshed.'}
         </p>
       </section>
      )}

      {cancelConfirmationAppointmentId && selectedAppointment && selectedAppointmentClient && (
        <div className="cancel-appointment-backdrop">
          <section
            className="cancel-appointment-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-appointment-title"
          >
            <h2 id="cancel-appointment-title">Cancel Appointment?</h2>
            <div className="cancel-appointment-details">
              <p>
                <strong>Service:</strong> {selectedAppointment.service}
              </p>
              <p>
                <strong>Client:</strong> {selectedAppointmentClient.name}
              </p>
            </div>
            <div className="cancel-appointment-actions">
              <button
                type="button"
                className="cancel-appointment-modal-keep"
                onClick={() => setCancelConfirmationAppointmentId(null)}
              >
                Keep Appointment
              </button>
              <button
                type="button"
                className="cancel-appointment-modal-confirm"
                onClick={confirmCancelAppointment}
              >
                Cancel Appointment
              </button>
            </div>
          </section>
        </div>
      )}

      <p className="honesty-note">
        {salonWorkspace && view === 'calendar'
          ? workspaceStorage.mode === 'forge'
            ? 'Appointments, service booking requests, and client records are saved to Forge for authorized salon accounts. Live cancellation notices require configured delivery providers.'
            : `Sample appointments are fictional. Service-menu bookings are ${serviceBookingStorageDescription}; manual calendar changes are preview-only. This calendar does not send reminders or messages.`
          : `Sample client records are fictional and not saved. Clients created from service-menu bookings are ${serviceBookingStorageDescription}; other edits remain preview-only.`}
      </p>
    </div>
  );
}

function WhyChoosePage({ onNavigate, enabledSections }) {
  return (
    <div className="page-wrap">
      <section className="welcome-row">
        <div>
          <div className="eyebrow">WHY CHOOSE SASSO PRO</div>
          <h1>Your craft. Your clients.<br /><em>Your business.</em></h1>
          <p className="welcome-copy">
            Sasso Pro brings the everyday tools behind a beauty business together:
            client relationships, appointment planning, team offers, professional
            events, and inventory tracking.
          </p>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="art-ring art-ring-one" />
          <div className="art-ring art-ring-two" />
          <div className="art-sun">S</div>
          <span className="art-spark art-spark-one">✳</span>
          <span className="art-spark art-spark-two">✦</span>
        </div>
      </section>

      <section className="start-panel">
        <div className="panel-copy">
          <div className="eyebrow eyebrow-light">MADE FOR BEAUTY PROFESSIONALS</div>
          <h2>More room for your craft.</h2>
          <p>
            Keep the practical business details close, grow your team’s visibility,
            and make it easier for clients to request the services they want.
          </p>
          <button
            className="text-button light-button"
            type="button"
            onClick={() => onNavigate(enabledSections.clients ? 'clients' : 'salon')}
          >
            Go to your workspace <span aria-hidden="true">→</span>
          </button>
        </div>
        <div className="panel-note">
          <span className="note-line" />
          <span>CLIENT GROWTH</span>
          <p>BUILT FOR YOUR DAY</p>
          <strong>Tools that<br />work together</strong>
          <span className="note-caption">Manage clients, appointments, salon offers, community events, and inventory. Client discovery can live in a separate Sasso app.</span>
        </div>
      </section>

      <section className="sections-block">
        <div className="section-heading">
          <div>
            <div className="eyebrow">THE PRODUCT MAP</div>
            <h2>Made for the beauty industry.</h2>
          </div>
          <span className="sample-label"><span /> PREVIEW WORKFLOWS + PRODUCT OUTLINE</span>
        </div>
        <div className="section-grid">
          {sections
            .filter((section) => enabledSections[section.id])
            .map((section) => (
            <button
              className="section-card"
              type="button"
              key={section.id}
              onClick={() => onNavigate(section.id)}
            >
              <span className="card-topline">
                <span className="card-arrow" aria-hidden="true">↗</span>
              </span>
              <span className="card-name">{section.name}</span>
              <span className="card-description">{section.description}</span>
              <span className="card-audience">{section.audience}</span>
            </button>
          ))}
        </div>
      </section>

      <p className="honesty-note">
        Clients, appointments, community events, promotions, and inventory have interactive preview workflows.
        Preview data is not saved and
        resets when this page is refreshed.
      </p>
    </div>
  );
}

function SectionPage({ section, onBack }) {
  return (
    <div className="page-wrap section-page">
      <button className="back-link" type="button" onClick={onBack}>
        <span aria-hidden="true">←</span> Back to overview
      </button>
      <div className="eyebrow">{section.audience}</div>
      <div className="section-page-title">
        <div>
          <h1>{section.title}</h1>
          <p className="welcome-copy">{section.description}</p>
        </div>
      </div>

      <section className="outline-card">
        <div className="outline-card-heading">
          <div>
            <div className="eyebrow">WHAT BELONGS HERE</div>
            <h2>{section.name}, at a glance.</h2>
          </div>
          <span className="planned-pill">PLANNED EXPERIENCE</span>
        </div>
        <ul className="feature-list">
          {section.features.map((feature) => (
            <li key={feature}>
              <span className="feature-mark" aria-hidden="true" />
              <span>{feature}</span>
              <span className="feature-status">IN THE PRODUCT OUTLINE</span>
            </li>
          ))}
        </ul>
        <p className="honesty-note section-honesty">
          This page describes the intended experience. It does not yet contain working
          workflows or real salon data.
        </p>
      </section>

      <section className="next-step">
        <span className="next-step-mark" aria-hidden="true">✳</span>
        <div>
          <div className="eyebrow">BUILT IN SMALL, WORKING STEPS</div>
          <p>Sasso Pro is the professional app. Consumer Sasso will be a separate app connected through shared services where appropriate.</p>
        </div>
        <button className="text-button" type="button" onClick={onBack}>
          See the product map <span aria-hidden="true">→</span>
        </button>
      </section>
    </div>
  );
}

export default App;





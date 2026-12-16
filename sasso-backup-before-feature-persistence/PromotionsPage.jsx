import React, { useEffect, useRef, useState } from 'react';
import './PromotionsPage.css';
import { sampleBookingAddOns } from '../../../shared/bookingAddOns';

const toDateInputValue = (date) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, '0'),
  String(date.getDate()).padStart(2, '0'),
].join('-');

const getTomorrow = () => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return tomorrow;
};

const formatDate = (dateValue) => new Date(`${dateValue}T12:00:00`).toLocaleDateString(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const normalizeLocation = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

const getInitials = (name) => name
  .split(/\s+/)
  .slice(0, 2)
  .map((part) => part.charAt(0).toUpperCase())
  .join('');

const createOfferDraft = () => ({
  title: '',
  discount: '',
  service: '',
  stylistId: '',
  expiresAt: toDateInputValue(getTomorrow()),
  description: '',
  redemptionInstructions: '',
  durationMinutes: '45',
});

const createBookingDraft = (stylistId) => ({
  stylistId,
  date: toDateInputValue(getTomorrow()),
  time: '10:00',
  name: '',
  email: '',
  phone: '',
  note: '',
  serviceAddOnId: '',
  retailQuantities: {},
});

const createServiceDraft = () => ({
  name: '',
  price: '',
  durationMinutes: '60',
});

const createCollaborationDraft = () => ({
  recipientAccountId: '',
  requesterServiceId: '',
  title: '',
  desiredSpecialty: '',
  description: '',
  expiresAt: toDateInputValue(getTomorrow()),
});

const createCollaborationBookingDraft = () => ({
  collaborationId: '',
  date: toDateInputValue(getTomorrow()),
  time: '10:00',
  name: '',
  email: '',
  phone: '',
  note: '',
});

function PromotionsPage({
  salon,
  setSalon,
  stylists,
  setStylists,
  serviceCatalog = [],
  serviceBookingProfiles = [],
  currentStylistId = '',
  onSaveServiceCatalog,
  onSaveBookingPreferences,
  onDeleteServiceCatalog,
  workspaceStorage,
  promotions,
  setPromotions,
  collaborationWorkspace,
  onCreateCollaborationRequest,
  onRespondToCollaborationRequest,
  onCreateCollaborationBookingRequest,
  bookingRequests,
  promotionUsage,
  inventoryItems,
  retailProducts,
  retailEnabled,
  getAvailableRetailQuantity,
  onCreateBookingRequest,
  onRespondToBookingRequest,
}) {
  const [selectedPromotionId, setSelectedPromotionId] = useState(
    promotions.length ? promotions[0].id : null
  );
  const [activeEditor, setActiveEditor] = useState(null);
  const [salonDraft, setSalonDraft] = useState(salon);
  const [stylistDraft, setStylistDraft] = useState({ name: '', role: '', bio: '' });
  const [serviceDraft, setServiceDraft] = useState(createServiceDraft);
  const [editingServiceId, setEditingServiceId] = useState('');
  const [bookingPreferenceDraft, setBookingPreferenceDraft] = useState([]);
  const [isSavingBookingPreferences, setIsSavingBookingPreferences] = useState(false);
  const [offerDraft, setOfferDraft] = useState(createOfferDraft);
  const [bookingDraft, setBookingDraft] = useState(createBookingDraft(''));
  const [isBookingOpen, setIsBookingOpen] = useState(false);
  const [selectedServiceBookingEntry, setSelectedServiceBookingEntry] = useState(null);
  const [locationSearch, setLocationSearch] = useState('');
  const [formError, setFormError] = useState('');
  const [pageFeedback, setPageFeedback] = useState('');
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);
  const [collaborationDraft, setCollaborationDraft] = useState(createCollaborationDraft);
  const [collaborationBookingDraft, setCollaborationBookingDraft] = useState(
    createCollaborationBookingDraft
  );
  const [selectedCollaborationBookingId, setSelectedCollaborationBookingId] = useState('');
  const [collaborationResponseDrafts, setCollaborationResponseDrafts] = useState({});
  const [isSubmittingCollaborationBooking, setIsSubmittingCollaborationBooking] = useState(false);
  const [bookingPriceDrafts, setBookingPriceDrafts] = useState({});
  const bookingSubmissionInProgress = useRef(false);

  const today = toDateInputValue(new Date());
  const activePromotions = promotions.filter((promotion) => promotion.expiresAt >= today);
  const normalizedLocationSearch = normalizeLocation(locationSearch.trim());
  const visiblePromotions = activePromotions.filter((promotion) => (
    !normalizedLocationSearch || normalizeLocation(salon.location).includes(normalizedLocationSearch)
  ));
  const selectedPromotion = visiblePromotions.find(
    (promotion) => promotion.id === selectedPromotionId
  ) || visiblePromotions[0] || null;
  const eligibleStylists = selectedPromotion && selectedPromotion.stylistId
    ? stylists.filter((stylist) => stylist.id === selectedPromotion.stylistId)
    : stylists;
  const pendingRequests = bookingRequests.filter(
    (request) => request.status === 'Pending confirmation'
  );
  const canSetCustomBookingPrice = ['owner', 'manager', 'stylist'].includes(
    workspaceStorage.role
  );
  const recentRequests = bookingRequests.filter(
    (request) => request.status !== 'Pending confirmation'
  );
  const normalizedBookingEmail = bookingDraft.email.trim().toLowerCase();
  const bookingEmailAlreadyUsed = Boolean(!selectedServiceBookingEntry
    && selectedPromotion && normalizedBookingEmail
    && promotionUsage.some((usage) => (
      usage.promotionId === selectedPromotion.id && usage.email === normalizedBookingEmail
    )));
  const availableRetailProducts = retailEnabled
    ? retailProducts.filter((product) => product.isListed)
    : [];
  const selectedRetailItems = availableRetailProducts
    .map((product) => ({
      inventoryItemId: product.inventoryItemId,
      quantity: Number(bookingDraft.retailQuantities[product.inventoryItemId] || 0),
    }))
    .filter((item) => item.quantity > 0);
  const selectedRetailTotal = selectedRetailItems.reduce((total, selectedItem) => {
    const retailProduct = availableRetailProducts.find(
      (product) => product.inventoryItemId === selectedItem.inventoryItemId
    );
    return total + (retailProduct ? retailProduct.price * selectedItem.quantity : 0);
  }, 0);
  const selectedServiceAddOn = sampleBookingAddOns.find(
    (addOn) => addOn.id === bookingDraft.serviceAddOnId
  );
  const serviceStorageMessage = workspaceStorage.error
    || (workspaceStorage.mode === 'forge'
      ? 'Service and collaboration bookings save in Forge for authorized salon accounts. Standard promotions and retail remain previews.'
      : workspaceStorage.mode === 'browser-preview'
        ? 'Service bookings save only in this browser preview; they are not shared or public.'
        : workspaceStorage.mode === 'loading'
          ? 'Loading the saved salon service workspace…'
          : 'Saved salon workspace unavailable. Service bookings cannot be saved.');
  const canManageServiceMenu = workspaceStorage.mode === 'browser-preview'
    || ['owner', 'manager'].includes(workspaceStorage.role);
  const currentBookingProfile = serviceBookingProfiles.find(
    (profile) => profile.stylistId === currentStylistId
  );
  const canEditBookingPreferences = workspaceStorage.role === 'stylist'
    && Boolean(currentStylistId);
  const ownCollaborationServices = serviceCatalog
    .filter((service) => Number.isFinite(service.price)
      && Number.isInteger(service.durationMinutes)
      && service.durationMinutes >= 5)
    .map((service) => ({
      ...service,
      stylistId: collaborationWorkspace.currentStylistId,
      stylistName: currentBookingProfile
        ? currentBookingProfile.stylistName
        : collaborationWorkspace.currentStylistId,
    }));
  const pendingCollaborationRequests = collaborationWorkspace.requests.filter(
    (request) => request.status === 'Pending' && request.expiresAt >= today
  );
  const incomingCollaborationRequests = pendingCollaborationRequests.filter(
    (request) => request.recipientAccountId === collaborationWorkspace.currentAccountId
  );
  const outgoingCollaborationRequests = pendingCollaborationRequests.filter(
    (request) => request.requesterAccountId === collaborationWorkspace.currentAccountId
  );

  useEffect(() => {
    setBookingPreferenceDraft(currentBookingProfile
      ? currentBookingProfile.serviceIds
      : []);
  }, [
    currentStylistId,
    currentBookingProfile && currentBookingProfile.serviceIds.join(','),
  ]);

  const openEditor = (editor) => {
    setActiveEditor(editor);
    setFormError('');
    setPageFeedback('');
    setIsBookingOpen(false);
    setSelectedServiceBookingEntry(null);
    if (editor === 'salon') {
      setSalonDraft({ ...salon });
    } else if (editor === 'stylist') {
      setStylistDraft({ name: '', role: '', bio: '' });
    } else if (editor === 'promotion') {
      setOfferDraft(createOfferDraft());
    } else if (editor === 'collaboration') {
      setCollaborationDraft(createCollaborationDraft());
    }
  };

  const closeEditor = () => {
    setActiveEditor(null);
    setFormError('');
  };

  const saveSalonProfile = (event) => {
    event.preventDefault();
    const name = salonDraft.name.trim();
    const location = salonDraft.location.trim();
    const about = salonDraft.about.trim();
    if (!name || !location || !about) {
      setFormError('Complete the salon name, location, and profile description.');
      return;
    }
    setSalon((currentSalon) => ({ ...currentSalon, name, location, about }));
    setActiveEditor(null);
    setFormError('');
    setPageFeedback('Salon profile updated in this preview only.');
  };

  const openServiceMenuEditor = (service = null) => {
    setActiveEditor('service-menu');
    setEditingServiceId(service ? service.id : '');
    setServiceDraft(service
      ? {
        name: service.name,
        price: service.price === null || service.price === undefined
          ? ''
          : String(service.price),
        durationMinutes: service.durationMinutes === null
          || service.durationMinutes === undefined
          ? ''
          : String(service.durationMinutes),
      }
      : createServiceDraft());
    setFormError('');
    setIsBookingOpen(false);
    setSelectedServiceBookingEntry(null);
  };

  const saveSalonService = async (event) => {
    event.preventDefault();
    const name = serviceDraft.name.trim();
    const price = Number(serviceDraft.price);
    const durationMinutes = Number(serviceDraft.durationMinutes);
    if (!name || !serviceDraft.price.trim() || !Number.isFinite(price) || price < 0
      || !serviceDraft.durationMinutes.trim()
      || !Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 1440) {
      setFormError('Enter a service name, valid price, and duration between 5 minutes and 24 hours.');
      return;
    }
    if (serviceCatalog.some((service) => (
      service.id !== editingServiceId
      && service.name.toLowerCase() === name.toLowerCase()
    ))) {
      setFormError('A service with that name already exists in the salon catalog.');
      return;
    }

    const existingService = serviceCatalog.find((service) => service.id === editingServiceId);
    const catalogService = {
      id: existingService ? existingService.id : `preview-salon-service-${Date.now()}`,
      name,
      price,
      durationMinutes,
      ...(existingService && existingService.isPreset ? { isPreset: true } : {}),
    };
    const saveResult = await onSaveServiceCatalog(catalogService);
    if (!saveResult.saved) {
      setFormError(saveResult.message || 'Could not save this catalog service.');
      return;
    }
    setServiceDraft(createServiceDraft());
    setEditingServiceId('');
    setFormError('');
    setPageFeedback(workspaceStorage.mode === 'forge'
      ? 'Service saved to the shared salon catalog in Forge.'
      : 'Service saved to the shared catalog in this browser preview only.');
  };

  const removeSalonService = async (serviceId) => {
    const saveResult = await onDeleteServiceCatalog(serviceId);
    if (!saveResult.saved) {
      setPageFeedback(saveResult.message || 'Could not remove this catalog service.');
      return;
    }
    if (selectedServiceBookingEntry && selectedServiceBookingEntry.id === serviceId) {
      setSelectedServiceBookingEntry(null);
    }
    setFormError('');
    setPageFeedback(workspaceStorage.mode === 'forge'
      ? 'Service removed from the salon catalog and all stylist assignments.'
      : 'Service removed from the preview catalog and all stylist assignments.');
  };

  const openServiceMenuBooking = (service, assignment) => {
    const stylist = stylists.find((item) => item.id === assignment.stylistId)
      || (assignment.stylistName
        ? { id: assignment.stylistId, name: assignment.stylistName }
        : null);
    if (!stylist) {
      setPageFeedback('That service is not available because its employee profile is missing.');
      return;
    }
    setSelectedServiceBookingEntry({
      ...service,
      stylistId: assignment.stylistId,
      stylistName: assignment.stylistName,
    });
    setBookingDraft(createBookingDraft(stylist.id));
    setActiveEditor(null);
    setIsBookingOpen(false);
    setFormError('');
    setPageFeedback('');
  };

  const saveBookingPreferences = async (event) => {
    event.preventDefault();
    if (!currentStylistId || typeof onSaveBookingPreferences !== 'function') {
      setFormError('This stylist booking profile is not available to edit.');
      return;
    }
    setIsSavingBookingPreferences(true);
    let result;
    try {
      result = await onSaveBookingPreferences(currentStylistId, bookingPreferenceDraft);
    } finally {
      setIsSavingBookingPreferences(false);
    }
    if (!result.saved) {
      setFormError(result.message || 'Could not save your booking profile.');
      return;
    }
    setFormError('');
    setPageFeedback('Your client booking profile has been updated. Salon catalog services remain available for staff appointments.');
  };

  const addStylist = (event) => {
    event.preventDefault();
    const name = stylistDraft.name.trim();
    const role = stylistDraft.role.trim();
    const bio = stylistDraft.bio.trim();
    if (!name || !role || !bio) {
      setFormError('Add a name, role or specialty, and a short profile description.');
      return;
    }
    setStylists((currentStylists) => [{
      id: `preview-stylist-${Date.now()}`,
      name,
      role,
      bio,
    }, ...currentStylists]);
    setActiveEditor(null);
    setFormError('');
    setPageFeedback('Team profile added to this preview. No employee login was created.');
  };

  const addPromotion = (event) => {
    event.preventDefault();
    const title = offerDraft.title.trim();
    const discount = offerDraft.discount.trim();
    const service = offerDraft.service.trim();
    const description = offerDraft.description.trim();
    const redemptionInstructions = offerDraft.redemptionInstructions.trim();
    const durationMinutes = Number(offerDraft.durationMinutes);
    const hasStylist = !offerDraft.stylistId
      || stylists.some((stylist) => stylist.id === offerDraft.stylistId);

    if (!title || !discount || !service || !description || !redemptionInstructions) {
      setFormError('Complete the offer, service, description, and redemption instructions.');
      return;
    }
    if (offerDraft.expiresAt <= today) {
      setFormError('Choose an expiration date in the future.');
      return;
    }
    if (!Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 1440) {
      setFormError('Choose a service duration between 5 minutes and 24 hours.');
      return;
    }
    if (!hasStylist) {
      setFormError('Choose an active team member or make this offer available to any stylist.');
      return;
    }

    const promotion = {
      id: `preview-promotion-${Date.now()}`,
      title,
      discount,
      service,
      stylistId: offerDraft.stylistId,
      expiresAt: offerDraft.expiresAt,
      description,
      redemptionInstructions,
      durationMinutes,
    };
    setPromotions((currentPromotions) => [promotion, ...currentPromotions]);
    setSelectedPromotionId(promotion.id);
    setActiveEditor(null);
    setFormError('');
    setPageFeedback('Promotion added to this preview. It has not been published.');
  };

  const createCollaborationRequest = async (event) => {
    event.preventDefault();
    const recipient = collaborationWorkspace.directory.find(
      (member) => member.accountId === collaborationDraft.recipientAccountId
    );
    if (!recipient || !collaborationDraft.requesterServiceId) {
      setFormError('Choose an authorized salon partner and a priced salon catalog service.');
      return;
    }
    const result = await onCreateCollaborationRequest({
      ...collaborationDraft,
      title: collaborationDraft.title.trim(),
      desiredSpecialty: collaborationDraft.desiredSpecialty.trim(),
      description: collaborationDraft.description.trim(),
    });
    if (!result.created) {
      setFormError(result.message || 'Could not save this collaboration request.');
      return;
    }
    setActiveEditor(null);
    setFormError('');
    setPageFeedback(`Collaboration invitation sent to ${recipient.stylistName || recipient.displayName}.`);
    setCollaborationDraft(createCollaborationDraft());
  };

  const respondToCollaboration = async (request, response) => {
    const draft = collaborationResponseDrafts[request.id] || {};
    if (response === 'Accepted' && !draft.serviceId && !ownCollaborationServices.length) {
      setPageFeedback('Choose a priced salon catalog service before accepting.');
      return;
    }
    const result = await onRespondToCollaborationRequest(request.id, {
      response,
      recipientServiceId: draft.serviceId || ownCollaborationServices[0]?.id || '',
      visibility: draft.visibility || 'professional',
    });
    if (!result.updated) {
      setPageFeedback(result.message || 'Could not save this collaboration response.');
      return;
    }
    setPageFeedback(response === 'Accepted'
      ? 'Collaboration accepted. Both professionals were notified and the offer is now in Promotions.'
      : 'Collaboration invitation declined.');
  };

  const submitCollaborationBooking = async (event) => {
    event.preventDefault();
    if (isSubmittingCollaborationBooking) {
      return;
    }
    setIsSubmittingCollaborationBooking(true);
    let result;
    try {
      result = await onCreateCollaborationBookingRequest({
        ...collaborationBookingDraft,
        name: collaborationBookingDraft.name.trim(),
        email: collaborationBookingDraft.email.trim(),
        phone: collaborationBookingDraft.phone.trim(),
        note: collaborationBookingDraft.note.trim(),
      });
    } finally {
      setIsSubmittingCollaborationBooking(false);
    }
    if (!result.created) {
      setFormError(result.message || 'Could not save this collaboration booking request.');
      return;
    }
    setSelectedCollaborationBookingId('');
    setFormError('');
    setPageFeedback('Collaboration booking request saved. Both partners will review it before confirmation.');
    setCollaborationBookingDraft(createCollaborationBookingDraft());
  };

  const openBookingForm = () => {
    if (!selectedPromotion || !eligibleStylists.length) {
      return;
    }
    setSelectedServiceBookingEntry(null);
    setBookingDraft(createBookingDraft(
      selectedPromotion.stylistId || eligibleStylists[0].id
    ));
    setFormError('');
    setPageFeedback('');
    setActiveEditor(null);
    setIsBookingOpen(true);
  };

  const submitBookingRequest = async (event) => {
    event.preventDefault();
    if (bookingSubmissionInProgress.current) {
      return;
    }
    const catalogService = selectedServiceBookingEntry
      ? serviceCatalog.find((service) => service.id === selectedServiceBookingEntry.id)
      : null;
    const bookingProfile = selectedServiceBookingEntry
      ? serviceBookingProfiles.find((profile) => (
        profile.stylistId === selectedServiceBookingEntry.stylistId
        && profile.serviceIds.includes(selectedServiceBookingEntry.id)
      ))
      : null;
    const serviceOffering = catalogService && bookingProfile
      ? {
        ...catalogService,
        stylistId: bookingProfile.stylistId,
        stylistName: bookingProfile.stylistName,
      }
      : null;
    const bookingPromotion = selectedServiceBookingEntry ? null : selectedPromotion;
    if (!serviceOffering && !bookingPromotion) {
      setFormError('Choose an active salon service or promotion before requesting a booking.');
      return;
    }
    const stylist = serviceOffering
      ? stylists.find((item) => item.id === serviceOffering.stylistId)
        || (serviceOffering.stylistName
          ? { id: serviceOffering.stylistId, name: serviceOffering.stylistName }
          : null)
      : eligibleStylists.find((item) => item.id === bookingDraft.stylistId);
    const name = bookingDraft.name.trim();
    const email = bookingDraft.email.trim();
    const dateTime = new Date(`${bookingDraft.date}T${bookingDraft.time}:00`);
    if (!stylist || !name || !email || !Number.isFinite(dateTime.getTime())) {
      setFormError('Choose a stylist and complete your name, email, date, and preferred time.');
      return;
    }
    if (dateTime < new Date()) {
      setFormError('Choose a future date and time for your request.');
      return;
    }
    if (!serviceOffering && bookingEmailAlreadyUsed) {
      setFormError('This email has already redeemed this offer after a completed appointment.');
      return;
    }

    bookingSubmissionInProgress.current = true;
    setIsSubmittingBooking(true);
    let requestResult;
    try {
      requestResult = await onCreateBookingRequest({
        name,
        email,
        phone: bookingDraft.phone.trim(),
        date: bookingDraft.date,
        time: bookingDraft.time,
        serviceOfferingId: serviceOffering ? serviceOffering.id : undefined,
        service: serviceOffering ? serviceOffering.name : bookingPromotion.service,
        servicePrice: serviceOffering ? serviceOffering.price : undefined,
        durationMinutes: serviceOffering
          ? serviceOffering.durationMinutes
          : bookingPromotion.durationMinutes,
        stylistId: stylist.id,
        stylistName: stylist.name,
        promotionId: bookingPromotion ? bookingPromotion.id : null,
        promotionTitle: bookingPromotion ? bookingPromotion.title : 'Service menu booking',
        note: bookingDraft.note.trim(),
        serviceAddOnId: bookingDraft.serviceAddOnId,
        retailItems: selectedRetailItems,
      });
    } finally {
      bookingSubmissionInProgress.current = false;
      setIsSubmittingBooking(false);
    }
    if (!requestResult.created) {
      setFormError(requestResult.message);
      return;
    }
    setIsBookingOpen(false);
    setSelectedServiceBookingEntry(null);
    setFormError('');
    setPageFeedback(selectedServiceBookingEntry
      ? workspaceStorage.mode === 'forge'
        ? 'Service request saved to the salon workspace in Forge. Salon staff still need to confirm it.'
        : 'Service request saved in this browser only. It is not shared with the salon or public.'
      : selectedRetailItems.length
        ? 'Preview request sent. The salon will confirm it and hold your selected products for pickup; pay in person.'
        : 'Promotion request added to the preview only; it is not saved or published.');
  };

  const respondToRequest = async (request, response) => {
    const priceDraft = bookingPriceDrafts[request.id] || {
      mode: 'salon',
      customPrice: '',
      undetermined: false,
    };
    const result = await onRespondToBookingRequest(request.id, response, {
      appointmentPricing: response === 'Confirmed'
        ? {
          mode: priceDraft.mode,
          customPrice: priceDraft.mode === 'custom' && !priceDraft.undetermined
            ? Number(priceDraft.customPrice)
            : null,
          priceUndetermined: priceDraft.mode === 'custom' && priceDraft.undetermined,
        }
        : null,
    });
    if (!result.updated) {
      setPageFeedback(result.message || 'This request has already been handled or is no longer available.');
      return;
    }
    const isServiceBooking = Boolean(request.serviceOfferingId && !request.promotionId);
    setPageFeedback(response === 'Confirmed'
      ? isServiceBooking && workspaceStorage.mode === 'forge'
        ? 'Booking confirmed and saved to the appointment calendar and client list in Forge.'
        : isServiceBooking
          ? 'Booking confirmed and saved to this browser preview’s calendar and client list.'
          : request.retailItems && request.retailItems.length
            ? 'Preview booking confirmed. Products are reserved for pickup and payment in person.'
            : 'Request confirmed and added to the appointment calendar in this preview.'
      : isServiceBooking && workspaceStorage.mode === 'forge'
        ? 'Booking declined and saved to the salon workspace in Forge.'
        : isServiceBooking
          ? 'Booking declined and saved to this browser preview.'
          : 'Request declined in this preview. Any product reservations were released.');
  };

  return (
    <div className="page-wrap promotions-page">
      <header className="promotions-heading">
        <div>
          <div className="eyebrow">CLIENT GROWTH · SALON OFFERS</div>
          <h1>Give new guests a reason to find you.</h1>
          <p className="welcome-copy">
            Share what makes your salon special, introduce the people behind the chair,
            and invite clients to request a service.
          </p>
        </div>
        <div className="promotions-status-stack">
          <span className="promotions-preview-label">
            <span />
            {workspaceStorage.mode === 'forge'
              ? 'STANDARD OFFERS PREVIEW · COLLABORATIONS SAVED'
              : 'PREVIEW · NOT PUBLISHED'}
          </span>
          <span className={`promotions-storage-note is-${workspaceStorage.mode}`}>
            {serviceStorageMessage}
          </span>
        </div>
      </header>

      <div className="promotions-page-actions">
        <button type="button" className="promo-secondary-button" onClick={() => openEditor('salon')}>
          Edit salon profile
        </button>
        <button type="button" className="promo-secondary-button" onClick={() => openEditor('stylist')}>
          <span aria-hidden="true">+</span> Add team member
        </button>
        <button type="button" className="promo-primary-button" onClick={() => openEditor('promotion')}>
          <span aria-hidden="true">+</span> Create promotion
        </button>
        <button
          type="button"
          className="promo-primary-button"
          onClick={() => openEditor('collaboration')}
          disabled={!collaborationWorkspace.canCreateRequest}
          title={collaborationWorkspace.canCreateRequest
            ? 'Find a salon partner and send a collaboration invitation'
            : 'A linked stylist account is required to send collaboration invitations'}
        >
          <span aria-hidden="true">✦</span> Collaborate
        </button>
      </div>

      {pageFeedback && <p className="promo-feedback" role="status">{pageFeedback}</p>}

      <section className="promo-collaboration-section" aria-label="Collaborations">
        <div className="promo-section-heading">
          <div>
            <span className="eyebrow">SALON TEAM · PARTNER UP</span>
            <h2>Collaborate across specialties.</h2>
          </div>
          <span className="promo-collaboration-count">
            {collaborationWorkspace.offers.length} active
          </span>
        </div>
        <p className="promo-collaboration-intro">
          Invite another authorized stylist in this salon, combine salon catalog services, and create a
          bookable offer together. Invitations are limited to linked stylist accounts in this
          salon. Public client booking is a future feature; public offers are currently available
          to salon professionals in this workspace.
        </p>
        {collaborationWorkspace.error && (
          <p className="promo-form-error" role="alert">{collaborationWorkspace.error}</p>
        )}

        {activeEditor === 'collaboration' && (
          <form className="promo-form promo-collaboration-form" onSubmit={createCollaborationRequest}>
            <label>
              Collaborate with
              <select
                value={collaborationDraft.recipientAccountId}
                onChange={(event) => setCollaborationDraft({
                  ...collaborationDraft,
                  recipientAccountId: event.target.value,
                })}
                required
              >
                <option value="">Choose an authorized salon stylist</option>
                {collaborationWorkspace.directory.map((member) => (
                  <option value={member.accountId} key={member.accountId}>
                    {member.stylistName || member.displayName} · {member.displayName}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Your salon service
              <select
                value={collaborationDraft.requesterServiceId}
                onChange={(event) => setCollaborationDraft({
                  ...collaborationDraft,
                  requesterServiceId: event.target.value,
                })}
                required
              >
                <option value="">Choose a salon catalog service</option>
                {ownCollaborationServices.map((service) => (
                  <option value={service.id} key={service.id}>
                    {service.name} · ${service.price.toFixed(2)} · {service.durationMinutes} min
                  </option>
                ))}
              </select>
              {!ownCollaborationServices.length && (
                <span>Set a price and duration for a salon catalog service before using it.</span>
              )}
            </label>
            <label>
              Collaboration title
              <input
                type="text"
                maxLength="100"
                value={collaborationDraft.title}
                onChange={(event) => setCollaborationDraft({
                  ...collaborationDraft,
                  title: event.target.value,
                })}
                placeholder="e.g. Bridal hair + makeup"
                required
              />
            </label>
            <label>
              Partner specialty
              <input
                type="text"
                maxLength="100"
                value={collaborationDraft.desiredSpecialty}
                onChange={(event) => setCollaborationDraft({
                  ...collaborationDraft,
                  desiredSpecialty: event.target.value,
                })}
                placeholder="e.g. Makeup artist"
                required
              />
            </label>
            <label>
              Offer ends
              <input
                type="date"
                min={today}
                value={collaborationDraft.expiresAt}
                onChange={(event) => setCollaborationDraft({
                  ...collaborationDraft,
                  expiresAt: event.target.value,
                })}
                required
              />
            </label>
            <label className="promo-form-wide">
              Describe the collaboration
              <textarea
                maxLength="500"
                rows="3"
                value={collaborationDraft.description}
                onChange={(event) => setCollaborationDraft({
                  ...collaborationDraft,
                  description: event.target.value,
                })}
                placeholder="What will guests receive when they book these services together?"
                required
              />
            </label>
            {formError && <p className="promo-form-error" role="alert">{formError}</p>}
            <div className="promo-form-actions promo-form-wide">
              <button type="button" className="promo-secondary-button" onClick={closeEditor}>
                Cancel
              </button>
              <button
                type="submit"
                className="promo-primary-button"
                disabled={!collaborationWorkspace.directory.length || !ownCollaborationServices.length}
              >
                Send invitation
              </button>
            </div>
          </form>
        )}

        {incomingCollaborationRequests.map((request) => {
          const draft = collaborationResponseDrafts[request.id] || {};
          return (
            <article className="promo-collaboration-request" key={request.id}>
              <div>
                <span className="eyebrow">COLLABORATION INVITATION</span>
                <h3>{request.title}</h3>
                <p>{request.requesterName} invited you to partner on {request.requesterService.name}.</p>
                <p>{request.description}</p>
                <span className="promo-collaboration-specialty">
                  Looking for: {request.desiredSpecialty}
                </span>
              </div>
              <div className="promo-collaboration-response">
                <label>
                  Your salon service
                  <select
                    value={draft.serviceId || ownCollaborationServices[0]?.id || ''}
                    onChange={(event) => setCollaborationResponseDrafts((current) => ({
                      ...current,
                      [request.id]: { ...current[request.id], serviceId: event.target.value },
                    }))}
                    disabled={!ownCollaborationServices.length}
                  >
                    {ownCollaborationServices.map((service) => (
                      <option value={service.id} key={service.id}>
                        {service.name} · ${service.price.toFixed(2)} · {service.durationMinutes} min
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Offer audience
                  <select
                    value={draft.visibility || 'professional'}
                    onChange={(event) => setCollaborationResponseDrafts((current) => ({
                      ...current,
                      [request.id]: { ...current[request.id], visibility: event.target.value },
                    }))}
                  >
                    <option value="professional">Professional-only · Sasso Pro dashboards</option>
                    <option value="public">Public · client booking portal is a future feature</option>
                  </select>
                </label>
                <div className="promo-form-actions">
                  <button
                    type="button"
                    className="promo-secondary-button"
                    onClick={() => respondToCollaboration(request, 'Declined')}
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    className="promo-primary-button"
                    onClick={() => respondToCollaboration(request, 'Accepted')}
                    disabled={!ownCollaborationServices.length}
                  >
                    Accept &amp; create offer
                  </button>
                </div>
              </div>
            </article>
          );
        })}

        {outgoingCollaborationRequests.map((request) => (
          <p className="promo-collaboration-pending" key={request.id}>
            Waiting for {request.recipientName} to respond to <strong>{request.title}</strong>.
          </p>
        ))}

        {collaborationWorkspace.offers.length > 0 && (
          <div className="promo-collaboration-offers">
            {collaborationWorkspace.offers.map((offer) => {
              const isBooking = selectedCollaborationBookingId === offer.id;
              return (
                <article className="promo-collaboration-offer" key={offer.id}>
                  <div className="promo-collaboration-offer-copy">
                    <span className={`promo-collaboration-audience is-${offer.visibility}`}>
                      {offer.visibility === 'public' ? 'PUBLIC · CLIENT PORTAL FUTURE FEATURE' : 'PROFESSIONAL-ONLY'}
                    </span>
                    <h3>{offer.title}</h3>
                    <p>{offer.description}</p>
                    <div className="promo-collaboration-facts">
                      <span>{offer.service}</span>
                      <span>${offer.totalPrice.toFixed(2)} · {offer.durationMinutes} min</span>
                      <span>With {offer.participants.map((person) => person.name).join(' + ')}</span>
                      <span>Ends {formatDate(offer.expiresAt)}</span>
                    </div>
                  </div>
                  {!isBooking ? (
                    <button
                      type="button"
                      className="promo-primary-button"
                      onClick={() => {
                        setSelectedCollaborationBookingId(offer.id);
                        setCollaborationBookingDraft({
                          ...createCollaborationBookingDraft(),
                          collaborationId: offer.id,
                        });
                        setFormError('');
                      }}
                    >
                      Request a booking
                    </button>
                  ) : (
                    <form className="promo-form promo-collaboration-booking" onSubmit={submitCollaborationBooking}>
                      <h4>Request a time with both partners</h4>
                      <p className="promo-booking-disclaimer">
                        The request checks availability for both professionals and needs salon confirmation.
                      </p>
                      <div className="promo-booking-date-row">
                        <label>
                          Preferred date
                          <input
                            type="date"
                            min={today}
                            value={collaborationBookingDraft.date}
                            onChange={(event) => setCollaborationBookingDraft({
                              ...collaborationBookingDraft,
                              date: event.target.value,
                            })}
                            required
                          />
                        </label>
                        <label>
                          Preferred time
                          <input
                            type="time"
                            value={collaborationBookingDraft.time}
                            onChange={(event) => setCollaborationBookingDraft({
                              ...collaborationBookingDraft,
                              time: event.target.value,
                            })}
                            required
                          />
                        </label>
                      </div>
                      <label>
                        Your name
                        <input
                          type="text"
                          value={collaborationBookingDraft.name}
                          onChange={(event) => setCollaborationBookingDraft({
                            ...collaborationBookingDraft,
                            name: event.target.value,
                          })}
                          required
                        />
                      </label>
                      <label>
                        Email
                        <input
                          type="email"
                          value={collaborationBookingDraft.email}
                          onChange={(event) => setCollaborationBookingDraft({
                            ...collaborationBookingDraft,
                            email: event.target.value,
                          })}
                          required
                        />
                      </label>
                      <label>
                        Phone <span>(optional)</span>
                        <input
                          type="tel"
                          value={collaborationBookingDraft.phone}
                          onChange={(event) => setCollaborationBookingDraft({
                            ...collaborationBookingDraft,
                            phone: event.target.value,
                          })}
                        />
                      </label>
                      <label>
                        Note <span>(optional)</span>
                        <textarea
                          rows="2"
                          value={collaborationBookingDraft.note}
                          onChange={(event) => setCollaborationBookingDraft({
                            ...collaborationBookingDraft,
                            note: event.target.value,
                          })}
                        />
                      </label>
                      {formError && <p className="promo-form-error" role="alert">{formError}</p>}
                      <div className="promo-form-actions">
                        <button
                          type="button"
                          className="promo-secondary-button"
                          onClick={() => {
                            setSelectedCollaborationBookingId('');
                            setFormError('');
                          }}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="promo-primary-button"
                          disabled={isSubmittingCollaborationBooking}
                        >
                          Request both services
                        </button>
                      </div>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {!collaborationWorkspace.offers.length
          && !incomingCollaborationRequests.length
          && !outgoingCollaborationRequests.length
          && activeEditor !== 'collaboration' && (
            <p className="promo-empty-message">
              No active collaborations yet. Linked salon stylists can send invitations and build offers together.
            </p>
          )}
      </section>

      <section className="promo-business-grid" aria-label="Salon and team profiles">
        <article className="promo-salon-card">
          <div className="promo-section-heading">
            <div>
              <span className="eyebrow">SALON PROFILE</span>
              <h2>Tell guests who you are.</h2>
            </div>
            <span className="promo-salon-mark" aria-hidden="true">{getInitials(salon.name)}</span>
          </div>
          {activeEditor === 'salon' ? (
            <form className="promo-form" onSubmit={saveSalonProfile}>
              <label>
                Salon name
                <input
                  type="text"
                  value={salonDraft.name}
                  onChange={(event) => setSalonDraft({ ...salonDraft, name: event.target.value })}
                  required
                />
              </label>
              <label>
                Location
                <input
                  type="text"
                  value={salonDraft.location}
                  onChange={(event) => setSalonDraft({ ...salonDraft, location: event.target.value })}
                  placeholder="City, state, or ZIP"
                  required
                />
              </label>
              <label>
                About the salon
                <textarea
                  value={salonDraft.about}
                  onChange={(event) => setSalonDraft({ ...salonDraft, about: event.target.value })}
                  rows="3"
                  required
                />
              </label>
              {formError && <p className="promo-form-error" role="alert">{formError}</p>}
              <div className="promo-form-actions">
                <button type="button" className="promo-secondary-button" onClick={closeEditor}>Cancel</button>
                <button type="submit" className="promo-primary-button">Save profile</button>
              </div>
            </form>
          ) : (
            <div className="promo-salon-profile">
              <h3>{salon.name}</h3>
              <span className="promo-salon-location">{salon.location}</span>
              <p>{salon.about}</p>
              <span className="promo-profile-note">This salon profile is attached to each offer below.</span>
            </div>
          )}
          <section className="promo-service-menu" aria-label="Salon service menu">
            <div className="promo-service-menu-heading">
              <div>
                <span className="eyebrow">SERVICE MENU</span>
                <h3>Salon services</h3>
              </div>
              {canManageServiceMenu && (
                <button
                  type="button"
                  className="promo-secondary-button"
                  onClick={() => openServiceMenuEditor()}
                >
                  Manage services
                </button>
              )}
            </div>
            <p className="promo-service-menu-note">
              Every employee can use the shared salon catalog for staff appointments. Each stylist chooses which services appear for client self-booking.
            </p>
            {canManageServiceMenu && activeEditor === 'service-menu' && (
              <form className="promo-form promo-service-editor" onSubmit={saveSalonService}>
                <h4>{editingServiceId ? 'Edit catalog service' : 'Add salon service'}</h4>
                <label>
                  Service
                  <input
                    type="text"
                    value={serviceDraft.name}
                    onChange={(event) => setServiceDraft({ ...serviceDraft, name: event.target.value })}
                    placeholder="e.g. Partial Foil"
                    required
                  />
                </label>
                <label>
                  Salon price
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={serviceDraft.price}
                    onChange={(event) => setServiceDraft({ ...serviceDraft, price: event.target.value })}
                    placeholder="175.00"
                    required
                  />
                </label>
                <label>
                  Duration (minutes)
                  <input
                    type="number"
                    min="5"
                    max="1440"
                    step="5"
                    value={serviceDraft.durationMinutes}
                    onChange={(event) => setServiceDraft({
                      ...serviceDraft,
                      durationMinutes: event.target.value,
                    })}
                    required
                  />
                </label>
                {formError && <p className="promo-form-error" role="alert">{formError}</p>}
                <div className="promo-form-actions">
                  <button
                    type="button"
                    className="promo-secondary-button"
                    onClick={() => {
                      setActiveEditor(null);
                      setEditingServiceId('');
                      setFormError('');
                    }}
                  >
                    Done
                  </button>
                  <button type="submit" className="promo-primary-button">
                    {editingServiceId ? 'Save changes' : 'Add to menu'}
                  </button>
                </div>
              </form>
            )}
            <div className="promo-service-menu-list">
              {serviceCatalog.map((service) => {
                const bookingProfiles = serviceBookingProfiles.filter(
                  (profile) => profile.serviceIds.includes(service.id)
                );
                const serviceIsConfigured = Number.isFinite(service.price)
                  && Number.isInteger(service.durationMinutes)
                  && service.durationMinutes >= 5;
                return (
                  <article className="promo-service-menu-item" key={service.id}>
                    <div className="promo-service-menu-item-copy">
                      <strong>
                        {service.name}
                        {service.isPreset && <span className="promo-service-preset-badge">PREWRITTEN</span>}
                      </strong>
                      <span>
                        {!serviceIsConfigured
                          ? 'Set price and duration before booking'
                          : bookingProfiles.length
                            ? `Advertised by ${bookingProfiles.map((profile) => (
                              stylists.find((stylist) => stylist.id === profile.stylistId)?.name
                                || profile.stylistName
                            )).filter(Boolean).join(', ')}`
                            : 'Not currently advertised for client booking'}
                      </span>
                    </div>
                    <strong className="promo-service-menu-price">
                      {serviceIsConfigured
                        ? `$${service.price.toFixed(2)} · ${service.durationMinutes} min`
                        : 'Setup needed'}
                    </strong>
                    {serviceIsConfigured && bookingProfiles.map((profile) => (
                      <button
                        type="button"
                        className="promo-service-book-button"
                        key={`${service.id}-${profile.stylistId}`}
                        onClick={() => openServiceMenuBooking(service, {
                          stylistId: profile.stylistId,
                          stylistName: profile.stylistName,
                        })}
                      >
                        Book with {stylists.find(
                          (stylist) => stylist.id === profile.stylistId
                        )?.name || profile.stylistName}
                      </button>
                    ))}
                    {canManageServiceMenu && activeEditor === 'service-menu' && (
                      <div className="promo-service-admin-actions">
                        <button
                          type="button"
                          className="promo-link-button"
                          onClick={() => openServiceMenuEditor(service)}
                        >
                          Edit service
                        </button>
                        <button
                          type="button"
                          className="promo-link-button is-destructive"
                          onClick={() => removeSalonService(service.id)}
                        >
                          Delete from catalog
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
              {!serviceCatalog.length && (
                <p className="promo-empty-message">
                  No services listed yet. Add services to the shared salon catalog.
                </p>
              )}
            </div>
            {canEditBookingPreferences && (
              <form className="promo-form promo-booking-preferences" onSubmit={saveBookingPreferences}>
                <h4>Your client booking profile</h4>
                <p>
                  Choose which catalog services clients can request with you. This does not limit
                  the services you can select for staff-created appointments.
                </p>
                <div className="promo-booking-preference-list">
                  {serviceCatalog.map((service) => (
                    <label key={service.id}>
                      <input
                        type="checkbox"
                        checked={bookingPreferenceDraft.includes(service.id)}
                        onChange={(event) => setBookingPreferenceDraft((current) => (
                          event.target.checked
                            ? [...current, service.id]
                            : current.filter((serviceId) => serviceId !== service.id)
                        ))}
                      />
                      {service.name}
                    </label>
                  ))}
                  {!serviceCatalog.length && (
                    <span>Add services to the salon catalog before choosing profile services.</span>
                  )}
                </div>
                {formError && <p className="promo-form-error" role="alert">{formError}</p>}
                <button
                  type="submit"
                  className="promo-primary-button"
                  disabled={isSavingBookingPreferences || !serviceCatalog.length}
                >
                  {isSavingBookingPreferences ? 'Saving…' : 'Save booking profile'}
                </button>
              </form>
            )}
            {selectedServiceBookingEntry && (
              <form className="promo-form promo-service-booking-form" onSubmit={submitBookingRequest}>
                <div className="promo-booking-form-heading">
                  <span className="eyebrow">SERVICE BOOKING REQUEST</span>
                  <h4>{selectedServiceBookingEntry.name}</h4>
                </div>
                <div className="promo-service-booking-summary">
                  <span>
                    {stylists.find((item) => item.id === selectedServiceBookingEntry.stylistId)?.name
                      || selectedServiceBookingEntry.stylistName}
                  </span>
                  <strong>${selectedServiceBookingEntry.price.toFixed(2)}</strong>
                </div>
                <p className="promo-booking-disclaimer">
                  This is a request, not a confirmed appointment. The salon will review it before adding
                  the booking to the calendar.
                </p>
                <div className="promo-booking-date-row">
                  <label>
                    Preferred date
                    <input
                      type="date"
                      min={today}
                      value={bookingDraft.date}
                      onChange={(event) => setBookingDraft({ ...bookingDraft, date: event.target.value })}
                      required
                    />
                  </label>
                  <label>
                    Preferred time
                    <input
                      type="time"
                      value={bookingDraft.time}
                      onChange={(event) => setBookingDraft({ ...bookingDraft, time: event.target.value })}
                      required
                    />
                  </label>
                </div>
                <label>
                  Add-on service <span>(optional)</span>
                  <select
                    value={bookingDraft.serviceAddOnId}
                    onChange={(event) => setBookingDraft({
                      ...bookingDraft,
                      serviceAddOnId: event.target.value,
                    })}
                  >
                    <option value="">No add-on</option>
                    {sampleBookingAddOns.map((addOn) => (
                      <option value={addOn.id} key={addOn.id}>
                        {addOn.name} +${addOn.price.toFixed(2)}
                      </option>
                    ))}
                  </select>
                  {selectedServiceAddOn && (
                    <span>Additional service fee: +${selectedServiceAddOn.price.toFixed(2)}</span>
                  )}
                </label>
                <label>
                  Your name
                  <input
                    type="text"
                    autoComplete="name"
                    value={bookingDraft.name}
                    onChange={(event) => setBookingDraft({ ...bookingDraft, name: event.target.value })}
                    required
                  />
                </label>
                <label>
                  Email
                  <input
                    type="email"
                    autoComplete="email"
                    value={bookingDraft.email}
                    onChange={(event) => setBookingDraft({ ...bookingDraft, email: event.target.value })}
                    required
                  />
                </label>
                <label>
                  Phone <span>(optional)</span>
                  <input
                    type="tel"
                    autoComplete="tel"
                    value={bookingDraft.phone}
                    onChange={(event) => setBookingDraft({ ...bookingDraft, phone: event.target.value })}
                  />
                </label>
                <label>
                  Note for the salon <span>(optional)</span>
                  <textarea
                    value={bookingDraft.note}
                    onChange={(event) => setBookingDraft({ ...bookingDraft, note: event.target.value })}
                    rows="2"
                  />
                </label>
                {formError && <p className="promo-form-error" role="alert">{formError}</p>}
                <div className="promo-form-actions">
                  <button
                    type="button"
                    className="promo-secondary-button"
                    onClick={() => {
                      setSelectedServiceBookingEntry(null);
                      setFormError('');
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="promo-primary-button"
                    disabled={isSubmittingBooking}
                  >
                    Request this service
                  </button>
                </div>
              </form>
            )}
          </section>
        </article>

        <section className="promo-team-panel" aria-label="Salon team">
          <div className="promo-section-heading">
            <div>
              <span className="eyebrow">MEET THE TEAM</span>
              <h2>Real people, their own style.</h2>
            </div>
            <span className="promo-team-count">{stylists.length} profiles</span>
          </div>
          {activeEditor === 'stylist' && (
            <form className="promo-form promo-team-form" onSubmit={addStylist}>
              <label>
                Employee name
                <input
                  type="text"
                  value={stylistDraft.name}
                  onChange={(event) => setStylistDraft({ ...stylistDraft, name: event.target.value })}
                  placeholder="Name shown to clients"
                  required
                />
              </label>
              <label>
                Role or specialty
                <input
                  type="text"
                  value={stylistDraft.role}
                  onChange={(event) => setStylistDraft({ ...stylistDraft, role: event.target.value })}
                  placeholder="e.g. Colorist · dimensional blondes"
                  required
                />
              </label>
              <label>
                Short bio
                <textarea
                  value={stylistDraft.bio}
                  onChange={(event) => setStylistDraft({ ...stylistDraft, bio: event.target.value })}
                  rows="2"
                  placeholder="A little about their approach and experience"
                  required
                />
              </label>
              {formError && <p className="promo-form-error" role="alert">{formError}</p>}
              <div className="promo-form-actions">
                <button type="button" className="promo-secondary-button" onClick={closeEditor}>Cancel</button>
                <button type="submit" className="promo-primary-button">Add profile</button>
              </div>
            </form>
          )}
          <div className="promo-team-list">
            {stylists.map((stylist, index) => (
              <article className="promo-stylist-card" key={stylist.id}>
                <span className={`promo-stylist-avatar promo-avatar-${index % 3}`} aria-hidden="true">
                  {stylist.photoDataUrl
                    ? <img src={stylist.photoDataUrl} alt="" />
                    : getInitials(stylist.name)}
                </span>
                <div>
                  <h3>{stylist.name}</h3>
                  <span className="promo-stylist-role">{stylist.role}</span>
                  <p>{stylist.bio}</p>
                </div>
              </article>
            ))}
            {!stylists.length && (
              <p className="promo-empty-message">Add a team profile before offering stylist-specific bookings.</p>
            )}
          </div>
          <p className="promo-profile-note">Team profiles are linked to this salon. They are previews, not employee sign-in accounts.</p>
        </section>
      </section>

      <section className="promo-offers-section" aria-label="Salon promotions">
        <div className="promo-section-heading promo-offers-heading">
          <div>
            <span className="eyebrow">CURRENT OFFERS</span>
            <h2>Promotions from {salon.name}</h2>
          </div>
          <button type="button" className="promo-primary-button" onClick={() => openEditor('promotion')}>
            <span aria-hidden="true">+</span> Create promotion
          </button>
        </div>

        {activeEditor === 'promotion' && (
          <form className="promo-form promo-offer-form" onSubmit={addPromotion}>
            <label>
              Promotion title
              <input
                type="text"
                value={offerDraft.title}
                onChange={(event) => setOfferDraft({ ...offerDraft, title: event.target.value })}
                placeholder="e.g. 20% off blowouts"
                required
              />
            </label>
            <label>
              Offer shown to clients
              <input
                type="text"
                value={offerDraft.discount}
                onChange={(event) => setOfferDraft({ ...offerDraft, discount: event.target.value })}
                placeholder="e.g. 20% OFF or $15 off"
                required
              />
            </label>
            <label>
              Service
              <input
                type="text"
                value={offerDraft.service}
                onChange={(event) => setOfferDraft({ ...offerDraft, service: event.target.value })}
                placeholder="e.g. Blowout"
                required
              />
            </label>
            <label>
              Book with
              <select
                value={offerDraft.stylistId}
                onChange={(event) => setOfferDraft({ ...offerDraft, stylistId: event.target.value })}
              >
                <option value="">Any team member</option>
                {stylists.map((stylist) => (
                  <option value={stylist.id} key={stylist.id}>{stylist.name}</option>
                ))}
              </select>
            </label>
            <label>
              Offer expires
              <input
                type="date"
                min={today}
                value={offerDraft.expiresAt}
                onChange={(event) => setOfferDraft({ ...offerDraft, expiresAt: event.target.value })}
                required
              />
            </label>
            <label>
              Service duration
              <select
                value={offerDraft.durationMinutes}
                onChange={(event) => setOfferDraft({ ...offerDraft, durationMinutes: event.target.value })}
              >
                <option value="30">30 minutes</option>
                <option value="45">45 minutes</option>
                <option value="60">1 hour</option>
                <option value="90">1 hour 30 minutes</option>
                <option value="120">2 hours</option>
              </select>
            </label>
            <label className="promo-form-wide">
              Description
              <textarea
                value={offerDraft.description}
                onChange={(event) => setOfferDraft({ ...offerDraft, description: event.target.value })}
                rows="3"
                placeholder="What is included in the offer?"
                required
              />
            </label>
            <label className="promo-form-wide">
              Redemption instructions
              <textarea
                value={offerDraft.redemptionInstructions}
                onChange={(event) => setOfferDraft({ ...offerDraft, redemptionInstructions: event.target.value })}
                rows="2"
                placeholder="Tell guests how to use this offer"
                required
              />
            </label>
            {formError && <p className="promo-form-error" role="alert">{formError}</p>}
            <div className="promo-form-actions promo-form-wide">
              <button type="button" className="promo-secondary-button" onClick={closeEditor}>Cancel</button>
              <button type="submit" className="promo-primary-button">Add to preview</button>
            </div>
          </form>
        )}

        <div className="promo-location-filter">
          <label>
            Find offers by city or ZIP
            <input
              type="search"
              value={locationSearch}
              onChange={(event) => {
                setLocationSearch(event.target.value);
                setIsBookingOpen(false);
                setFormError('');
              }}
              placeholder="Enter a city or ZIP"
            />
          </label>
          <p>Matches the city or ZIP on the salon profile. This preview does not use GPS or calculate distance.</p>
        </div>

        {visiblePromotions.length ? (
          <div className="promo-offer-layout">
            <div className="promo-offer-list">
              {visiblePromotions.map((promotion) => {
                const linkedStylist = stylists.find((stylist) => stylist.id === promotion.stylistId);
                return (
                  <button
                    className={`promo-offer-card ${selectedPromotion && selectedPromotion.id === promotion.id ? 'is-selected' : ''}`}
                    type="button"
                    key={promotion.id}
                    onClick={() => {
                      setSelectedPromotionId(promotion.id);
                      setIsBookingOpen(false);
                      setFormError('');
                      setPageFeedback('');
                    }}
                    aria-pressed={selectedPromotion && selectedPromotion.id === promotion.id}
                  >
                    <span className="promo-offer-discount">{promotion.discount}</span>
                    <span className="promo-offer-copy">
                      <strong>{promotion.title}</strong>
                      <span>{promotion.service} · {linkedStylist ? linkedStylist.name : 'Choose your stylist'}</span>
                      <span>Ends {formatDate(promotion.expiresAt)}</span>
                    </span>
                    <span className="promo-offer-arrow" aria-hidden="true">↗</span>
                  </button>
                );
              })}
            </div>

            {selectedPromotion && (
              <aside className="promo-offer-detail" aria-label="Selected promotion">
                <span className="eyebrow">CLIENT OFFER PREVIEW</span>
                <div className="promo-detail-discount">{selectedPromotion.discount}</div>
                <h3>{selectedPromotion.title}</h3>
                <p>{selectedPromotion.description}</p>
                <div className="promo-detail-facts">
                  <span><strong>Salon</strong>{salon.name}</span>
                  <span><strong>Location</strong>{salon.location}</span>
                  <span><strong>Service</strong>{selectedPromotion.service}</span>
                  <span><strong>Offer ends</strong>{formatDate(selectedPromotion.expiresAt)}</span>
                </div>
                <div className="promo-redemption-note">
                  <strong>How to redeem</strong>
                  <p>{selectedPromotion.redemptionInstructions}</p>
                </div>
                <p className="promo-one-time-note">
                  One use per person, checked by email after the appointment is completed.
                </p>
                {eligibleStylists.length > 0 ? (
                  <div className="promo-linked-stylists">
                    <span className="detail-label">
                      {selectedPromotion.stylistId ? 'FEATURED STYLIST' : 'CHOOSE A STYLIST'}
                    </span>
                    {eligibleStylists.map((stylist) => (
                      <div className="promo-linked-stylist" key={stylist.id}>
                        <span className="promo-stylist-avatar">
                          {stylist.photoDataUrl
                            ? <img src={stylist.photoDataUrl} alt="" />
                            : getInitials(stylist.name)}
                        </span>
                        <div>
                          <strong>{stylist.name}</strong>
                          <span>{stylist.role}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="promo-empty-message">Add a team profile to take booking requests for this offer.</p>
                )}
                {!isBookingOpen ? (
                  <button
                    type="button"
                    className="promo-primary-button promo-request-button"
                    onClick={openBookingForm}
                    disabled={!eligibleStylists.length}
                  >
                    Request a booking
                  </button>
                ) : (
                  <form className="promo-form promo-booking-form" onSubmit={submitBookingRequest}>
                    <div className="promo-booking-form-heading">
                      <span className="eyebrow">BOOKING REQUEST</span>
                      <h4>Who would you like to see?</h4>
                    </div>
                    <div className="promo-booking-service">
                      <span className="detail-label">SELECTED SERVICE</span>
                      <strong>{selectedPromotion.service}</strong>
                    </div>
                    <p className="promo-booking-disclaimer">
                      Choose a preferred date and time. The requested time is checked against other
                      appointments and pending requests for this employee. Salon confirmation is
                      still required. Selected retail products are held too.
                    </p>
                    <label>
                      Stylist
                      <select
                        value={bookingDraft.stylistId}
                        onChange={(event) => setBookingDraft({ ...bookingDraft, stylistId: event.target.value })}
                        required
                      >
                        {eligibleStylists.map((stylist) => (
                          <option value={stylist.id} key={stylist.id}>{stylist.name}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Optional service add-on
                      <select
                        value={bookingDraft.serviceAddOnId}
                        onChange={(event) => setBookingDraft({
                          ...bookingDraft,
                          serviceAddOnId: event.target.value,
                        })}
                      >
                        <option value="">No add-on</option>
                        {sampleBookingAddOns.map((addOn) => (
                          <option value={addOn.id} key={addOn.id}>
                            {addOn.name} +${addOn.price.toFixed(2)}
                          </option>
                        ))}
                      </select>
                      <span>Added to the selected service; pay the add-on fee at your appointment.</span>
                    </label>
                    {selectedServiceAddOn && (
                      <div className="promo-booking-addon-summary">
                        <span>Service add-on</span>
                        <strong>+${selectedServiceAddOn.price.toFixed(2)}</strong>
                      </div>
                    )}
                    <div className="promo-booking-date-row">
                      <label>
                        Preferred date
                        <input
                          type="date"
                          min={today}
                          value={bookingDraft.date}
                          onChange={(event) => setBookingDraft({ ...bookingDraft, date: event.target.value })}
                          required
                        />
                      </label>
                      <label>
                        Preferred time
                        <input
                          type="time"
                          value={bookingDraft.time}
                          onChange={(event) => setBookingDraft({ ...bookingDraft, time: event.target.value })}
                          required
                        />
                      </label>
                    </div>
                    <label>
                      Your name
                      <input
                        type="text"
                        autoComplete="name"
                        value={bookingDraft.name}
                        onChange={(event) => setBookingDraft({ ...bookingDraft, name: event.target.value })}
                        required
                      />
                    </label>
                    <label>
                      Email
                      <input
                        type="email"
                        autoComplete="email"
                        value={bookingDraft.email}
                        onChange={(event) => setBookingDraft({ ...bookingDraft, email: event.target.value })}
                        required
                      />
                    </label>
                    {bookingEmailAlreadyUsed && (
                      <p className="promo-form-error" role="alert">
                        This email has already redeemed this offer after a completed appointment.
                      </p>
                    )}
                    <label>
                      Phone <span>(optional)</span>
                      <input
                        type="tel"
                        autoComplete="tel"
                        value={bookingDraft.phone}
                        onChange={(event) => setBookingDraft({ ...bookingDraft, phone: event.target.value })}
                      />
                    </label>
                    {availableRetailProducts.length > 0 && (
                      <fieldset className="promo-booking-retail">
                        <legend>Take-home products <span>(optional)</span></legend>
                        <p>
                          Reserve products for salon pickup and pay in person after confirmation.
                          Shipping is coming later.
                        </p>
                        <div className="promo-booking-retail-list">
                          {availableRetailProducts.map((product) => {
                            const inventoryItem = inventoryItems.find(
                              (item) => item.id === product.inventoryItemId
                            );
                            if (!inventoryItem) {
                              return null;
                            }
                            const availableQuantity = getAvailableRetailQuantity(
                              product.inventoryItemId
                            );
                            return (
                              <div className="promo-booking-retail-item" key={product.inventoryItemId}>
                                <div>
                                  <strong>
                                    {inventoryItem.brandLine ? `${inventoryItem.brandLine} · ` : ''}
                                    {inventoryItem.product}
                                  </strong>
                                  <span>${Number(product.price).toFixed(2)} each</span>
                                  {product.description && <small>{product.description}</small>}
                                  <small>
                                    {availableQuantity > 0
                                      ? `${availableQuantity} available`
                                      : 'Currently reserved or out of stock'}
                                  </small>
                                </div>
                                <label>
                                  Quantity
                                  <input
                                    type="number"
                                    min="0"
                                    max={availableQuantity}
                                    step="1"
                                    value={bookingDraft.retailQuantities[product.inventoryItemId] || '0'}
                                    disabled={availableQuantity === 0}
                                    onChange={(event) => setBookingDraft({
                                      ...bookingDraft,
                                      retailQuantities: {
                                        ...bookingDraft.retailQuantities,
                                        [product.inventoryItemId]: event.target.value,
                                      },
                                    })}
                                  />
                                </label>
                              </div>
                            );
                          })}
                        </div>
                        <div className="promo-booking-retail-total">
                          Estimated retail total due at pickup
                          <strong>${selectedRetailTotal.toFixed(2)}</strong>
                        </div>
                      </fieldset>
                    )}
                    <label>
                      Note for the salon <span>(optional)</span>
                      <textarea
                        value={bookingDraft.note}
                        onChange={(event) => setBookingDraft({ ...bookingDraft, note: event.target.value })}
                        rows="2"
                      />
                    </label>
                    {formError && <p className="promo-form-error" role="alert">{formError}</p>}
                    <div className="promo-form-actions">
                      <button
                        type="button"
                        className="promo-secondary-button"
                        onClick={() => {
                          setIsBookingOpen(false);
                          setFormError('');
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="promo-primary-button"
                        disabled={bookingEmailAlreadyUsed || isSubmittingBooking}
                      >
                        Send request
                      </button>
                    </div>
                  </form>
                )}
              </aside>
            )}
          </div>
        ) : (
          <div className="promo-empty-state">
            <h3>{activePromotions.length ? 'No offers match that location' : 'No active promotions'}</h3>
            <p>{activePromotions.length
              ? 'Try another city or ZIP, or update the salon location in its profile.'
              : 'Create an offer with an expiration date to share it in this salon preview.'}</p>
          </div>
        )}
      </section>

      <section className="promo-requests-section" aria-label="Promotion booking requests">
        <div className="promo-section-heading">
          <div>
            <span className="eyebrow">SALON INBOX</span>
            <h2>Booking requests</h2>
          </div>
          <span className="promo-request-count">{pendingRequests.length} awaiting confirmation</span>
        </div>
        <p className="promo-requests-note">
          Pending requests are checked against appointments for the same employee; declining
          releases the requested time and any product hold. Confirmed bookings appear on the
          calendar and reserve products until payment is recorded or the reservation is cancelled.
        </p>
        {pendingRequests.length ? (
          <div className="promo-request-list">
            {pendingRequests.map((request) => (
              <article className="promo-request-card" key={request.id}>
                <div className="promo-request-main">
                  <span className="promo-request-status">NEEDS CONFIRMATION</span>
                  <h3>{request.service} with {request.stylistName}</h3>
                  <p>
                    {request.promotionTitle === 'Service menu booking'
                      ? 'Service menu booking'
                      : request.promotionTitle}
                    {' · '}{formatDate(request.date)} at {request.time}
                  </p>
                  <div className="promo-request-contact">
                    <strong>{request.name}</strong>
                    <span>{request.email}</span>
                    {request.phone && <span>{request.phone}</span>}
                  </div>
                  {Number.isFinite(request.servicePrice) && (
                    <div className="promo-request-addon">
                      <span>Service price</span>
                      <strong>${request.servicePrice.toFixed(2)}</strong>
                    </div>
                  )}
                  {request.serviceAddOn && (
                    <div className="promo-request-addon">
                      <span>Service add-on · {request.serviceAddOn.name}</span>
                      <strong>+${request.serviceAddOn.price.toFixed(2)}</strong>
                    </div>
                  )}
                  {(request.retailItems || []).length > 0 && (
                    <div className="promo-request-retail">
                      <strong>Reserved for salon pickup · pay in person</strong>
                      <ul>
                        {request.retailItems.map((item) => (
                          <li key={item.inventoryItemId}>
                            <span>{item.productName} × {item.quantity}</span>
                            <span>${(item.unitPrice * item.quantity).toFixed(2)}</span>
                          </li>
                        ))}
                      </ul>
                      <span>
                        Total: ${(request.retailItems || []).reduce(
                          (total, item) => total + (item.unitPrice * item.quantity),
                          0
                        ).toFixed(2)}
                      </span>
                    </div>
                  )}
                  {request.note && <p className="promo-request-note">“{request.note}”</p>}
                </div>
                <div className="promo-request-actions">
                  <button
                    type="button"
                    className="promo-primary-button"
                    onClick={() => respondToRequest(request, 'Confirmed')}
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    className="promo-secondary-button"
                    onClick={() => respondToRequest(request, 'Declined')}
                  >
                    Decline
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="promo-empty-state promo-empty-requests">
            <h3>No booking requests yet</h3>
            <p>When someone requests an offer, you can review it here before adding it to the calendar.</p>
          </div>
        )}
        {recentRequests.length > 0 && (
          <div className="promo-recent-requests">
            <h3>Recently handled</h3>
            {recentRequests.slice(0, 5).map((request) => (
              <div className="promo-recent-request" key={request.id}>
                <span className={`promo-history-status ${request.status === 'Confirmed' ? 'is-confirmed' : 'is-declined'}`}>
                  {request.status}
                </span>
                <span>{request.name} · {request.service} with {request.stylistName}</span>
                <span>{formatDate(request.date)} at {request.time}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <p className="promotions-honesty-note">
        Sample salon and stylist profiles are fictional. Service-menu bookings are {
          workspaceStorage.mode === 'forge'
            ? 'saved in Forge for authorized salon accounts'
            : workspaceStorage.mode === 'browser-preview'
              ? 'saved only in this browser preview'
              : 'not saved while workspace storage is unavailable'
        }; profile edits, promotions, and retail reservations remain preview-only. Nothing is published
        or emailed. Employee sign-in accounts and live stylist availability are not connected yet.
      </p>
    </div>
  );
}

export default PromotionsPage;

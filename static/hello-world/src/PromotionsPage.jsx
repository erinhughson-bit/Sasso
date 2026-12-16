import React, { useEffect, useRef, useState } from 'react';
import './PromotionsPage.css';
import { sampleBookingAddOns } from '../../../shared/bookingAddOns';
import { isValidAppointmentDateTime } from '../../../shared/bookingSchedule';
import { saveSalonRecord } from './salonFeatureStore.js';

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

const getInitials = (name) => name
  .split(/\s+/)
  .slice(0, 2)
  .map((part) => part.charAt(0).toUpperCase())
  .join('');

const createOfferDraft = () => ({
  title: '',
  stylistId: '',
  description: '',
  promotionalPrice: '',
  startDate: '',
  endDate: '',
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
  onCreateAppointment,
}) {
  const [selectedPromotionId, setSelectedPromotionId] = useState(null);
  const [activeEditor, setActiveEditor] = useState(null);
  const [salonDraft, setSalonDraft] = useState(salon);
  const [serviceDraft, setServiceDraft] = useState(createServiceDraft);
  const [editingServiceId, setEditingServiceId] = useState('');
  const [bookingPreferenceDraft, setBookingPreferenceDraft] = useState([]);
  const [isSavingBookingPreferences, setIsSavingBookingPreferences] = useState(false);
  const [offerDraft, setOfferDraft] = useState(createOfferDraft);
  const [editingPromotionId, setEditingPromotionId] = useState('');
  const [isSavingPromotion, setIsSavingPromotion] = useState(false);
  const [appointmentDuration, setAppointmentDuration] = useState('60');
  const [bookingDraft, setBookingDraft] = useState(createBookingDraft(''));
  const [isBookingOpen, setIsBookingOpen] = useState(false);
  const [selectedServiceBookingEntry, setSelectedServiceBookingEntry] = useState(null);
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
  const collaborationSectionRef = useRef(null);

  const today = toDateInputValue(new Date());
  const activePromotions = promotions.filter((promotion) => promotion.active !== false
    && (!promotion.startDate || promotion.startDate <= today)
    && (!(promotion.endDate || promotion.expiresAt)
      || (promotion.endDate || promotion.expiresAt) >= today));
  const visiblePromotions = [...promotions].sort((a, b) => (
    Number(activePromotions.includes(b)) - Number(activePromotions.includes(a))
  ));
  const selectedPromotion = visiblePromotions.find(
    (promotion) => promotion.id === selectedPromotionId
  ) || visiblePromotions[0] || null;
  const eligibleStylists = selectedPromotion
    ? stylists.filter((stylist) => stylist.id === selectedPromotion.stylistId)
    : [];
  const canManagePromotions = workspaceStorage.mode === 'forge'
    && ['owner', 'manager'].includes(workspaceStorage.role);
  const selectedEndDate = selectedPromotion && (selectedPromotion.endDate || selectedPromotion.expiresAt);
  const canBookPromotion = workspaceStorage.mode === 'forge'
    && selectedPromotion && selectedPromotion.active !== false
    && (!selectedEndDate || selectedEndDate >= today)
    && eligibleStylists.length > 0
    && (['owner', 'manager'].includes(workspaceStorage.role)
      || (workspaceStorage.role === 'stylist' && currentStylistId === selectedPromotion.stylistId));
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
      ? 'Promotions and appointments save in Forge for authorized salon accounts.'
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

  useEffect(() => {
    if (activeEditor === 'collaboration' && collaborationSectionRef.current) {
      collaborationSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [activeEditor]);

  const openEditor = (editor) => {
    setActiveEditor(editor);
    setFormError('');
    setPageFeedback('');
    setIsBookingOpen(false);
    setSelectedServiceBookingEntry(null);
    if (editor === 'salon') {
      setSalonDraft({ ...salon });
    } else if (editor === 'promotion') {
      setOfferDraft(createOfferDraft());
      setEditingPromotionId('');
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

  const editPromotion = (promotion) => {
    setEditingPromotionId(promotion.id);
    setOfferDraft({
      title: promotion.title,
      stylistId: promotion.stylistId || '',
      description: promotion.description || '',
      promotionalPrice: promotion.promotionalPrice == null ? '' : String(promotion.promotionalPrice),
      startDate: promotion.startDate || '',
      endDate: promotion.endDate || promotion.expiresAt || '',
    });
    setActiveEditor('promotion');
    setIsBookingOpen(false);
    setFormError('');
    setPageFeedback('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const addPromotion = async (event) => {
    event.preventDefault();
    if (!canManagePromotions || isSavingPromotion) return;
    const title = offerDraft.title.trim();
    const description = offerDraft.description.trim();
    const price = offerDraft.promotionalPrice.trim() === ''
      ? null : Number(offerDraft.promotionalPrice);
    if (!title || title.length > 100 || !description) {
      setFormError('Enter a title of up to 100 characters and promotion details.');
      return;
    }
    if (!stylists.some((stylist) => stylist.id === offerDraft.stylistId)) {
      setFormError('Choose an existing stylist from the Salon Dashboard.');
      return;
    }
    if (price !== null && (!Number.isFinite(price) || price < 0 || price > 100000)) {
      setFormError('Enter a valid promotional price between 0 and 100000.');
      return;
    }
    if ((offerDraft.startDate && !isValidAppointmentDateTime(offerDraft.startDate, '00:00'))
      || (offerDraft.endDate && !isValidAppointmentDateTime(offerDraft.endDate, '00:00'))
      || (offerDraft.startDate && offerDraft.endDate && offerDraft.startDate > offerDraft.endDate)) {
      setFormError('Choose valid dates with the end date on or after the start date.');
      return;
    }

    const existing = promotions.find((promotion) => promotion.id === editingPromotionId);
    const promotion = {
      ...existing,
      id: existing ? existing.id : `promotion-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      title,
      stylistId: offerDraft.stylistId,
      description,
      promotionalPrice: price,
      startDate: offerDraft.startDate,
      endDate: offerDraft.endDate,
      expiresAt: offerDraft.endDate,
      active: existing ? existing.active !== false : true,
    };

    setIsSavingPromotion(true);
    try {
      const savedPromotion = await saveSalonRecord(
        'promotions',
        promotion,
        workspaceStorage?.mode
      );

      setPromotions((currentPromotions) => [
        savedPromotion,
        ...currentPromotions.filter((item) => item.id !== savedPromotion.id),
      ]);
      setSelectedPromotionId(savedPromotion.id);
      setActiveEditor(null);
      setFormError('');

      setPageFeedback('Promotion saved to the salon workspace.');
    } catch (saveError) {
      setFormError(
        saveError?.message || 'The promotion could not be saved. Please try again.'
      );
    } finally {
      setIsSavingPromotion(false);
    }
  };

  const deactivatePromotion = async (promotion) => {
    if (!canManagePromotions || isSavingPromotion) return;
    setIsSavingPromotion(true);
    try {
      const saved = await saveSalonRecord('promotions', { ...promotion, active: false }, 'forge');
      setPromotions((current) => current.map((item) => item.id === saved.id ? saved : item));
      setIsBookingOpen(false);
      setPageFeedback('Promotion deactivated.');
    } catch (error) {
      setPageFeedback(error?.message || 'The promotion could not be deactivated.');
    } finally {
      setIsSavingPromotion(false);
    }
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
    if (!canBookPromotion) {
      return;
    }
    setSelectedServiceBookingEntry(null);
    setBookingDraft(createBookingDraft(selectedPromotion.stylistId));
    setAppointmentDuration(String(selectedPromotion.durationMinutes || 60));
    setFormError('');
    setPageFeedback('');
    setActiveEditor(null);
    setIsBookingOpen(true);
  };

  const bookPromotion = async (event) => {
    event.preventDefault();
    if (bookingSubmissionInProgress.current) return;
    if (!eligibleStylists.length) {
      setFormError('The assigned stylist is no longer on the Salon Dashboard. Edit the promotion to choose an available stylist.');
      return;
    }
    if (!canBookPromotion) {
      setFormError('This promotion cannot be booked with the current account or dates.');
      return;
    }
    const duration = Number(appointmentDuration);
    const endDate = selectedPromotion.endDate || selectedPromotion.expiresAt;
    if (!Number.isInteger(duration) || duration < 5 || duration > 1440) {
      setFormError('Choose an appointment duration between 5 minutes and 24 hours.');
      return;
    }
    if (!isValidAppointmentDateTime(bookingDraft.date, bookingDraft.time)
      || (selectedPromotion.startDate && bookingDraft.date < selectedPromotion.startDate)
      || (endDate && bookingDraft.date > endDate)) {
      setFormError('Choose a valid date and time within the promotion dates.');
      return;
    }
    const price = selectedPromotion.promotionalPrice;
    if (price != null && (typeof price !== 'number' || !Number.isFinite(price)
      || price < 0 || price > 100000)) {
      setFormError('The promotional price is invalid. Ask a manager to edit this promotion.');
      return;
    }
    bookingSubmissionInProgress.current = true;
    setIsSubmittingBooking(true);
    try {
      const result = await onCreateAppointment({
        client: {
          name: bookingDraft.name.trim(),
          email: bookingDraft.email.trim(),
          phone: bookingDraft.phone.trim(),
        },
        date: bookingDraft.date,
        time: bookingDraft.time,
        stylistId: selectedPromotion.stylistId,
        stylistName: eligibleStylists[0].name,
        customService: {
          name: selectedPromotion.title,
          price: price == null ? 0 : price,
          durationMinutes: duration,
        },
        durationMinutes: duration,
        ...(price == null ? { appointmentPricingMode: 'custom', priceUndetermined: true } : {}),
      });
      if (!result.created) {
        setFormError(result.message || 'The appointment could not be saved.');
        return;
      }
      setIsBookingOpen(false);
      setFormError('');
      setPageFeedback('Promotion appointment saved to the salon calendar.');
    } finally {
      bookingSubmissionInProgress.current = false;
      setIsSubmittingBooking(false);
    }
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
          <h1>Manage salon promotions.</h1>
          <p className="welcome-copy">
            Create offers for your team and schedule promotion appointments in the salon calendar.
          </p>
        </div>
        <div className="promotions-status-stack">
          <span className="promotions-preview-label">
            <span />
            {workspaceStorage.mode === 'forge'
              ? 'SALON WORKSPACE · SAVED'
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
        <button type="button" className="promo-primary-button" onClick={() => openEditor('promotion')}
          disabled={!canManagePromotions}>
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

      {workspaceStorage.mode === 'forge' && !canManagePromotions && (
        <p>Only salon owners and managers can create or edit promotions.</p>
      )}
      {pageFeedback && <p className="promo-feedback" role="status">{pageFeedback}</p>}

      {activeEditor === 'promotion' && canManagePromotions && (
        <form className="promo-form promo-offer-form" onSubmit={addPromotion}>
          <h2 className="promo-form-wide">{editingPromotionId ? 'Edit promotion' : 'Create a promotion'}</h2>
          <label>
            Promotion title
            <input type="text" maxLength="100" value={offerDraft.title}
              onChange={(event) => setOfferDraft({ ...offerDraft, title: event.target.value })} required />
          </label>
          <label>
            Assigned stylist
            <select value={offerDraft.stylistId}
              onChange={(event) => setOfferDraft({ ...offerDraft, stylistId: event.target.value })} required>
              <option value="">Select a dashboard stylist</option>
              {stylists.map((stylist) => (
                <option key={stylist.id} value={stylist.id}>{stylist.name}</option>
              ))}
            </select>
          </label>
          {!stylists.length && (
            <p className="promo-form-error promo-form-wide">
              No stylists are available on the Salon Dashboard.
            </p>
          )}
          <label className="promo-form-wide">
            Promotion details
            <textarea rows="3" value={offerDraft.description}
              onChange={(event) => setOfferDraft({ ...offerDraft, description: event.target.value })} required />
          </label>
          <label>
            Promotional price (optional)
            <input type="number" min="0" max="100000" step="0.01" value={offerDraft.promotionalPrice}
              onChange={(event) => setOfferDraft({ ...offerDraft, promotionalPrice: event.target.value })} />
          </label>
          <label>
            Start date (optional)
            <input type="date" value={offerDraft.startDate}
              onChange={(event) => setOfferDraft({ ...offerDraft, startDate: event.target.value })} />
          </label>
          <label>
            End date (optional)
            <input type="date" value={offerDraft.endDate}
              onChange={(event) => setOfferDraft({ ...offerDraft, endDate: event.target.value })} />
          </label>
          {formError && <p className="promo-form-error promo-form-wide" role="alert">{formError}</p>}
          <div className="promo-form-actions promo-form-wide">
            <button type="button" className="promo-secondary-button" onClick={closeEditor}>Cancel</button>
            <button type="submit" className="promo-primary-button" disabled={isSavingPromotion || !stylists.length}>
              {isSavingPromotion ? 'Saving...' : 'Save promotion'}
            </button>
          </div>
        </form>
      )}

      <section className="promo-business-grid" aria-label="Salon information">
        <article className="promo-salon-card">
          <div className="promo-section-heading">
            <div>
              <span className="eyebrow">YOUR SALON</span>
              <h2>Salon Promotions</h2>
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
              <span className="promo-profile-note">Manage your salon's offers below.</span>
            </div>
          )}
        </article>
      </section>

      <section className="promo-offers-section" aria-label="Salon promotions">
        <div className="promo-section-heading promo-offers-heading">
          <div>
            <span className="eyebrow">CURRENT OFFERS</span>
            <h2>Promotions from {salon.name}</h2>
          </div>
          <button type="button" className="promo-primary-button" disabled={!canManagePromotions}
            onClick={() => { openEditor('promotion'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
            <span aria-hidden="true">+</span> Create promotion
          </button>
        </div>

        {visiblePromotions.length ? (
          <div className="promo-offer-layout">
            <div className="promo-offer-list">
              {visiblePromotions.map((promotion) => {
                const linkedStylist = stylists.find((stylist) => stylist.id === promotion.stylistId);
                return (
                  <button className={'promo-offer-card' + (selectedPromotion && selectedPromotion.id === promotion.id ? ' is-selected' : '')}
                    type="button" key={promotion.id} onClick={() => {
                      setSelectedPromotionId(promotion.id);
                      setIsBookingOpen(false);
                      setFormError('');
                      setPageFeedback('');
                    }} aria-pressed={selectedPromotion && selectedPromotion.id === promotion.id}>
                    <span className="promo-offer-copy">
                      <strong>{promotion.title}</strong>
                      {promotion.discount && <span className="promo-offer-amount">{promotion.discount}</span>}
                      {promotion.promotionalPrice != null && (
                        <span className="promo-offer-amount">Offer price: ${Number(promotion.promotionalPrice).toFixed(2)}</span>
                      )}
                      <span className="promo-offer-description">{promotion.description}</span>
                      <span>Stylist: {linkedStylist ? linkedStylist.name : 'Stylist no longer on Salon Dashboard'}</span>
                      <span>
                        {promotion.startDate ? formatDate(promotion.startDate) : 'No start date'}
                        {' - '}
                        {promotion.endDate || promotion.expiresAt
                          ? formatDate(promotion.endDate || promotion.expiresAt) : 'No end date'}
                      </span>
                      <span className="promo-offer-status">{promotion.active === false ? 'Deactivated' : activePromotions.includes(promotion) ? 'Active' : 'Outside promotion dates'}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            {selectedPromotion && (
              <aside className="promo-offer-detail" aria-label="Selected promotion">
                <span className="eyebrow">SALON PROMOTION</span>
                <h3>{selectedPromotion.title}</h3>
                <p>{selectedPromotion.description}</p>
                <div className="promo-detail-facts">
                  <span><strong>Stylist</strong>{eligibleStylists[0] ? eligibleStylists[0].name : 'Stylist no longer on Salon Dashboard'}</span>
                  {selectedPromotion.discount && (
                    <span><strong>Offer</strong>{selectedPromotion.discount}</span>
                  )}
                  {selectedPromotion.promotionalPrice != null && (
                    <span><strong>Offer price</strong>${Number(selectedPromotion.promotionalPrice).toFixed(2)}</span>
                  )}
                  <span><strong>Starts</strong>{selectedPromotion.startDate ? formatDate(selectedPromotion.startDate) : 'No start date'}</span>
                  <span><strong>Ends</strong>{selectedPromotion.endDate || selectedPromotion.expiresAt
                    ? formatDate(selectedPromotion.endDate || selectedPromotion.expiresAt) : 'No end date'}</span>
                </div>
                {canManagePromotions && (
                  <div className="promo-form-actions">
                    <button type="button" className="promo-secondary-button" onClick={() => editPromotion(selectedPromotion)} disabled={isSavingPromotion}>Edit promotion</button>
                    {selectedPromotion.active !== false && (
                      <button type="button" className="promo-secondary-button" onClick={() => deactivatePromotion(selectedPromotion)} disabled={isSavingPromotion}>Deactivate</button>
                    )}
                  </div>
                )}
                {!eligibleStylists.length && (
                  <p className="promo-form-error" role="alert">
                    The assigned stylist is no longer on the Salon Dashboard. Edit the promotion to choose an available stylist before booking.
                  </p>
                )}
                {!isBookingOpen ? (
                  <button type="button" className="promo-primary-button promo-request-button"
                    onClick={openBookingForm} disabled={!canBookPromotion}>
                    Book This Promotion
                  </button>
                ) : (
                  <form className="promo-form promo-booking-form" onSubmit={bookPromotion}>
                    <h4>Schedule {selectedPromotion.title}</h4>
                    <p><strong>Assigned stylist:</strong> {eligibleStylists[0] ? eligibleStylists[0].name : 'No longer available'}</p>
                    <p className="promo-booking-disclaimer">The appointment uses this promotion title, assigned stylist and promotional price. Enter the client and appointment details below.</p>
                    <label>Client name<input type="text" maxLength="100" value={bookingDraft.name} onChange={(event) => setBookingDraft({ ...bookingDraft, name: event.target.value })} required /></label>
                    <label>Client email<input type="email" maxLength="254" value={bookingDraft.email} onChange={(event) => setBookingDraft({ ...bookingDraft, email: event.target.value })} required /></label>
                    <label>Client phone (optional)<input type="tel" maxLength="50" value={bookingDraft.phone} onChange={(event) => setBookingDraft({ ...bookingDraft, phone: event.target.value })} /></label>
                    <label>Date<input type="date" value={bookingDraft.date} onChange={(event) => setBookingDraft({ ...bookingDraft, date: event.target.value })} required /></label>
                    <label>Time<input type="time" value={bookingDraft.time} onChange={(event) => setBookingDraft({ ...bookingDraft, time: event.target.value })} required /></label>
                    <label>Duration (minutes)<input type="number" min="5" max="1440" step="1" value={appointmentDuration} onChange={(event) => setAppointmentDuration(event.target.value)} required /></label>
                    {selectedPromotion.promotionalPrice == null && <p>Price will be marked undetermined on the appointment.</p>}
                    {formError && <p className="promo-form-error" role="alert">{formError}</p>}
                    <div className="promo-form-actions">
                      <button type="button" className="promo-secondary-button" onClick={() => { setIsBookingOpen(false); setFormError(''); }}>Cancel</button>
                      <button type="submit" className="promo-primary-button" disabled={isSubmittingBooking || !canBookPromotion}>Save appointment</button>
                    </div>
                  </form>
                )}
              </aside>
            )}
          </div>
        ) : (
          <div className="promo-empty-state">
            <h3>No saved promotions</h3>
            <p>An owner or manager can create a salon promotion.</p>
          </div>
        )}
      </section>

      <section className="promo-explore-section" aria-labelledby="promo-explore-heading">
        <span className="eyebrow">COMING SOON</span>
        <h2 id="promo-explore-heading">Explore Local Salon Promotions</h2>
        <p>Future feature: discover your salon's promotions alongside offers from other local salons.
          No local promotions are available here yet.</p>
      </section>

      <section className="promo-team-panel" aria-label="Salon team">
          <div className="promo-section-heading">
            <div>
              <span className="eyebrow">MEET THE TEAM</span>
              <h2>Real people, their own style.</h2>
            </div>
            <span className="promo-team-count">{stylists.length} stylists</span>
          </div>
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
                </div>
              </article>
            ))}
            {!stylists.length && (
              <p className="promo-empty-message">No Salon Dashboard stylists are available.</p>
            )}
          </div>
          <p className="promo-profile-note">Promotions use the stylists shown on the Salon Dashboard.</p>
        </section>

      <section className="promo-collaboration-section" aria-label="Collaborations" ref={collaborationSectionRef}>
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
                    {service.name} · {service.durationMinutes} min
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
                        {service.name} · {service.durationMinutes} min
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
        }; salon profile edits and retail reservations remain preview-only. Promotions are saved
        only in the connected salon workspace. Nothing is published or emailed.
      </p>
    </div>
  );
}

export default PromotionsPage;

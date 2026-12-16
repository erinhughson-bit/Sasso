import React, { useEffect, useState } from 'react';
import './CommunityPage.css';
import { saveSalonRecord } from './salonFeatureStore.js';

const opportunityCategories = ['Chair rental', 'Employment'];

const createSampleEvents = () => {
  const daysFromToday = (days) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    date.setHours(18, 30, 0, 0);
    return date;
  };

  return [
    {
      id: 'sample-event-1',
      title: 'Texture & Technique Workshop',
      category: 'Workshop',
      host: 'Sasso Community · Sample host',
      venue: 'The Studio Loft · Sample venue',
      daysAhead: 12,
      distanceMiles: 4,
      description: 'An evening of hands-on styling ideas, technique sharing, and conversation with local beauty professionals.',
      time: '6:30 PM–8:30 PM',
      price: 'Sample price: Free',
      additionalInfo: 'Includes guided technique demonstrations and open discussion. Bring a mannequin head if you would like to practice along.',
      mapX: 26,
      mapY: 28,
    },
    {
      id: 'sample-event-2',
      title: 'Independent Stylist Mixer',
      category: 'Networking',
      host: 'The Beauty Circle · Sample host',
      venue: 'Gather House · Sample venue',
      daysAhead: 38,
      distanceMiles: 9,
      description: 'Meet fellow independent stylists, exchange ideas, and build connections across the beauty industry.',
      time: '7:00 PM–9:00 PM',
      price: 'Sample price: Free',
      additionalInfo: 'A relaxed evening with introductions, small-group conversations, and time to meet local beauty professionals.',
      mapX: 70,
      mapY: 30,
    },
    {
      id: 'sample-event-3',
      title: 'Color Formulation Demo',
      category: 'Demonstration',
      host: 'Color Collective · Sample host',
      venue: 'The Workshop Room · Sample venue',
      daysAhead: 68,
      distanceMiles: 17,
      description: 'Watch a live color demonstration and join a discussion about consultation and formulation choices.',
      time: '10:00 AM–1:00 PM',
      price: 'Sample price: $25',
      additionalInfo: 'The educator walks through consultation, product selection, and a live demonstration, followed by audience questions.',
      mapX: 48,
      mapY: 61,
    },
    {
      id: 'sample-event-4',
      title: 'Small Salon Business Roundtable',
      category: 'Networking',
      host: 'Sasso Community · Sample host',
      venue: 'Common Ground Studio · Sample venue',
      daysAhead: 112,
      distanceMiles: 32,
      description: 'A peer-led conversation about running a sustainable salon business and supporting a growing team.',
      time: '6:00 PM–8:00 PM',
      price: 'Sample price: Free',
      additionalInfo: 'Bring one business question to discuss with other salon owners and independent beauty professionals.',
      mapX: 81,
      mapY: 70,
    },
    {
      id: 'sample-event-5',
      title: 'Creative Color Education Day',
      category: 'Class',
      host: 'Color Collective · Sample host',
      venue: 'The Learning Studio · Sample venue',
      daysAhead: 158,
      distanceMiles: 48,
      description: 'A full-day learning opportunity with technique sessions, educator Q&A, and time to connect.',
      time: '9:00 AM–4:00 PM',
      price: 'Sample price: $75',
      additionalInfo: 'A full day of education with breaks, multiple technique sessions, and a closing educator Q&A.',
      mapX: 18,
      mapY: 74,
    },
    {
      id: 'sample-opportunity-1',
      title: 'Stylist wanted · Part-time',
      category: 'Employment',
      host: 'Rose & Root Studio · Sample host',
      venue: 'Portland, OR · Sample location',
      daysAhead: 8,
      distanceMiles: 6,
      description: 'Seeking a part-time stylist who enjoys collaborative, guest-focused work in a welcoming neighborhood salon.',
      price: '$28–$36/hour plus tips',
      additionalInfo: 'Current Oregon cosmetology license required. Schedule includes two weekdays and Saturdays.',
      employmentType: 'Part-time',
      contactEmail: 'sample-jobs@example.test',
      mapX: 59,
      mapY: 42,
      isOpportunity: true,
    },
    {
      id: 'sample-opportunity-2',
      title: 'Styling chair available',
      category: 'Chair rental',
      host: 'Juniper House Salon · Sample host',
      venue: 'Portland, OR · Sample location',
      daysAhead: 16,
      distanceMiles: 8,
      description: 'Bright, furnished chair available in a small independent salon with a shared color bar and guest lounge.',
      price: '$275/week',
      additionalInfo: 'Utilities and towel service included. Flexible start date; meet-and-greet required.',
      rentalPeriod: 'Weekly',
      contactEmail: 'sample-rentals@example.test',
      mapX: 38,
      mapY: 53,
      isOpportunity: true,
    },
  ].map((event) => ({
    ...event,
    date: daysFromToday(event.daysAhead),
  }));
};

const formatEventDate = (date) => date.toLocaleDateString(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const toDateInputValue = (date) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, '0'),
  String(date.getDate()).padStart(2, '0'),
].join('-');

const getMaxEventDateValue = () => {
  const maximumDate = new Date();
  maximumDate.setFullYear(maximumDate.getFullYear() + 1);
  return toDateInputValue(maximumDate);
};

const createEventDraft = () => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return {
    title: '',
    category: 'Workshop',
    host: '',
    venue: '',
    date: toDateInputValue(tomorrow),
    time: '18:30',
    distanceMiles: '5',
    price: 'Free',
    description: '',
    additionalInfo: '',
    employmentType: 'Full-time',
    rentalPeriod: 'Weekly',
    contactEmail: '',
  };
};

function CommunityPage({
  onEventSignup,
  communityEvents = [],
  setCommunityEvents,
  workspaceStorage,
}) {
  const [events, setEvents] = useState(createSampleEvents);

  useEffect(() => {
    const restoredEvents = (Array.isArray(communityEvents) ? communityEvents : [])
      .map((event) => ({
        ...event,
        date: event.date instanceof Date ? event.date : new Date(event.date),
      }))
      .filter((event) => Number.isFinite(event.date.getTime()));

    if (!restoredEvents.length) return;

    setEvents((currentEvents) => {
      const restoredIds = new Set(restoredEvents.map((event) => event.id));
      return [
        ...restoredEvents,
        ...currentEvents.filter((event) => !restoredIds.has(event.id)),
      ];
    });
  }, [communityEvents]);
  const [location, setLocation] = useState('');
  const [radiusMiles, setRadiusMiles] = useState('25');
  const [monthsAhead, setMonthsAhead] = useState('6');
  const [category, setCategory] = useState('All listing types');
  const [view, setView] = useState('list');
  const [selectedEventId, setSelectedEventId] = useState('sample-event-1');
  const [signupEventId, setSignupEventId] = useState(null);
  const [attendeeCount, setAttendeeCount] = useState('1');
  const [signupAttendees, setSignupAttendees] = useState([{ name: '', email: '' }]);
  const [previewSignupCounts, setPreviewSignupCounts] = useState({});
  const [isAddingEvent, setIsAddingEvent] = useState(false);
  const [eventDraft, setEventDraft] = useState(createEventDraft);
  const [eventFormError, setEventFormError] = useState('');
  const [eventFormFeedback, setEventFormFeedback] = useState('');

  const horizonEnd = new Date();
  horizonEnd.setMonth(horizonEnd.getMonth() + Number(monthsAhead));
  const visibleEvents = events
    .filter((event) => event.date <= horizonEnd)
    .filter((event) => event.distanceMiles <= Number(radiusMiles))
    .filter((event) => category === 'All listing types' || event.category === category)
    .sort((left, right) => left.date - right.date);
  const selectedEvent = visibleEvents.find((event) => event.id === selectedEventId)
    || visibleEvents[0]
    || null;

  const closeSignup = () => {
    setSignupEventId(null);
    setAttendeeCount('1');
    setSignupAttendees([{ name: '', email: '' }]);
  };

  const openSignup = (eventId) => {
    setAttendeeCount('1');
    setSignupAttendees([{ name: '', email: '' }]);
    setSignupEventId(eventId);
  };

  const submitSignup = (submitEvent, eventId) => {
    submitEvent.preventDefault();
    const event = events.find((item) => item.id === eventId);
    if (event) {
      onEventSignup({
        eventTitle: event.title,
        attendeeNames: signupAttendees.map((attendee) => attendee.name.trim()),
      });
    }
    setPreviewSignupCounts((currentCounts) => ({
      ...currentCounts,
      [eventId]: (currentCounts[eventId] || 0) + signupAttendees.length,
    }));
    closeSignup();
  };

  const changeAttendeeCount = (value) => {
    const count = Number(value);
    setAttendeeCount(value);
    setSignupAttendees((currentAttendees) => Array.from(
      { length: count },
      (_, index) => currentAttendees[index] || { name: '', email: '' }
    ));
  };

  const updateSignupAttendee = (index, field, value) => {
    setSignupAttendees((currentAttendees) => currentAttendees.map((attendee, attendeeIndex) => (
      attendeeIndex === index
        ? { ...attendee, [field]: value }
        : attendee
    )));
  };

  const updateEventDraft = (field, value) => {
    setEventDraft((currentDraft) => ({ ...currentDraft, [field]: value }));
  };

  const openAddEvent = () => {
    setEventDraft(createEventDraft());
    setEventFormError('');
    setEventFormFeedback('');
    closeSignup();
    setIsAddingEvent(true);
  };

  const closeAddEvent = () => {
    setIsAddingEvent(false);
    setEventFormError('');
  };

  const addEvent = async (submitEvent) => {
    submitEvent.preventDefault();
    if (!['forge', 'browser-preview'].includes(workspaceStorage?.mode)) {
      setEventFormError(workspaceStorage?.error || 'Salon workspace saving is unavailable.');
      return;
    }
    const isOpportunity = opportunityCategories.includes(eventDraft.category);
    const title = eventDraft.title.trim();
    const host = eventDraft.host.trim();
    const venue = eventDraft.venue.trim();
    const description = eventDraft.description.trim();
    const distanceMiles = Number(eventDraft.distanceMiles);
    const eventDate = new Date(`${eventDraft.date}T${eventDraft.time}:00`);
    const listingDate = new Date(`${eventDraft.date}T12:00:00`);
    const contactEmail = eventDraft.contactEmail.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const maximumDate = new Date();
    maximumDate.setFullYear(maximumDate.getFullYear() + 1);
    maximumDate.setHours(23, 59, 59, 999);

    if (!title || !host || !venue || !description
      || !Number.isFinite((isOpportunity ? listingDate : eventDate).getTime())) {
      setEventFormError(isOpportunity
        ? 'Complete the listing title, salon or host, location, and description.'
        : 'Complete the event title, host, venue, date, time, and description.');
      return;
    }
    if ((!isOpportunity && eventDate < now) || (isOpportunity && listingDate < startOfToday)) {
      setEventFormError(isOpportunity
        ? 'Choose today or a future availability / start date.'
        : 'Choose a future date and time for your event.');
      return;
    }
    if ((isOpportunity ? listingDate : eventDate) > maximumDate) {
      setEventFormError('This preview supports dates within the next 12 months.');
      return;
    }
    if (!Number.isFinite(distanceMiles) || distanceMiles < 0 || distanceMiles > 100) {
      setEventFormError('Enter an approximate distance between 0 and 100 miles.');
      return;
    }
    if (isOpportunity && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      setEventFormError('Enter a valid contact email for this opportunity.');
      return;
    }
    if (isOpportunity && !eventDraft.price.trim()) {
      setEventFormError('Add the pay range or chair rental rate.');
      return;
    }

    const eventNumber = events.length;
    const newEvent = {
      id: `community-event-${Date.now()}`,
      title,
      category: eventDraft.category,
      host,
      venue,
      date: isOpportunity ? listingDate : eventDate,
      time: isOpportunity
        ? ''
        : eventDate.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
      distanceMiles,
      price: eventDraft.price.trim() || 'Not specified',
      description,
      additionalInfo: eventDraft.additionalInfo.trim() || 'No additional information provided.',
      isOpportunity,
      employmentType: isOpportunity && eventDraft.category === 'Employment'
        ? eventDraft.employmentType
        : '',
      rentalPeriod: isOpportunity && eventDraft.category === 'Chair rental'
        ? eventDraft.rentalPeriod
        : '',
      contactEmail: isOpportunity ? contactEmail : '',
      mapX: 15 + ((eventNumber * 31) % 70),
      mapY: 16 + ((eventNumber * 43) % 68),
      isUserCreated: true,
    };

    let savedEvent;

    try {
      savedEvent = await saveSalonRecord(
        'communityEvents',
        {
          ...newEvent,
          date: newEvent.date.toISOString(),
        },
        workspaceStorage?.mode
      );
    } catch (saveError) {
      setEventFormError(
        saveError?.message || 'The event could not be saved. Please try again.'
      );
      return;
    }

    const displayEvent = {
      ...savedEvent,
      date: new Date(savedEvent.date),
    };

    setCommunityEvents((currentEvents) => [
      savedEvent,
      ...currentEvents.filter((item) => item.id !== savedEvent.id),
    ]);
    setEvents((currentEvents) => [
      displayEvent,
      ...currentEvents.filter((item) => item.id !== displayEvent.id),
    ]);

    setSelectedEventId(displayEvent.id);
    setCategory('All listing types');
    setMonthsAhead('12');
    const radiusOptions = [5, 10, 25, 50, 100];
    const nextRadius = radiusOptions.find((radius) => radius >= Math.max(Number(radiusMiles), distanceMiles));
    setRadiusMiles(String(nextRadius || 100));
    setView('list');
    setIsAddingEvent(false);
    setEventFormError('');
    setEventFormFeedback(
      workspaceStorage?.mode === 'forge'
        ? (isOpportunity
          ? 'Opportunity saved to the salon workspace.'
          : 'Event saved to the salon workspace.')
        : (isOpportunity
          ? 'Opportunity added to this local preview only. Connect the salon workspace to save it permanently.'
          : 'Event added to this local preview only. Connect the salon workspace to save it permanently.')
    );
    closeSignup();
  };

  const renderEventDetails = (event) => (
    <aside className="community-event-detail" aria-label="Selected event details">
      {event ? (
        <>
          <div className="community-detail-date">
            <span>{event.date.toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}</span>
            <strong>{event.date.getDate()}</strong>
          </div>
          <div className="community-detail-copy">
            <span className="community-category">
              {event.isUserCreated ? `Your preview ${event.isOpportunity ? 'listing' : 'event'} · ` : ''}
              {event.category}
            </span>
            <h3>{event.title}</h3>
            <p>{event.description}</p>
            <div className="community-event-facts">
              {event.isOpportunity ? (
                <span>Available from {formatEventDate(event.date)}</span>
              ) : (
                <span>{formatEventDate(event.date)} · {event.time}</span>
              )}
              <span>{event.venue}</span>
              <span>{event.distanceMiles} sample miles from the search area</span>
              <span>{event.host}</span>
              {event.isOpportunity && event.employmentType && (
                <span>Position: {event.employmentType}</span>
              )}
              {event.isOpportunity && event.rentalPeriod && (
                <span>Rental term: {event.rentalPeriod}</span>
              )}
              <span>{event.isOpportunity ? 'Pay / rate' : 'Admission'}: {event.price}</span>
              {event.isOpportunity && event.contactEmail && (
                <span>
                  Contact:{' '}
                  <a
                    className="community-contact-link"
                    href={`mailto:${event.contactEmail}?subject=${encodeURIComponent(`Sasso ${event.category.toLowerCase()} inquiry: ${event.title}`)}`}
                  >
                    {event.contactEmail}
                  </a>
                </span>
              )}
            </div>
            <p className="community-detail-info">{event.additionalInfo}</p>
            {!event.isOpportunity && previewSignupCounts[event.id] ? (
              <p className="community-signup-confirmation" role="status">
                Preview sign-up for {previewSignupCounts[event.id]} {previewSignupCounts[event.id] === 1 ? 'person' : 'people'} completed. A notification was added; confirmation emails were not sent.
              </p>
            ) : !event.isOpportunity && signupEventId === event.id ? (
              <form className="community-signup-form" onSubmit={(submitEvent) => submitSignup(submitEvent, event.id)}>
                <div>
                  <span className="eyebrow">EVENT REGISTRATION</span>
                  <h4>Sign up for this event</h4>
                </div>
                <p>Choose up to 3 attendees and enter each person’s email. Attendee names update a preview notification; no email is saved or sent.</p>
                <label className="community-attendee-count">
                  Number attending
                  <select
                    value={attendeeCount}
                    onChange={(inputEvent) => changeAttendeeCount(inputEvent.target.value)}
                  >
                    <option value="1">1 person</option>
                    <option value="2">2 people</option>
                    <option value="3">3 people</option>
                  </select>
                </label>
                {signupAttendees.map((attendee, index) => (
                  <fieldset className="community-attendee-fields" key={index}>
                    <legend>{index === 0 ? 'Your information' : `Attendee ${index + 1}`}</legend>
                    <label>
                      Name
                      <input
                        type="text"
                        autoComplete={index === 0 ? 'name' : 'off'}
                        value={attendee.name}
                        onChange={(inputEvent) => updateSignupAttendee(index, 'name', inputEvent.target.value)}
                        required
                      />
                    </label>
                    <label>
                      Email for confirmation
                      <input
                        type="email"
                        autoComplete={index === 0 ? 'email' : 'off'}
                        value={attendee.email}
                        onChange={(inputEvent) => updateSignupAttendee(index, 'email', inputEvent.target.value)}
                        required
                      />
                    </label>
                  </fieldset>
                ))}
                <div className="community-signup-actions">
                  <button type="button" className="community-signup-cancel" onClick={closeSignup}>Cancel</button>
                  <button type="submit" className="community-signup-submit">Complete preview sign-up</button>
                </div>
              </form>
            ) : !event.isOpportunity ? (
              <button
                type="button"
                className="community-signup-open"
                onClick={() => openSignup(event.id)}
              >
                Sign up for this event
              </button>
            ) : (
              <p className="community-opportunity-contact-note">
                Use the contact email above to ask about this preview listing. Sasso does not send
                applications or messages.
              </p>
            )}
          </div>
        </>
      ) : (
        <div className="community-no-selection">
          <h3>No events match those filters</h3>
          <p>Try a wider radius, a longer date range, or another event type.</p>
        </div>
      )}
    </aside>
  );

  return (
    <div className="page-wrap community-page">
      <header className="community-heading">
        <div>
          <div className="eyebrow">COMMUNITY EVENTS & OPPORTUNITIES</div>
          <h1>Find your people nearby.</h1>
          <p className="welcome-copy">
            Explore classes, demonstrations, salon jobs, chair rentals, and local gatherings.
          </p>
        </div>
        <div className="community-heading-actions">
          <span className="community-sample-label"><span /> PREVIEW LISTINGS · NOT PUBLISHED</span>
          <button
            type="button"
            className="community-add-event-button"
            onClick={openAddEvent}
            aria-expanded={isAddingEvent}
            aria-controls={isAddingEvent ? 'community-add-event-form' : undefined}
          >
            <span aria-hidden="true">+</span> Add event or opportunity
          </button>
        </div>
      </header>

      {isAddingEvent && (
        <section
          className="community-add-event-panel"
          id="community-add-event-form"
          aria-labelledby="community-add-event-title"
        >
          <div className="community-add-event-heading">
            <div>
              <span className="eyebrow">COMMUNITY POST</span>
              <h2 id="community-add-event-title">Add an event or opportunity</h2>
            </div>
            <button type="button" className="community-close-event-form" onClick={closeAddEvent} aria-label="Close event form">
              ×
            </button>
          </div>
          <form className="community-event-form" onSubmit={addEvent}>
            <label>
              {opportunityCategories.includes(eventDraft.category) ? 'Listing title' : 'Event title'}
              <input
                type="text"
                value={eventDraft.title}
                onChange={(inputEvent) => updateEventDraft('title', inputEvent.target.value)}
                placeholder={eventDraft.category === 'Employment'
                  ? 'e.g. Part-time stylist wanted'
                  : eventDraft.category === 'Chair rental'
                    ? 'e.g. Styling chair available'
                    : 'e.g. Color education workshop'}
                required
              />
            </label>
            <label>
              Listing type
              <select
                value={eventDraft.category}
                onChange={(inputEvent) => updateEventDraft('category', inputEvent.target.value)}
              >
                <option>Class</option>
                <option>Demonstration</option>
                <option>Networking</option>
                <option>Workshop</option>
                <option>Chair rental</option>
                <option>Employment</option>
              </select>
            </label>
            <label>
              {opportunityCategories.includes(eventDraft.category) ? 'Salon / poster' : 'Host / organizer'}
              <input
                type="text"
                value={eventDraft.host}
                onChange={(inputEvent) => updateEventDraft('host', inputEvent.target.value)}
                placeholder="Your name or organization"
                required
              />
            </label>
            <label>
              {opportunityCategories.includes(eventDraft.category) ? 'Salon location / city' : 'Venue / city'}
              <input
                type="text"
                value={eventDraft.venue}
                onChange={(inputEvent) => updateEventDraft('venue', inputEvent.target.value)}
                placeholder="Salon or venue and city"
                required
              />
            </label>
            <label>
              {opportunityCategories.includes(eventDraft.category)
                ? 'Available / start date'
                : 'Date'}
              <input
                type="date"
                min={toDateInputValue(new Date())}
                max={getMaxEventDateValue()}
                value={eventDraft.date}
                onChange={(inputEvent) => updateEventDraft('date', inputEvent.target.value)}
                required
              />
            </label>
            {!opportunityCategories.includes(eventDraft.category) && (
              <>
                <label>
                  Start time
                  <input
                    type="time"
                    value={eventDraft.time}
                    onChange={(inputEvent) => updateEventDraft('time', inputEvent.target.value)}
                    required
                  />
                </label>
              </>
            )}
            {eventDraft.category === 'Employment' && (
              <label>
                Position type
                <select
                  value={eventDraft.employmentType}
                  onChange={(inputEvent) => updateEventDraft('employmentType', inputEvent.target.value)}
                >
                  <option>Full-time</option>
                  <option>Part-time</option>
                  <option>Contract</option>
                  <option>Apprenticeship</option>
                  <option>Temporary</option>
                </select>
              </label>
            )}
            {eventDraft.category === 'Chair rental' && (
              <label>
                Rental term
                <select
                  value={eventDraft.rentalPeriod}
                  onChange={(inputEvent) => updateEventDraft('rentalPeriod', inputEvent.target.value)}
                >
                  <option>Daily</option>
                  <option>Weekly</option>
                  <option>Monthly</option>
                </select>
              </label>
            )}
            <label>
              Approx. miles from search area
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={eventDraft.distanceMiles}
                onChange={(inputEvent) => updateEventDraft('distanceMiles', inputEvent.target.value)}
                required
              />
            </label>
            <label>
              {eventDraft.category === 'Employment'
                ? 'Pay range / compensation'
                : eventDraft.category === 'Chair rental'
                  ? 'Chair rental rate'
                  : 'Admission / cost'}
              <input
                type="text"
                value={eventDraft.price}
                onChange={(inputEvent) => updateEventDraft('price', inputEvent.target.value)}
                placeholder={eventDraft.category === 'Employment'
                  ? 'e.g. $25–$35/hour or competitive'
                  : eventDraft.category === 'Chair rental'
                    ? 'e.g. $250/week'
                    : 'e.g. Free or $25'}
                required={opportunityCategories.includes(eventDraft.category)}
              />
            </label>
            {opportunityCategories.includes(eventDraft.category) && (
              <label>
                Contact email
                <input
                  type="email"
                  value={eventDraft.contactEmail}
                  onChange={(inputEvent) => updateEventDraft('contactEmail', inputEvent.target.value)}
                  placeholder="name@salon.com"
                  required
                />
              </label>
            )}
            <label className="community-event-form-wide">
              {eventDraft.category === 'Employment'
                ? 'Role description'
                : eventDraft.category === 'Chair rental'
                  ? 'Space description'
                  : 'Description'}
              <textarea
                value={eventDraft.description}
                onChange={(inputEvent) => updateEventDraft('description', inputEvent.target.value)}
                rows="3"
                placeholder={eventDraft.category === 'Employment'
                  ? 'Describe the role and what the right candidate will do.'
                  : eventDraft.category === 'Chair rental'
                    ? 'Describe the chair, salon environment, and amenities.'
                    : 'What can attendees expect?'}
                required
              />
            </label>
            <label className="community-event-form-wide">
              {eventDraft.category === 'Employment'
                ? 'Requirements / how to apply'
                : eventDraft.category === 'Chair rental'
                  ? 'Rental terms / amenities'
                  : 'Additional information'} <span>(optional)</span>
              <textarea
                value={eventDraft.additionalInfo}
                onChange={(inputEvent) => updateEventDraft('additionalInfo', inputEvent.target.value)}
                rows="2"
                placeholder={eventDraft.category === 'Employment'
                  ? 'License, experience, schedule, or application details'
                  : eventDraft.category === 'Chair rental'
                    ? 'Included utilities, schedule, deposit, or other terms'
                    : 'What to bring, parking details, or other notes'}
              />
            </label>
            {eventFormError && <p className="community-event-form-error" role="alert">{eventFormError}</p>}
            <div className="community-event-form-actions">
              <button type="button" className="community-signup-cancel" onClick={closeAddEvent}>Cancel</button>
              <button type="submit" className="community-signup-submit">
                Add to preview
              </button>
            </div>
          </form>
          <p className="community-event-form-note">
            This event is only added to your current preview. It is not published or saved, and distance is a sample estimate.
          </p>
        </section>
      )}
      {eventFormFeedback && <p className="community-event-feedback" role="status">{eventFormFeedback}</p>}

      <section className="community-filter-panel" aria-label="Event filters">
        <label className="community-location-filter">
          City or ZIP
          <input
            type="text"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            placeholder="Enter a city or ZIP"
          />
        </label>
        <label>
          Search radius
          <select value={radiusMiles} onChange={(event) => setRadiusMiles(event.target.value)}>
            <option value="5">Within 5 miles</option>
            <option value="10">Within 10 miles</option>
            <option value="25">Within 25 miles</option>
            <option value="50">Within 50 miles</option>
            <option value="100">Within 100 miles</option>
          </select>
        </label>
        <label>
          Planning ahead
          <select value={monthsAhead} onChange={(event) => setMonthsAhead(event.target.value)}>
            <option value="3">Next 3 months</option>
            <option value="6">Next 6 months</option>
            <option value="12">Next 12 months</option>
          </select>
        </label>
        <label>
          Listing type
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option>All listing types</option>
            <option>Class</option>
            <option>Demonstration</option>
            <option>Networking</option>
            <option>Workshop</option>
            <option>Chair rental</option>
            <option>Employment</option>
          </select>
        </label>
      </section>

      <div className="community-results-toolbar">
        <div>
          <span className="eyebrow">YOUR COMMUNITY</span>
          <h2>{visibleEvents.length} community {visibleEvents.length === 1 ? 'listing' : 'listings'}</h2>
        </div>
        <div className="community-view-toggle" role="group" aria-label="Community results view">
          <button
            type="button"
            className={view === 'list' ? 'is-active' : ''}
            onClick={() => setView('list')}
            aria-pressed={view === 'list'}
          >
            Listings
          </button>
          <button
            type="button"
            className={view === 'map' ? 'is-active' : ''}
            onClick={() => setView('map')}
            aria-pressed={view === 'map'}
          >
            Map
          </button>
        </div>
      </div>

      {view === 'list' ? (
        <div className="community-results-layout">
          <div className="community-event-list" aria-label="Community listings">
            {visibleEvents.map((event) => (
              <button
                type="button"
                className={`community-event-card ${selectedEvent && selectedEvent.id === event.id ? 'is-selected' : ''}`}
                key={event.id}
                onClick={() => {
                  setSelectedEventId(event.id);
                  closeSignup();
                }}
                aria-pressed={selectedEvent && selectedEvent.id === event.id}
              >
                {event.isOpportunity ? (
                  <span className="community-event-date">
                    <span>{event.date.toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}</span>
                    <strong>{event.date.getDate()}</strong>
                  </span>
                ) : (
                  <span className="community-event-date">
                    <span>{event.date.toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}</span>
                    <strong>{event.date.getDate()}</strong>
                  </span>
                )}
                <span className="community-event-card-copy">
                  <span className="community-category">
                    {event.isUserCreated ? `Your ${event.isOpportunity ? 'listing' : 'event'} · ` : ''}
                    {event.category}
                  </span>
                  <strong>{event.title}</strong>
                  <span>{event.venue}</span>
                </span>
                <span className="community-event-distance">
                  {event.isOpportunity ? event.price : `${event.distanceMiles} mi · View details`}
                </span>
              </button>
            ))}
            {!visibleEvents.length && (
              <div className="community-empty-state">
                <h3>No events found in this range.</h3>
                <p>Try a wider radius or look further ahead.</p>
              </div>
            )}
          </div>
          {renderEventDetails(selectedEvent)}
        </div>
      ) : (
        <div className="community-results-layout community-map-layout">
          <section className="community-map-panel" aria-label="Sample event map">
            <div className="community-map-heading">
              <div>
                <span className="eyebrow">EVENTS & OPPORTUNITIES</span>
                <strong>{location.trim() || 'Your search area'}</strong>
              </div>
              <span>MAP PREVIEW · NOT TO SCALE</span>
            </div>
            <div className="community-map-canvas">
              <span className="community-map-park park-one" aria-hidden="true" />
              <span className="community-map-park park-two" aria-hidden="true" />
              <span className="community-map-road road-one" aria-hidden="true" />
              <span className="community-map-road road-two" aria-hidden="true" />
              <span className="community-map-road road-three" aria-hidden="true" />
              <span className="community-map-road road-four" aria-hidden="true" />
              <span className="community-map-center" aria-label="Search area center">
                <span />
              </span>
              {visibleEvents.map((event, index) => (
                <button
                  type="button"
                  className={`community-map-pin ${selectedEvent && selectedEvent.id === event.id ? 'is-selected' : ''}`}
                  style={{ left: `${event.mapX}%`, top: `${event.mapY}%` }}
                  key={event.id}
                  onClick={() => {
                    setSelectedEventId(event.id);
                    closeSignup();
                  }}
                  aria-label={`Select ${event.title}, ${event.distanceMiles} sample miles away`}
                  aria-pressed={selectedEvent && selectedEvent.id === event.id}
                >
                  <span>{index + 1}</span>
                </button>
              ))}
              {!visibleEvents.length && (
                <p className="community-map-empty">No sample listings in this radius.</p>
              )}
            </div>
            <p className="community-map-note">
              Map positions are illustrative; distances are sample data or manually entered estimates. Your city or ZIP is not geocoded or sent anywhere.
            </p>
          </section>
          {renderEventDetails(selectedEvent)}
        </div>
      )}

      <p className="community-preview-note">
        Sample events and opportunities are fictional; listings you add are temporary preview data. Map positions are illustrative and distances are sample or manually entered estimates. A real community marketplace and accurate radius search will need verified listings and a location-data provider.
      </p>
    </div>
  );
}

export default CommunityPage;

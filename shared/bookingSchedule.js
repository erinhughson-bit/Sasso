const getAppointmentDateTime = (date, time) => {
  if (typeof date !== 'string' || typeof time !== 'string') {
    return null;
  }
  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const timeParts = /^(\d{2}):(\d{2})$/.exec(time);
  if (!dateParts || !timeParts) {
    return null;
  }
  const [, year, month, day] = dateParts.map(Number);
  const [, hour, minute] = timeParts.map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31
    || hour > 23 || minute > 59) {
    return null;
  }
  const parsedDate = new Date(0);
  parsedDate.setUTCHours(0, 0, 0, 0);
  parsedDate.setUTCFullYear(year, month - 1, day);
  if (parsedDate.getUTCFullYear() !== year
    || parsedDate.getUTCMonth() !== month - 1
    || parsedDate.getUTCDate() !== day) {
    return null;
  }
  return {
    dateMinutes: parsedDate.getTime() / 60000,
    timeMinutes: (hour * 60) + minute,
  };
};

export const isValidAppointmentDateTime = (date, time) => (
  getAppointmentDateTime(date, time) !== null
);

const appointmentStartMinutes = (appointment) => {
  if (!appointment
    || typeof appointment.date !== 'string'
    || typeof appointment.time !== 'string') {
    return Number.NaN;
  }
  const parsed = getAppointmentDateTime(appointment.date, appointment.time);
  if (!parsed) {
    return Number.NaN;
  }
  return parsed.dateMinutes + parsed.timeMinutes;
};

export const hasAppointmentOverlap = (appointments, candidate) => {
  const candidateStart = appointmentStartMinutes(candidate);
  const candidateDuration = Number(candidate && candidate.durationMinutes);
  const candidateStylistIds = Array.isArray(candidate && candidate.stylistIds)
    ? candidate.stylistIds
    : [candidate && candidate.stylistId];
  const normalizedCandidateStylistIds = new Set(
    candidateStylistIds.filter((stylistId) => typeof stylistId === 'string' && stylistId)
  );
  if (!Number.isFinite(candidateStart)
    || !Number.isFinite(candidateDuration)
    || candidateDuration <= 0
    || !normalizedCandidateStylistIds.size) {
    return false;
  }
  const candidateEnd = candidateStart + candidateDuration;

  return appointments.some((appointment) => {
    if (!appointment
      || appointment.status === 'Cancelled'
      || appointment.status === 'Declined') {
      return false;
    }
    const appointmentStylistIds = Array.isArray(appointment.stylistIds)
      ? appointment.stylistIds
      : [appointment.stylistId];
    if (!appointmentStylistIds.some((stylistId) => normalizedCandidateStylistIds.has(stylistId))) {
      return false;
    }

    const appointmentStart = appointmentStartMinutes(appointment);
    const appointmentDuration = Number(appointment.durationMinutes);
    if (!Number.isFinite(appointmentStart)
      || !Number.isFinite(appointmentDuration)
      || appointmentDuration <= 0) {
      return false;
    }
    const appointmentEnd = appointmentStart + appointmentDuration;
    return candidateStart < appointmentEnd && appointmentStart < candidateEnd;
  });
};

export const getConflictingAppointments = (appointments, candidate) => {
  const candidateStart = appointmentStartMinutes(candidate);
  const candidateDuration = Number(candidate && candidate.durationMinutes);
  const candidateStylistIds = Array.isArray(candidate && candidate.stylistIds)
    ? candidate.stylistIds
    : [candidate && candidate.stylistId];
  const normalizedCandidateStylistIds = new Set(
    candidateStylistIds.filter((stylistId) => typeof stylistId === 'string' && stylistId)
  );
  if (!Number.isFinite(candidateStart)
    || !Number.isFinite(candidateDuration)
    || candidateDuration <= 0
    || !normalizedCandidateStylistIds.size) {
    return [];
  }
  const candidateEnd = candidateStart + candidateDuration;

  return appointments.filter((appointment) => {
    if (!appointment
      || appointment.status === 'Cancelled'
      || appointment.status === 'Declined') {
      return false;
    }
    const appointmentStylistIds = Array.isArray(appointment.stylistIds)
      ? appointment.stylistIds
      : [appointment.stylistId];
    if (!appointmentStylistIds.some((stylistId) => normalizedCandidateStylistIds.has(stylistId))) {
      return false;
    }

    const appointmentStart = appointmentStartMinutes(appointment);
    const appointmentDuration = Number(appointment.durationMinutes);
    if (!Number.isFinite(appointmentStart)
      || !Number.isFinite(appointmentDuration)
      || appointmentDuration <= 0) {
      return false;
    }
    const appointmentEnd = appointmentStart + appointmentDuration;
    return candidateStart < appointmentEnd && appointmentStart < candidateEnd;
  });
};

import { fetch } from '@forge/api';
import { kvs } from '@forge/kvs';
import { getSalonMemberAccess } from './salonAccess.js';
import { getSalonCancellationDetails } from './salonWorkspace.js';
import { canManageSalonBookings, isSalonManagementRole } from '../shared/salonPermissions.js';

const SETTINGS_KEY = 'sasso-communication-settings-v1';
const RESEND_KEY = 'sasso-resend-api-key';
const TWILIO_ACCOUNT_SID_KEY = 'sasso-twilio-account-sid';
const TWILIO_AUTH_TOKEN_KEY = 'sasso-twilio-auth-token';

const isRecord = (value) => Boolean(value)
  && typeof value === 'object'
  && !Array.isArray(value);

export const getCommunicationSettings = async (context) => {
  const access = await getSalonMemberAccess(context);
  const canManage = isSalonManagementRole(access.role);
  if (!canManage) {
    return {
      canManage: false,
      emailEnabled: false,
      smsEnabled: false,
      emailProvider: 'none',
      smsProvider: 'none',
      resendFromEmail: '',
      twilioFromNumber: '',
      hasResendKey: false,
      hasTwilioAccountSid: false,
      hasTwilioAuthToken: false,
    };
  }
  const settings = await kvs.get(SETTINGS_KEY);
  return {
    canManage,
    emailEnabled: Boolean(settings && settings.emailEnabled),
    smsEnabled: Boolean(settings && settings.smsEnabled),
    emailProvider: settings && typeof settings.emailProvider === 'string'
      ? settings.emailProvider
      : 'none',
    smsProvider: settings && typeof settings.smsProvider === 'string'
      ? settings.smsProvider
      : 'none',
    resendFromEmail: settings && typeof settings.resendFromEmail === 'string'
      ? settings.resendFromEmail
      : '',
    twilioFromNumber: settings && typeof settings.twilioFromNumber === 'string'
      ? settings.twilioFromNumber
      : '',
    hasResendKey: Boolean(await kvs.getSecret(RESEND_KEY)),
    hasTwilioAccountSid: Boolean(await kvs.getSecret(TWILIO_ACCOUNT_SID_KEY)),
    hasTwilioAuthToken: Boolean(await kvs.getSecret(TWILIO_AUTH_TOKEN_KEY)),
  };
};

export const saveCommunicationSettings = async (context, payload) => {
  const access = await getSalonMemberAccess(context);
  if (!isSalonManagementRole(access.role)) {
    throw new Error('Only the salon owner or a manager can configure email and text delivery.');
  }
  if (!isRecord(payload)) {
    throw new Error('Communication settings are missing.');
  }

  const emailEnabled = payload.emailEnabled === true;
  const smsEnabled = payload.smsEnabled === true;
  const emailProvider = typeof payload.emailProvider === 'string'
    ? payload.emailProvider.trim()
    : 'none';
  const smsProvider = typeof payload.smsProvider === 'string'
    ? payload.smsProvider.trim()
    : 'none';
  const resendFromEmail = typeof payload.resendFromEmail === 'string'
    ? payload.resendFromEmail.trim()
    : '';
  const twilioFromNumber = typeof payload.twilioFromNumber === 'string'
    ? payload.twilioFromNumber.trim()
    : '';

  if (emailEnabled && emailProvider !== 'resend') {
    throw new Error('Choose a supported email provider or disable email delivery.');
  }
  if (emailEnabled && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resendFromEmail)) {
    throw new Error('Enter a valid verified sender email for Resend.');
  }
  if (smsEnabled && smsProvider !== 'twilio') {
    throw new Error('Choose a supported text provider or disable text delivery.');
  }
  if (smsEnabled && !/^\+[1-9][0-9]{7,14}$/.test(twilioFromNumber)) {
    throw new Error('Enter the Twilio phone number in E.164 format, such as +15551234567.');
  }
  if (emailEnabled && emailProvider === 'resend'
    && !(await kvs.getSecret(RESEND_KEY)) && !payload.resendApiKey) {
    throw new Error('Enter the Resend API key before enabling email.');
  }
  if (smsEnabled && smsProvider === 'twilio'
    && (!(await kvs.getSecret(TWILIO_ACCOUNT_SID_KEY)) && !payload.twilioAccountSid
      || !(await kvs.getSecret(TWILIO_AUTH_TOKEN_KEY)) && !payload.twilioAuthToken)) {
    throw new Error('Enter the Twilio Account SID and Auth Token before enabling texts.');
  }
  if (typeof payload.resendApiKey === 'string' && payload.resendApiKey.trim()) {
    await kvs.setSecret(RESEND_KEY, payload.resendApiKey.trim());
  }
  if (typeof payload.twilioAccountSid === 'string' && payload.twilioAccountSid.trim()) {
    await kvs.setSecret(TWILIO_ACCOUNT_SID_KEY, payload.twilioAccountSid.trim());
  }
  if (typeof payload.twilioAuthToken === 'string' && payload.twilioAuthToken.trim()) {
    await kvs.setSecret(TWILIO_AUTH_TOKEN_KEY, payload.twilioAuthToken.trim());
  }

  const settings = {
    emailEnabled,
    smsEnabled,
    emailProvider,
    smsProvider,
    resendFromEmail,
    twilioFromNumber,
  };
  await kvs.set(SETTINGS_KEY, settings);
  return getCommunicationSettings(context);
};

const sendResendEmail = async ({ to, subject, text, settings }) => {
  const apiKey = await kvs.getSecret(RESEND_KEY);
  if (!apiKey) {
    throw new Error('The Resend API key has not been configured.');
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: settings.resendFromEmail,
      to: [to],
      subject,
      text,
    }),
  });
  if (!response.ok) {
    throw new Error(`Resend rejected the email (${response.status}).`);
  }
};

const sendTwilioSms = async ({ to, text, settings }) => {
  const accountSid = await kvs.getSecret(TWILIO_ACCOUNT_SID_KEY);
  const authToken = await kvs.getSecret(TWILIO_AUTH_TOKEN_KEY);
  if (!accountSid || !authToken) {
    throw new Error('The Twilio Account SID or Auth Token has not been configured.');
  }
  const body = new URLSearchParams();
  body.set('From', settings.twilioFromNumber);
  body.set('To', to);
  body.set('Body', text);
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });
  if (!response.ok) {
    throw new Error(`Twilio rejected the text (${response.status}).`);
  }
};

export const sendAppointmentCancellation = async (context, payload) => {
  if (!isRecord(payload)) {
    throw new Error('Cancellation details are missing.');
  }
  const access = await getSalonMemberAccess(context);
  if (!canManageSalonBookings(access.role)) {
    throw new Error('This account cannot send salon cancellation notices.');
  }
  const appointmentId = typeof payload.appointmentId === 'string'
    ? payload.appointmentId.trim()
    : '';
  const { appointment, client } = await getSalonCancellationDetails(context, appointmentId);
  const settings = await kvs.get(SETTINGS_KEY);
  if (!settings) {
    return { emailSent: false, smsSent: false, message: 'Delivery providers are not configured.' };
  }

  const email = client && typeof client.email === 'string' ? client.email.trim() : '';
  const phone = client && typeof client.phone === 'string' ? client.phone.trim() : '';
  const service = typeof appointment.service === 'string' ? appointment.service : 'appointment';
  const date = typeof appointment.date === 'string' ? appointment.date : '';
  const time = typeof appointment.time === 'string' ? appointment.time : '';
  const stylistName = typeof appointment.stylistName === 'string'
    ? appointment.stylistName.trim()
    : 'your stylist';
  const text = `Sasso Pro: Your ${service} appointment on ${date} at ${time} with ${stylistName} has been cancelled.`;

  let emailSent = false;
  let smsSent = false;
  const errors = [];
  if (settings.emailEnabled
    && settings.emailProvider === 'resend'
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    try {
      await sendResendEmail({
        to: email,
        subject: 'Your Sasso Pro appointment was cancelled',
        text,
        settings,
      });
      emailSent = true;
    } catch (error) {
      errors.push(error.message);
    }
  }
  if (settings.smsEnabled
    && settings.smsProvider === 'twilio'
    && /^\+[1-9][0-9]{7,14}$/.test(phone)) {
    try {
      await sendTwilioSms({ to: phone, text, settings });
      smsSent = true;
    } catch (error) {
      errors.push(error.message);
    }
  }
  return {
    emailSent,
    smsSent,
    message: errors.length ? errors.join(' ') : 'Cancellation notices sent.',
  };
};

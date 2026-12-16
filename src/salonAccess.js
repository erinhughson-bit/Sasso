import { createHash } from 'node:crypto';
import api, { route } from '@forge/api';
import { kvs, WhereConditions } from '@forge/kvs';
import {
  isSalonManagementRole,
  SALON_MEMBER_ROLES,
} from '../shared/salonPermissions.js';

const OWNER_KEY = 'sasso-salon-access-owner-v1';
const MEMBER_PREFIX = 'sasso-salon-access-member-v1:';
const PREFERENCES_PREFIX = 'sasso-user-preferences-v1:';
const DEFAULT_USER_PREFERENCES = {
  theme: 'terracotta',
  defaultAppointmentDurationMinutes: 60,
  weekStartsOn: 'sunday',
};
const ALLOWED_THEMES = ['terracotta', 'rose', 'sage', 'plum'];
const ALLOWED_APPOINTMENT_DURATIONS = [30, 45, 60, 90, 120];

const getCallerAccountId = (context) => {
  const accountId = context && context.accountId;
  if (typeof accountId !== 'string' || !accountId.trim()) {
    throw new Error('The signed-in Atlassian account could not be verified.');
  }
  return accountId;
};

const memberKey = (accountId) => (
  `${MEMBER_PREFIX}${createHash('sha256').update(accountId).digest('hex')}`
);

const preferencesKey = (accountId) => (
  `${PREFERENCES_PREFIX}${createHash('sha256').update(accountId).digest('hex')}`
);

const getSalonAccessForAccount = async (accountId) => {
  const owner = await kvs.get(OWNER_KEY);
  if (owner && owner.accountId === accountId) {
    return {
      accountId,
      role: 'owner',
      stylistId: '',
    };
  }
  const member = await kvs.get(memberKey(accountId));
  if (!member || member.accountId !== accountId
    || !SALON_MEMBER_ROLES.includes(member.role)) {
    return null;
  }
  return {
    accountId,
    role: member.role,
    stylistId: member.stylistId || '',
  };
};

export const getSalonMemberAccess = async (context) => {
  const accountId = getCallerAccountId(context);
  const access = await getSalonAccessForAccount(accountId);
  if (!access) {
    throw new Error('Only authorized salon accounts can access this workspace.');
  }
  return access;
};

export const getSalonCollaborationDirectory = async (context) => {
  const access = await getSalonMemberAccess(context);
  const [owner, members] = await Promise.all([
    kvs.get(OWNER_KEY),
    getAuthorizedMembers(),
  ]);
  const currentUser = owner && owner.accountId === access.accountId
    ? owner
    : members.find((member) => member.accountId === access.accountId);

  return {
    current: {
      accountId: access.accountId,
      displayName: currentUser ? currentUser.displayName : access.accountId,
      role: access.role,
      stylistId: access.stylistId,
      stylistName: currentUser && currentUser.stylistName
        ? currentUser.stylistName
        : '',
    },
    members: members
      .filter((member) => member.role === 'stylist' && member.stylistId)
      .map((member) => ({
        accountId: member.accountId,
        displayName: member.displayName,
        stylistId: member.stylistId,
        stylistName: member.stylistName,
      })),
  };
};

const assertAuthorizedSalonMember = async (accountId) => {
  if (!(await getSalonAccessForAccount(accountId))) {
    throw new Error('Only authorized salon accounts can access these settings.');
  }
};

const getCurrentJiraUser = async (accountId) => {
  const response = await api.asUser().requestJira(
    route`/rest/api/3/user?accountId=${accountId}`,
    { headers: { Accept: 'application/json' } }
  );
  if (response.status === 404) {
    throw new Error('That Atlassian account was not found or is not available in this Jira site.');
  }
  if (!response.ok) {
    throw new Error(`Jira could not verify the account (HTTP ${response.status}).`);
  }

  const user = await response.json();
  if (user.accountId !== accountId || user.active !== true) {
    throw new Error('That Atlassian account is inactive or could not be verified.');
  }
  return {
    accountId: user.accountId,
    displayName: user.displayName || user.accountId,
  };
};

const callerCanAdministerJira = async () => {
  const response = await api.asUser().requestJira(
    route`/rest/api/3/mypermissions?permissions=ADMINISTER`,
    { headers: { Accept: 'application/json' } }
  );
  if (!response.ok) {
    throw new Error(`Jira could not verify site administrator access (HTTP ${response.status}).`);
  }

  const result = await response.json();
  return Boolean(
    result.permissions
    && result.permissions.ADMINISTER
    && result.permissions.ADMINISTER.havePermission === true
  );
};

const getAuthorizedMembers = async () => {
  const members = [];
  let cursor;
  do {
    let query = kvs.query()
      .where('key', WhereConditions.beginsWith(MEMBER_PREFIX))
      .limit(100);
    if (cursor) {
      query = query.cursor(cursor);
    }
    const page = await query.getMany();
    members.push(...page.results.map((entry) => entry.value));
    cursor = page.nextCursor;
  } while (cursor);
  return members.sort((left, right) => left.displayName.localeCompare(right.displayName));
};

const setFirstLinkedAt = async (key, member) => {
  if (member.linkedAt) {
    return member;
  }
  const linkedMember = { ...member, linkedAt: new Date().toISOString() };
  await kvs.set(key, linkedMember);
  return linkedMember;
};

export const getSalonOperations = async (context) => {
  const accountId = getCallerAccountId(context);
  const owner = await kvs.get(OWNER_KEY);

  if (!owner) {
    return {
      initialized: false,
      authorized: false,
      accountId,
      canClaimOwner: await callerCanAdministerJira(),
    };
  }

  let currentUser;
  let currentUserKey;
  if (owner.accountId === accountId) {
    currentUser = { ...owner, role: 'owner' };
    currentUserKey = OWNER_KEY;
  } else {
    currentUserKey = memberKey(accountId);
    currentUser = await kvs.get(currentUserKey);
    if (!currentUser || currentUser.accountId !== accountId
      || !SALON_MEMBER_ROLES.includes(currentUser.role)) {
      return {
        initialized: true,
        authorized: false,
        accountId,
        canClaimOwner: false,
      };
    }
  }

  currentUser = await setFirstLinkedAt(currentUserKey, currentUser);
  const canViewAccounts = isSalonManagementRole(currentUser.role);
  const users = canViewAccounts
    ? [
      { ...owner, role: 'owner' },
      ...await getAuthorizedMembers(),
    ].sort((left, right) => (
      left.role === 'owner' ? -1 : right.role === 'owner' ? 1
        : left.displayName.localeCompare(right.displayName)
    ))
    : [];

  return {
    initialized: true,
    authorized: true,
    accountId,
    currentUser,
    canViewAccounts,
    canManageUsers: currentUser.role === 'owner',
    users,
  };
};

export const claimSalonOwner = async (context) => {
  const accountId = getCallerAccountId(context);
  if (await kvs.get(OWNER_KEY)) {
    throw new Error('A Jira site administrator has already claimed the salon owner role.');
  }
  if (!(await callerCanAdministerJira())) {
    throw new Error('Only a Jira site administrator can claim the first salon owner role.');
  }

  const jiraUser = await getCurrentJiraUser(accountId);
  const owner = {
    ...jiraUser,
    role: 'owner',
    authorizedAt: new Date().toISOString(),
    linkedAt: new Date().toISOString(),
  };
  try {
    await kvs.set(OWNER_KEY, owner, { keyPolicy: 'FAIL_IF_EXISTS' });
  } catch (error) {
    if (await kvs.get(OWNER_KEY)) {
      throw new Error('Another Jira site administrator has already claimed the salon owner role.');
    }
    throw error;
  }
  return getSalonOperations(context);
};

export const grantSalonAccess = async (context, payload) => {
  const actorAccountId = getCallerAccountId(context);
  const owner = await kvs.get(OWNER_KEY);
  if (!owner || owner.accountId !== actorAccountId) {
    throw new Error('Only the salon owner can authorize or change user accounts.');
  }

  const accountId = typeof payload.accountId === 'string' ? payload.accountId.trim() : '';
  const role = payload.role;
  if (!/^[A-Za-z0-9._:@-]{1,255}$/.test(accountId)) {
    throw new Error('Enter a valid Atlassian account ID.');
  }
  if (accountId === owner.accountId) {
    throw new Error('The salon owner account cannot be added as another user.');
  }
  if (!SALON_MEMBER_ROLES.includes(role)) {
    throw new Error('Choose a manager, stylist, or receptionist role.');
  }
  const stylistId = typeof payload.stylistId === 'string' ? payload.stylistId.trim() : '';
  const stylistName = typeof payload.stylistName === 'string' ? payload.stylistName.trim() : '';
  if (role === 'stylist' && (!stylistId || !stylistName)) {
    throw new Error('Select the employee profile that this stylist account belongs to.');
  }

  const key = memberKey(accountId);
  if (await kvs.get(key)) {
    throw new Error('That Atlassian account is already authorized.');
  }

  const jiraUser = await getCurrentJiraUser(accountId);
  const member = {
    ...jiraUser,
    role,
    stylistId: role === 'stylist' ? stylistId : '',
    stylistName: role === 'stylist' ? stylistName : '',
    authorizedAt: new Date().toISOString(),
    linkedAt: '',
  };
  await kvs.set(key, member, { keyPolicy: 'FAIL_IF_EXISTS' });
  return getSalonOperations(context);
};

export const revokeSalonAccess = async (context, payload) => {
  const actorAccountId = getCallerAccountId(context);
  const owner = await kvs.get(OWNER_KEY);
  if (!owner || owner.accountId !== actorAccountId) {
    throw new Error('Only the salon owner can revoke user access.');
  }

  const accountId = typeof payload.accountId === 'string' ? payload.accountId.trim() : '';
  if (!/^[A-Za-z0-9._:@-]{1,255}$/.test(accountId) || accountId === owner.accountId) {
    throw new Error('Choose an authorized employee account to remove.');
  }
  await kvs.delete(memberKey(accountId));
  return getSalonOperations(context);
};

export const getUserPreferences = async (context) => {
  const accountId = getCallerAccountId(context);
  await assertAuthorizedSalonMember(accountId);
  const preferences = await kvs.get(preferencesKey(accountId));
  if (!preferences) {
    return { ...DEFAULT_USER_PREFERENCES };
  }
  if (!ALLOWED_THEMES.includes(preferences.theme)
    || !ALLOWED_APPOINTMENT_DURATIONS.includes(preferences.defaultAppointmentDurationMinutes)
    || !['sunday', 'monday'].includes(preferences.weekStartsOn)) {
    throw new Error('Saved preferences are invalid. Contact the salon owner.');
  }
  return {
    theme: preferences.theme,
    defaultAppointmentDurationMinutes: preferences.defaultAppointmentDurationMinutes,
    weekStartsOn: preferences.weekStartsOn,
  };
};

export const saveUserPreferences = async (context, payload) => {
  const accountId = getCallerAccountId(context);
  await assertAuthorizedSalonMember(accountId);
  const preferences = {
    theme: payload && payload.theme,
    defaultAppointmentDurationMinutes: payload && payload.defaultAppointmentDurationMinutes,
    weekStartsOn: payload && payload.weekStartsOn,
  };
  if (!ALLOWED_THEMES.includes(preferences.theme)) {
    throw new Error('Choose one of the available appearance themes.');
  }
  if (!ALLOWED_APPOINTMENT_DURATIONS.includes(preferences.defaultAppointmentDurationMinutes)) {
    throw new Error('Choose a supported default appointment duration.');
  }
  if (!['sunday', 'monday'].includes(preferences.weekStartsOn)) {
    throw new Error('Choose Sunday or Monday as the first day of the week.');
  }
  await kvs.set(preferencesKey(accountId), preferences);
  return preferences;
};

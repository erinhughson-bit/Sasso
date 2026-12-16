import React, { useCallback, useEffect, useState } from 'react';
import './SalonOperationsPage.css';
import {
  createDefaultSalonDashboardConfig,
  getEnabledSalonDashboardSectionIds,
  normalizeSalonDashboardConfig,
  setSalonDashboardSectionEnabled,
} from '../../../shared/salonDashboardConfig';

const roleLabels = {
  owner: 'Salon owner',
  manager: 'Manager',
  stylist: 'Stylist',
  receptionist: 'Receptionist',
};

const themeChoices = [
  { value: 'terracotta', label: 'Warm terracotta', description: 'Sasso signature' },
  { value: 'rose', label: 'Soft rose', description: 'Warm and welcoming' },
  { value: 'sage', label: 'Garden sage', description: 'Calm and natural' },
  { value: 'plum', label: 'Deep plum', description: 'Rich and expressive' },
];

const dashboardSectionChoices = [
  { id: 'clients', name: 'Clients', description: 'Client profiles and service history' },
  { id: 'community', name: 'Community', description: 'Professional events and opportunities' },
  { id: 'promotions', name: 'Promotions', description: 'Offers, bookings, and salon campaigns' },
  { id: 'inventory', name: 'Inventory', description: 'Product stock and color formula tracking' },
  { id: 'retail', name: 'Retail', description: 'Product listings and pickup reservations' },
  { id: 'education', name: 'Education', description: 'Learning resources and professional classes' },
];

const defaultUserPreferences = {
  theme: 'terracotta',
  defaultAppointmentDurationMinutes: 60,
  weekStartsOn: 'sunday',
};

const invokeForge = async (functionKey, payload) => {
  const { invoke } = await import('@forge/bridge');
  return invoke(functionKey, payload);
};

function SalonOperationsPage({
  stylists,
  userPreferences,
  preferenceError,
  onUserPreferencesChange,
  onThemePreviewChange,
  dashboardConfig = createDefaultSalonDashboardConfig(),
  onSaveDashboardConfig,
  onDashboardDraftChange,
}) {
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('accounts');
  const [accountId, setAccountId] = useState('');
  const [role, setRole] = useState('stylist');
  const [stylistId, setStylistId] = useState(stylists.length ? stylists[0].id : '');
  const [confirmingAccountId, setConfirmingAccountId] = useState('');
  const [settings, setSettings] = useState({
    ...defaultUserPreferences,
    ...userPreferences,
  });
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsWorking, setSettingsWorking] = useState(false);
  const [settingsError, setSettingsError] = useState('');
  const [settingsFeedback, setSettingsFeedback] = useState('');
  const [dashboardDraft, setDashboardDraft] = useState(
    () => normalizeSalonDashboardConfig(dashboardConfig)
  );
  const [dashboardWorking, setDashboardWorking] = useState(false);
  const [dashboardError, setDashboardError] = useState('');
  const [dashboardFeedback, setDashboardFeedback] = useState('');
  const [draggedSectionId, setDraggedSectionId] = useState('');
  const [communications, setCommunications] = useState({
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
  });
  const [communicationsWorking, setCommunicationsWorking] = useState(false);
  const [communicationsError, setCommunicationsError] = useState('');
  const [communicationsFeedback, setCommunicationsFeedback] = useState('');
  const [resendApiKey, setResendApiKey] = useState('');
  const [twilioAccountSid, setTwilioAccountSid] = useState('');
  const [twilioAuthToken, setTwilioAuthToken] = useState('');

  useEffect(() => {
    setSettings({ ...defaultUserPreferences, ...userPreferences });
  }, [userPreferences]);

  const savedDashboardConfig = normalizeSalonDashboardConfig(dashboardConfig);
  const enabledDashboardSectionIds = getEnabledSalonDashboardSectionIds(dashboardDraft);
  const dashboardHasUnsavedChanges = JSON.stringify(dashboardDraft)
    !== JSON.stringify(savedDashboardConfig);

  useEffect(() => {
    setDashboardDraft(normalizeSalonDashboardConfig(dashboardConfig));
  }, [dashboardConfig]);

  useEffect(() => {
    onDashboardDraftChange?.(normalizeSalonDashboardConfig(dashboardDraft));
  }, [dashboardDraft, onDashboardDraftChange]);

  const loadCommunications = useCallback(async () => {
    try {
      setCommunications(await invokeForge('getCommunicationSettings'));
    } catch (requestError) {
      setCommunicationsError(requestError && requestError.message
        ? requestError.message
        : 'Could not load communication settings.');
    }
  }, []);

  const loadPreferences = useCallback(async () => {
    setSettingsLoading(true);
    setSettingsError('');
    setSettingsFeedback('');
    try {
      const preferences = await invokeForge('getUserPreferences');
      setSettings({ ...defaultUserPreferences, ...preferences });
      onUserPreferencesChange(preferences);
    } catch (requestError) {
      setSettingsError(requestError && requestError.message
        ? requestError.message
        : 'Could not load preferences from Forge.');
    } finally {
      setSettingsLoading(false);
    }
  }, [onUserPreferencesChange]);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await invokeForge('getSalonOperations');
      setSnapshot(result);
      if (result.authorized) {
        await loadPreferences();
        await loadCommunications();
      }
    } catch (requestError) {
      setError(requestError && requestError.message
        ? requestError.message
        : 'Could not verify access with Forge. Open this page inside your Jira site and try again.');
    } finally {
      setLoading(false);
    }
  }, [loadPreferences, loadCommunications]);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  const claimOwnerRole = async () => {
    setWorking(true);
    setError('');
    try {
      setSnapshot(await invokeForge('claimSalonOwner'));
      await loadPreferences();
      await loadCommunications();
    } catch (requestError) {
      setError(requestError && requestError.message
        ? requestError.message
        : 'Could not claim the owner role. Verify Jira administrator access and try again.');
    } finally {
      setWorking(false);
    }
  };

  const savePreferences = async (event) => {
    event.preventDefault();
    setSettingsWorking(true);
    setSettingsError('');
    setSettingsFeedback('');
    try {
      const savedPreferences = await invokeForge('saveUserPreferences', settings);
      setSettings({ ...defaultUserPreferences, ...savedPreferences });
      onUserPreferencesChange(savedPreferences);
      setSettingsFeedback('Your settings have been saved for this Atlassian account.');
    } catch (requestError) {
      setSettingsError(requestError && requestError.message
        ? requestError.message
        : 'Could not save your preferences. Try again from the installed Jira app.');
    } finally {
      setSettingsWorking(false);
    }
  };

  const saveDashboardLayout = async (event) => {
    event.preventDefault();
    setDashboardWorking(true);
    setDashboardError('');
    setDashboardFeedback('');
    try {
      if (typeof onSaveDashboardConfig !== 'function') {
        throw new Error('Dashboard saving is unavailable in this app view. Refresh and try again.');
      }
      const result = await onSaveDashboardConfig(dashboardDraft);
      if (!result.saved) {
        setDashboardError(result.message || 'Could not save the salon dashboard layout.');
        return;
      }
      setDashboardDraft(normalizeSalonDashboardConfig(
        result.dashboardConfig || dashboardDraft
      ));
      setDashboardFeedback('Dashboard layout saved for this salon.');
    } catch (requestError) {
      setDashboardError(requestError && requestError.message
        ? requestError.message
        : 'Could not save the salon dashboard layout.');
    } finally {
      setDashboardWorking(false);
    }
  };

  const updateDashboardDraft = (update) => {
    setDashboardDraft((current) => update(current));
    setDashboardError('');
    setDashboardFeedback('');
  };

  const moveDashboardSection = (sectionId, offset) => {
    updateDashboardDraft((current) => {
      const sourceIndex = current.sectionOrder.indexOf(sectionId);
      const targetIndex = sourceIndex + offset;
      if (sourceIndex < 0 || targetIndex < 0 || targetIndex >= current.sectionOrder.length) {
        return current;
      }
      const sectionOrder = [...current.sectionOrder];
      [sectionOrder[sourceIndex], sectionOrder[targetIndex]] = [
        sectionOrder[targetIndex],
        sectionOrder[sourceIndex],
      ];
      return { ...current, sectionOrder };
    });
  };

  const dropDashboardSection = (targetSectionId, event) => {
    event.preventDefault();
    const sourceSectionId = event.dataTransfer.getData('text/plain') || draggedSectionId;
    setDraggedSectionId('');
    if (!sourceSectionId || sourceSectionId === targetSectionId) {
      return;
    }
    updateDashboardDraft((current) => {
      if (!dashboardSectionChoices.some((section) => section.id === sourceSectionId)
        || !current.sectionOrder.includes(sourceSectionId)) {
        return current;
      }
      const sectionOrder = current.sectionOrder.filter((sectionId) => (
        sectionId !== sourceSectionId
      ));
      const targetIndex = sectionOrder.indexOf(targetSectionId);
      if (targetIndex < 0) {
        return current;
      }
      sectionOrder.splice(targetIndex, 0, sourceSectionId);
      return { ...current, sectionOrder };
    });
  };

  const restoreDefaultDashboard = () => {
    updateDashboardDraft(() => createDefaultSalonDashboardConfig());
    setDashboardError('');
    setDashboardFeedback('Default layout restored in the preview. Save to apply it to the salon.');
  };

  const saveCommunications = async (event) => {
    event.preventDefault();
    setCommunicationsWorking(true);
    setCommunicationsError('');
    setCommunicationsFeedback('');
    try {
      const saved = await invokeForge('saveCommunicationSettings', {
        ...communications,
        resendApiKey,
        twilioAccountSid,
        twilioAuthToken,
      });
      setCommunications(saved);
      setResendApiKey('');
      setTwilioAccountSid('');
      setTwilioAuthToken('');
      setCommunicationsFeedback(
        saved.emailEnabled || saved.smsEnabled
          ? 'Delivery settings have been saved securely.'
          : 'Email and text delivery are disabled. In-app notifications remain active.'
      );
    } catch (requestError) {
      setCommunicationsError(requestError && requestError.message
        ? requestError.message
        : 'Could not save communication settings.');
    } finally {
      setCommunicationsWorking(false);
    }
  };

  const addAuthorizedAccount = async (event) => {
    event.preventDefault();
    const stylist = stylists.find((employee) => employee.id === stylistId);
    setWorking(true);
    setError('');
    try {
      setSnapshot(await invokeForge('grantSalonAccess', {
        accountId: accountId.trim(),
        role,
        stylistId: role === 'stylist' && stylist ? stylist.id : '',
        stylistName: role === 'stylist' && stylist ? stylist.name : '',
      }));
      setAccountId('');
    } catch (requestError) {
      setError(requestError && requestError.message
        ? requestError.message
        : 'Could not authorize that account. Verify its Atlassian account ID and try again.');
    } finally {
      setWorking(false);
    }
  };

  const revokeAccount = async (targetAccountId) => {
    setWorking(true);
    setError('');
    try {
      setSnapshot(await invokeForge('revokeSalonAccess', { accountId: targetAccountId }));
      setConfirmingAccountId('');
    } catch (requestError) {
      setError(requestError && requestError.message
        ? requestError.message
        : 'Could not revoke that account. Refresh the list and try again.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="page-wrap salon-operations-page">
      <header className="operations-heading">
        <div>
          <div className="eyebrow">ACCOUNT & ACCESS MANAGEMENT</div>
          <h1>Salon operations.</h1>
          <p className="welcome-copy">
            Verify linked Atlassian accounts and review who is authorized for this salon.
          </p>
        </div>
        <span className="operations-live-label"><span /> FORGE ACCOUNT REGISTRY</span>
      </header>

      <section className="operations-notice" aria-label="Access scope notice">
        <span className="operations-notice-mark" aria-hidden="true">!</span>
        <p>
          <strong>Account authorization is managed here when opened inside Jira.</strong>
          {' '}Saved service bookings and booking-client contact details use role-based access.
          Client history, formulas, inventory, retail, and other operational records remain
          preview-only; do not enter real business data in those workflows.
        </p>
      </section>

      {error && (
        <div className="operations-error" role="alert">
          <p>Could not verify this action with Forge: {error}</p>
          <p>Open Salon Operations through the installed Sasso Pro app inside Jira. The standalone Vite preview has no authenticated Forge bridge.</p>
        </div>
      )}

      {loading ? (
        <section className="operations-state-card" aria-live="polite">
          <span className="eyebrow">CHECKING ACCESS</span>
          <p>Verifying the signed-in Atlassian account with Forge…</p>
        </section>
      ) : !snapshot ? (
        <section className="operations-state-card">
          <span className="eyebrow">ACCESS STATUS UNKNOWN</span>
          <p>Forge did not return an authorization status. Retry from the installed Jira app.</p>
          <button type="button" className="operations-secondary-button" onClick={loadSnapshot}>
            Try again
          </button>
        </section>
      ) : !snapshot.initialized ? (
        <section className="operations-state-card">
          <span className="eyebrow">OWNER SETUP</span>
          <h2>No salon owner is linked yet.</h2>
          <p>
            This Jira site must have an owner before employee access can be granted.
            Signed-in account: <strong>{snapshot.accountId}</strong>
          </p>
          {snapshot.canClaimOwner ? (
            <button
              type="button"
              className="operations-primary-button"
              onClick={claimOwnerRole}
              disabled={working}
            >
              {working ? 'Verifying site admin…' : 'Claim salon owner role'}
            </button>
          ) : (
            <p className="operations-muted">
              A Jira site administrator must open this page to claim the first owner role.
            </p>
          )}
        </section>
      ) : !snapshot.authorized ? (
        <section className="operations-state-card">
          <span className="eyebrow">ACCESS NOT GRANTED</span>
          <h2>This Atlassian account is not authorized.</h2>
          <p>
            The salon owner must add this account before it can access salon operations.
            Signed-in account: <strong>{snapshot.accountId}</strong>
          </p>
        </section>
      ) : (
        <>
          <nav className="operations-tabs" aria-label="Salon operations">
            <button
              type="button"
              className={activeTab === 'accounts' ? 'is-active' : ''}
              onClick={() => setActiveTab('accounts')}
              aria-current={activeTab === 'accounts' ? 'page' : undefined}
            >
              Employee & access
            </button>
            <button
              type="button"
              className={activeTab === 'settings' ? 'is-active' : ''}
              onClick={() => setActiveTab('settings')}
              aria-current={activeTab === 'settings' ? 'page' : undefined}
            >
              Settings
            </button>
          </nav>

          {activeTab === 'accounts' ? (
            <>
          <section className="operations-account-card">
            <div className="operations-account-icon" aria-hidden="true">
              {snapshot.currentUser.displayName
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((part) => part.charAt(0).toUpperCase())
                .join('')}
            </div>
            <div className="operations-account-details">
              <span className="eyebrow">SIGNED-IN ACCOUNT</span>
              <h2>{snapshot.currentUser.displayName}</h2>
              <p>{snapshot.currentUser.accountId}</p>
            </div>
            <span className="operations-role-badge">
              {roleLabels[snapshot.currentUser.role] || snapshot.currentUser.role}
            </span>
          </section>

          {snapshot.canViewAccounts && <section className="operations-users-section" aria-labelledby="authorized-users-heading">
            <div className="operations-section-heading">
              <div>
                <div className="eyebrow">SALON ACCESS</div>
                <h2 id="authorized-users-heading">Authorized accounts</h2>
                <p>Accounts are confirmed as linked after their first sign-in to Sasso Pro.</p>
              </div>
              <button
                type="button"
                className="operations-secondary-button"
                onClick={loadSnapshot}
                disabled={working || loading}
              >
                Refresh list
              </button>
            </div>

            <div className="operations-users-list">
              {snapshot.users.map((user) => (
                <article className="operations-user-row" key={user.accountId}>
                  <div className="operations-user-initials" aria-hidden="true">
                    {user.displayName
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((part) => part.charAt(0).toUpperCase())
                      .join('')}
                  </div>
                  <div className="operations-user-main">
                    <h3>{user.displayName}</h3>
                    <p className="operations-user-account">{user.accountId}</p>
                    {user.stylistName && (
                      <p className="operations-user-profile">Employee profile: {user.stylistName}</p>
                    )}
                  </div>
                  <div className="operations-user-status">
                    <span className="operations-role-badge">
                      {roleLabels[user.role] || user.role}
                    </span>
                    <span className={user.linkedAt
                      ? 'operations-link-status is-linked'
                      : 'operations-link-status'}>
                      <span />
                      {user.linkedAt ? 'Linked' : 'Authorized · awaiting first sign-in'}
                    </span>
                  </div>
                  {snapshot.canManageUsers && user.role !== 'owner' && (
                    <div className="operations-user-actions">
                      {confirmingAccountId === user.accountId ? (
                        <>
                          <span>Revoke access?</span>
                          <button
                            type="button"
                            className="operations-revoke-confirm"
                            onClick={() => revokeAccount(user.accountId)}
                            disabled={working}
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            className="operations-cancel-button"
                            onClick={() => setConfirmingAccountId('')}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="operations-revoke-button"
                          onClick={() => setConfirmingAccountId(user.accountId)}
                          disabled={working}
                        >
                          Revoke access
                        </button>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>}

          {snapshot.canManageUsers && (
            <section className="operations-add-user" aria-labelledby="add-authorized-user-heading">
              <div>
                <div className="eyebrow">OWNER CONTROLS</div>
                <h2 id="add-authorized-user-heading">Authorize an account.</h2>
                <p>
                  Enter the employee’s Atlassian account ID. They will appear as linked
                  after signing in to this app.
                </p>
              </div>
              <form onSubmit={addAuthorizedAccount}>
                <label>
                  Atlassian account ID
                  <input
                    type="text"
                    value={accountId}
                    onChange={(event) => setAccountId(event.target.value)}
                    autoComplete="off"
                    required
                  />
                </label>
                <label>
                  Access role
                  <select value={role} onChange={(event) => setRole(event.target.value)}>
                    <option value="stylist">Stylist</option>
                    <option value="manager">Manager</option>
                    <option value="receptionist">Receptionist</option>
                  </select>
                </label>
                {role === 'stylist' && (
                  <label>
                    Linked employee profile
                    <select
                      value={stylistId}
                      onChange={(event) => setStylistId(event.target.value)}
                      required
                    >
                      {stylists.map((stylist) => (
                        <option value={stylist.id} key={stylist.id}>{stylist.name}</option>
                      ))}
                    </select>
                    {!stylists.length && (
                      <span className="operations-muted">
                        Add an employee profile in the salon workspace before linking a stylist.
                      </span>
                    )}
                  </label>
                )}
                <button
                  type="submit"
                  className="operations-primary-button"
                  disabled={working || (role === 'stylist' && !stylists.length)}
                >
                  {working ? 'Verifying account…' : 'Authorize account'}
                </button>
              </form>
            </section>
          )}
            </>
          ) : (
            <div className="operations-settings-layout">
              <form className="operations-settings-card" onSubmit={savePreferences}>
                <div className="operations-settings-heading">
                  <div className="eyebrow">PERSONAL PREFERENCES</div>
                  <h2>Your settings</h2>
                  <p>These preferences are saved to your signed-in Atlassian account.</p>
                </div>

                <fieldset className="operations-theme-field">
                  <legend>Workspace color</legend>
                  <div className="operations-theme-options">
                    {themeChoices.map((choice) => (
                      <label
                        className={`operations-theme-option theme-${choice.value}${
                          settings.theme === choice.value ? ' is-selected' : ''
                        }`}
                        key={choice.value}
                      >
                        <input
                          type="radio"
                          name="workspace-theme"
                          value={choice.value}
                          checked={settings.theme === choice.value}
                          disabled={settingsLoading}
                          onChange={() => {
                            setSettings((currentSettings) => ({
                              ...currentSettings,
                              theme: choice.value,
                            }));
                            onThemePreviewChange?.(choice.value);
                          }}
                        />
                        <span className="operations-theme-swatch" aria-hidden="true" />
                        <span className="operations-theme-copy">
                          <strong>{choice.label}</strong>
                          <small>{choice.description}</small>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div className="operations-preference-fields">
                  <label>
                    Default appointment length
                    <select
                      value={settings.defaultAppointmentDurationMinutes}
                      disabled={settingsLoading}
                      onChange={(event) => setSettings({
                        ...settings,
                        defaultAppointmentDurationMinutes: Number(event.target.value),
                      })}
                    >
                      {[30, 45, 60, 90, 120].map((minutes) => (
                        <option value={minutes} key={minutes}>
                          {minutes >= 60 && minutes % 60 === 0
                            ? `${minutes / 60} hour${minutes > 60 ? 's' : ''}`
                            : `${minutes} minutes`}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    First day of the week
                    <select
                      value={settings.weekStartsOn}
                      disabled={settingsLoading}
                      onChange={(event) => setSettings({
                        ...settings,
                        weekStartsOn: event.target.value,
                      })}
                    >
                      <option value="sunday">Sunday</option>
                      <option value="monday">Monday</option>
                    </select>
                  </label>
                </div>

                {settingsError && (
                  <p className="operations-settings-error" role="alert">
                    {settingsError}
                  </p>
                )}
                {!settingsError && preferenceError && (
                  <p className="operations-settings-error" role="alert">
                    {preferenceError}
                  </p>
                )}
                {settingsFeedback && (
                  <p className="operations-settings-feedback" role="status">
                    {settingsFeedback}
                  </p>
                )}
                <button
                  type="submit"
                  className="operations-primary-button"
                  disabled={settingsWorking || settingsLoading}
                >
                  {settingsWorking
                    ? 'Saving settings…'
                    : settingsLoading
                      ? 'Loading settings…'
                      : 'Save settings'}
                </button>
              </form>

              <form
                className="operations-settings-card operations-dashboard-builder"
                onSubmit={saveDashboardLayout}
              >
                <div className="operations-settings-heading">
                  <div className="eyebrow">SALON-WIDE DASHBOARD</div>
                  <h2>Build your dashboard.</h2>
                  <p>
                    Enable sections and arrange the order for your salon. Disabled sections keep
                    their saved data and functionality.
                  </p>
                </div>
                {snapshot.currentUser.role === 'owner' || snapshot.currentUser.role === 'manager' ? (
                  <>
                    <fieldset className="operations-dashboard-sections">
                      <legend>Dashboard sections</legend>
                      <p className="operations-dashboard-help" id="dashboard-reorder-help">
                        Drag modules to change their order, or use Move up and Move down. This
                        only changes feature links; Salon Workspace and utility navigation stay
                        pinned.
                      </p>
                      <div className="operations-dashboard-section-list">
                        {dashboardDraft.sectionOrder.map((sectionId, index) => {
                          const section = dashboardSectionChoices.find(
                            (choice) => choice.id === sectionId
                          );
                          if (!section) {
                            return null;
                          }
                          const enabled = dashboardDraft.enabledSections[sectionId];
                          return (
                            <div
                              className={`operations-dashboard-section${
                                enabled ? '' : ' is-disabled'
                              }${
                                draggedSectionId === sectionId ? ' is-dragging' : ''
                              }`}
                              key={sectionId}
                              onDragOver={(event) => event.preventDefault()}
                              onDrop={(event) => dropDashboardSection(sectionId, event)}
                            >
                              <button
                                type="button"
                                className="operations-dashboard-grip"
                                draggable={!dashboardWorking}
                                disabled={dashboardWorking}
                                aria-label={`Drag ${section.name} to reorder`}
                                aria-describedby="dashboard-reorder-help"
                                onDragStart={(event) => {
                                  event.dataTransfer.setData('text/plain', sectionId);
                                  event.dataTransfer.effectAllowed = 'move';
                                  setDraggedSectionId(sectionId);
                                }}
                                onDragEnd={() => setDraggedSectionId('')}
                              >
                                <span aria-hidden="true">⠿</span>
                              </button>
                              <label className="operations-dashboard-toggle">
                                <span>
                                  <strong>{section.name}</strong>
                                  <small>{section.description}</small>
                                </span>
                                <input
                                  type="checkbox"
                                  checked={enabled}
                                  disabled={dashboardWorking}
                                  onChange={(event) => {
                                    const enabledValue = event.currentTarget.checked;
                                    updateDashboardDraft((current) => (
                                      setSalonDashboardSectionEnabled(
                                        current,
                                        sectionId,
                                        enabledValue
                                      )
                                    ));
                                  }}
                                />
                              </label>
                              <div className="operations-dashboard-order">
                                <button
                                  type="button"
                                  aria-label={`Move ${section.name} up`}
                                  disabled={dashboardWorking || index === 0}
                                  onClick={() => moveDashboardSection(sectionId, -1)}
                                >
                                  Move up
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Move ${section.name} down`}
                                  disabled={dashboardWorking
                                    || index === dashboardDraft.sectionOrder.length - 1}
                                  onClick={() => moveDashboardSection(sectionId, 1)}
                                >
                                  Move down
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </fieldset>
                    <section className="operations-dashboard-preview" aria-label="Dashboard layout preview">
                      <div className="operations-dashboard-preview-heading">
                        <div>
                          <div className="eyebrow">LIVE PREVIEW</div>
                          <h3>Salon navigation</h3>
                        </div>
                        <span>{enabledDashboardSectionIds.length} sections shown</span>
                      </div>
                      <div className="operations-dashboard-preview-list">
                        <div className="operations-dashboard-preview-pinned">
                          <span aria-hidden="true">✦</span> Salon Workspace <small>PINNED</small>
                        </div>
                        {enabledDashboardSectionIds.map((sectionId) => {
                            const section = dashboardSectionChoices.find(
                              (choice) => choice.id === sectionId
                            );
                            return section ? (
                              <div
                                className="operations-dashboard-preview-item"
                                key={section.id}
                              >
                                <span aria-hidden="true">•</span> {section.name}
                              </div>
                            ) : null;
                          })}
                        {dashboardDraft.sectionOrder.every(
                          (sectionId) => !dashboardDraft.enabledSections[sectionId]
                        ) && (
                          <div className="operations-dashboard-preview-empty">
                            No feature sections enabled.
                          </div>
                        )}
                        <div className="operations-dashboard-preview-pinned is-utility">
                          Why Choose Sasso Pro · Salon Operations <small>PINNED</small>
                        </div>
                      </div>
                      <p className="operations-dashboard-hidden">
                        Hidden sections:{' '}
                        {dashboardDraft.sectionOrder
                          .filter((sectionId) => !dashboardDraft.enabledSections[sectionId])
                          .map((sectionId) => (
                            dashboardSectionChoices.find(
                              (choice) => choice.id === sectionId
                            )?.name
                          ))
                          .filter(Boolean)
                          .join(', ') || 'None'}
                      </p>
                    </section>
                    {dashboardFeedback && (
                      <p className="operations-settings-feedback" role="status">
                        {dashboardFeedback}
                      </p>
                    )}
                    {dashboardHasUnsavedChanges && (
                      <p className="operations-dashboard-unsaved" role="status">
                        You have unsaved dashboard changes.
                      </p>
                    )}
                    {dashboardError && (
                      <p className="operations-settings-error" role="alert">{dashboardError}</p>
                    )}
                    <div className="operations-dashboard-actions">
                      <button
                        type="button"
                        className="operations-secondary-button"
                        disabled={dashboardWorking}
                        onClick={restoreDefaultDashboard}
                      >
                        Restore default layout
                      </button>
                      <button
                        type="submit"
                        className="operations-primary-button"
                        disabled={dashboardWorking || !dashboardHasUnsavedChanges}
                      >
                        {dashboardWorking ? 'Saving…' : 'Save'}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="operations-muted">
                    The salon owner or a manager configures the dashboard for everyone.
                  </p>
                )}
              </form>

              {communications.canManage ? (
                <form className="operations-settings-card" onSubmit={saveCommunications}>
                  <div className="operations-settings-heading">
                    <div className="eyebrow">CANCELLATION DELIVERY</div>
                    <h2>Configurable email and text providers</h2>
                    <p>
                      In-app cancellation notices remain active even when provider delivery is off.
                      Provider credentials are stored as Forge secrets.
                    </p>
                  </div>

                  <div className="operations-preference-fields">
                    <label>
                      Email delivery
                      <select
                        value={communications.emailEnabled ? communications.emailProvider : 'none'}
                        onChange={(event) => {
                          const provider = event.target.value;
                          setCommunications({
                            ...communications,
                            emailEnabled: provider !== 'none',
                            emailProvider: provider,
                          });
                        }}
                      >
                        <option value="none">Disabled — in-app only</option>
                        <option value="resend">Resend</option>
                      </select>
                    </label>
                    <label>
                      Text delivery
                      <select
                        value={communications.smsEnabled ? communications.smsProvider : 'none'}
                        onChange={(event) => {
                          const provider = event.target.value;
                          setCommunications({
                            ...communications,
                            smsEnabled: provider !== 'none',
                            smsProvider: provider,
                          });
                        }}
                      >
                        <option value="none">Disabled — in-app only</option>
                        <option value="twilio">Twilio</option>
                      </select>
                    </label>
                  </div>

                  {communications.emailEnabled && (
                    <>
                      <label className="operations-communication-field">
                        Resend verified sender email
                        <input
                          type="email"
                          value={communications.resendFromEmail}
                          placeholder="cancellations@yourdomain.com"
                          onChange={(event) => setCommunications({
                            ...communications,
                            resendFromEmail: event.target.value,
                          })}
                        />
                      </label>
                      <label className="operations-communication-field">
                        Resend API key
                        <input
                          type="password"
                          value={resendApiKey}
                          placeholder={communications.hasResendKey ? 'Stored — enter to replace' : 'Paste Resend API key'}
                          onChange={(event) => setResendApiKey(event.target.value)}
                        />
                      </label>
                    </>
                  )}

                  {communications.smsEnabled && (
                    <>
                      <label className="operations-communication-field">
                        Twilio sender number
                        <input
                          type="tel"
                          value={communications.twilioFromNumber}
                          placeholder="+15551234567"
                          onChange={(event) => setCommunications({
                            ...communications,
                            twilioFromNumber: event.target.value,
                          })}
                        />
                      </label>
                      <label className="operations-communication-field">
                        Twilio Account SID
                        <input
                          type="password"
                          value={twilioAccountSid}
                          placeholder={communications.hasTwilioAccountSid ? 'Stored — enter to replace' : 'Paste Account SID'}
                          onChange={(event) => setTwilioAccountSid(event.target.value)}
                        />
                      </label>
                      <label className="operations-communication-field">
                        Twilio Auth Token
                        <input
                          type="password"
                          value={twilioAuthToken}
                          placeholder={communications.hasTwilioAuthToken ? 'Stored — enter to replace' : 'Paste Auth Token'}
                          onChange={(event) => setTwilioAuthToken(event.target.value)}
                        />
                      </label>
                    </>
                  )}

                  {communicationsError && (
                    <p className="operations-settings-error" role="alert">{communicationsError}</p>
                  )}
                  {communicationsFeedback && (
                    <p className="operations-settings-feedback" role="status">{communicationsFeedback}</p>
                  )}
                  <button
                    type="submit"
                    className="operations-primary-button"
                    disabled={communicationsWorking}
                  >
                    {communicationsWorking ? 'Saving delivery settings…' : 'Save delivery settings'}
                  </button>
                </form>
              ) : (
                <p className="operations-muted">
                  The salon owner or a manager configures email and text delivery.
                </p>
              )}

              <section className="operations-connected-accounts">
                <div className="operations-settings-heading">
                  <div className="eyebrow">CONNECTED ACCOUNTS</div>
                  <h2>Services for your salon</h2>
                  <p>Future integrations will appear here. Nothing is connected right now.</p>
                </div>
                <article className="operations-connected-card">
                  <div className="operations-square-mark" aria-hidden="true">S</div>
                  <div className="operations-connected-details">
                    <div className="operations-connected-title">
                      <h3>Square</h3>
                      <span>Potential partnership</span>
                    </div>
                    <p>
                      Potential partnership for payment method option synching with the system
                    </p>
                    <div className="operations-connected-status">
                      <span />
                      Not connected
                    </div>
                  </div>
                  <button type="button" disabled className="operations-connect-button">
                    Not available yet
                  </button>
                </article>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default SalonOperationsPage;

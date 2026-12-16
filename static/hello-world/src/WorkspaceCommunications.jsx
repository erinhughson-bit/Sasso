import React, { useState } from 'react';
import './WorkspaceCommunications.css';

function WorkspaceCommunications({
  messages,
  notifications,
  onMarkMessageRead,
  onSendReply,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
}) {
  const [activePanel, setActivePanel] = useState('');
  const [replyDrafts, setReplyDrafts] = useState({});
  const [rovoWorkingId, setRovoWorkingId] = useState('');
  const [rovoFeedback, setRovoFeedback] = useState(null);
  const unreadMessageCount = messages.filter((message) => !message.isRead).length;
  const unreadNotificationCount = notifications.filter((notification) => !notification.isRead).length;

  const togglePanel = (panel) => {
    setActivePanel((currentPanel) => currentPanel === panel ? '' : panel);
  };

  const sendReply = (event, message) => {
    event.preventDefault();
    const reply = (replyDrafts[message.id] || '').trim();
    if (!reply) {
      return;
    }
    onSendReply(message.id, reply);
    setReplyDrafts((currentDrafts) => ({ ...currentDrafts, [message.id]: '' }));
  };

  const draftWithRovo = async (message) => {
    setRovoWorkingId(message.id);
    setRovoFeedback(null);
    try {
      const { rovo } = await import('@forge/bridge');
      if (!(await rovo.isEnabled())) {
        setRovoFeedback({
          messageId: message.id,
          isError: true,
          text: 'Rovo is not enabled for this Jira site.',
        });
        return;
      }
      await rovo.open({
        type: 'forge',
        agentName: 'Sasso Reply Assistant',
        agentKey: 'sasso-reply-assistant',
        prompt: [
          'Draft one concise, warm, professional reply to this salon client message.',
          'Do not send the reply. Do not invent availability, prices, policies, or promises.',
          `Client: ${message.clientName}`,
          `Subject: ${message.subject}`,
          `Message: ${message.body}`,
        ].join('\n'),
      });
      setRovoFeedback({
        messageId: message.id,
        isError: false,
        text: 'Rovo opened with this message. Review the draft there, then copy and edit it before sending.',
      });
    } catch (requestError) {
      setRovoFeedback({
        messageId: message.id,
        isError: true,
        text: requestError && requestError.message
          ? `Could not open Rovo: ${requestError.message}`
          : 'Could not open Rovo. Use this feature from the installed Jira app with Rovo enabled.',
      });
    } finally {
      setRovoWorkingId('');
    }
  };

  return (
    <div className="workspace-communications">
      <button
        type="button"
        className={`workspace-topbar-button ${activePanel === 'inbox' ? 'is-active' : ''}`}
        onClick={() => togglePanel('inbox')}
        aria-expanded={activePanel === 'inbox'}
        aria-label={`Client inbox${unreadMessageCount ? `, ${unreadMessageCount} unread` : ''}`}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M3.5 4.5h13v11h-13zM4 5l6 5 6-5" />
        </svg>
        <span>Inbox</span>
        {unreadMessageCount > 0 && <span className="workspace-count-badge">{unreadMessageCount}</span>}
      </button>
      <button
        type="button"
        className={`workspace-topbar-button workspace-bell-button ${activePanel === 'notifications' ? 'is-active' : ''}`}
        onClick={() => togglePanel('notifications')}
        aria-expanded={activePanel === 'notifications'}
        aria-label={`Notifications${unreadNotificationCount ? `, ${unreadNotificationCount} unread` : ''}`}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M15.5 8a5.5 5.5 0 0 0-11 0c0 6-2 6-2 7.5h15C17.5 14 15.5 14 15.5 8ZM8 18h4" />
        </svg>
        <span className="visually-hidden">Notifications</span>
        {unreadNotificationCount > 0 && (
          <span className="workspace-count-badge">{unreadNotificationCount}</span>
        )}
      </button>

      {activePanel === 'inbox' && (
        <section className="workspace-topbar-panel" aria-label="Client inbox">
          <header className="workspace-panel-heading">
            <div>
              <span className="eyebrow">CLIENT MESSAGES</span>
              <h2>Inbox</h2>
            </div>
            <button type="button" onClick={() => setActivePanel('')} aria-label="Close inbox">×</button>
          </header>
          <p className="workspace-panel-note">
            Sample conversations for this preview. Rovo uses a message only when selected; replies are never sent automatically.
          </p>
          {messages.length ? (
            <div className="workspace-message-list">
              {messages.map((message) => (
                <article className={`workspace-message-card ${message.isRead ? '' : 'is-unread'}`} key={message.id}>
                  <div className="workspace-message-heading">
                    <div>
                      <strong>{message.clientName}</strong>
                      <span>{message.subject}</span>
                    </div>
                    {!message.isRead && <span className="workspace-unread-label">NEW</span>}
                  </div>
                  <p>{message.body}</p>
                  {message.replies.map((reply, index) => (
                    <p className="workspace-message-reply" key={`${message.id}-reply-${index}`}>
                      <strong>Salon reply:</strong> {reply}
                    </p>
                  ))}
                  <div className="workspace-message-actions">
                    {!message.isRead && (
                      <button type="button" onClick={() => onMarkMessageRead(message.id)}>
                        Mark read
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => draftWithRovo(message)}
                      disabled={rovoWorkingId === message.id}
                    >
                      {rovoWorkingId === message.id ? 'Opening Rovo…' : 'Draft with Rovo'}
                    </button>
                  </div>
                  {rovoFeedback && rovoFeedback.messageId === message.id && (
                    <p
                      className={`workspace-rovo-feedback ${rovoFeedback.isError ? 'is-error' : ''}`}
                      role={rovoFeedback.isError ? 'alert' : 'status'}
                    >
                      {rovoFeedback.text}
                    </p>
                  )}
                  <form onSubmit={(event) => sendReply(event, message)}>
                    <label className="visually-hidden" htmlFor={`reply-${message.id}`}>
                      Reply to {message.clientName}
                    </label>
                    <textarea
                      id={`reply-${message.id}`}
                      value={replyDrafts[message.id] || ''}
                      onChange={(event) => setReplyDrafts({
                        ...replyDrafts,
                        [message.id]: event.target.value,
                      })}
                      rows="2"
                      placeholder="Write a preview reply"
                    />
                    <button type="submit" disabled={!(replyDrafts[message.id] || '').trim()}>
                      Send preview reply
                    </button>
                  </form>
                </article>
              ))}
            </div>
          ) : (
            <p className="workspace-empty-message">No client messages yet.</p>
          )}
        </section>
      )}

      {activePanel === 'notifications' && (
        <section className="workspace-topbar-panel" aria-label="Notifications">
          <header className="workspace-panel-heading">
            <div>
              <span className="eyebrow">SALON ACTIVITY</span>
              <h2>Notifications</h2>
            </div>
            <button type="button" onClick={() => setActivePanel('')} aria-label="Close notifications">
              ×
            </button>
          </header>
          <div className="workspace-notification-tools">
            <p>Collaboration updates, booking requests, product reservations, and class sign-ups.</p>
            {unreadNotificationCount > 0 && (
              <button type="button" onClick={onMarkAllNotificationsRead}>Mark all read</button>
            )}
          </div>
          {notifications.length ? (
            <div className="workspace-notification-list">
              {notifications.map((notification) => (
                <button
                  type="button"
                  className={`workspace-notification ${notification.isRead ? '' : 'is-unread'}`}
                  key={notification.id}
                  onClick={() => onMarkNotificationRead(notification.id)}
                >
                  <span className={`workspace-notification-icon is-${notification.type}`} aria-hidden="true">
                    {notification.type === 'collaboration'
                      ? '✦'
                      : notification.type === 'class-signup'
                        ? 'C'
                        : notification.type === 'retail-reservation'
                          ? 'R'
                          : 'B'}
                  </span>
                  <span className="workspace-notification-copy">
                    <strong>{notification.title}</strong>
                    <span>{notification.detail}</span>
                    <small>{new Date(notification.createdAt).toLocaleString()}</small>
                  </span>
                  {!notification.isRead && <span className="workspace-notification-dot" aria-label="Unread" />}
                </button>
              ))}
            </div>
          ) : (
            <p className="workspace-empty-message">
              Collaboration updates, booking requests, and class sign-ups will appear here.
            </p>
          )}
          <p className="workspace-panel-note">
            Notifications reflect actions in this browser preview and are not saved or sent.
          </p>
        </section>
      )}
    </div>
  );
}

export default WorkspaceCommunications;

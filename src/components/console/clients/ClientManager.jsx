import React, { useState, useEffect, useMemo } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  X,
  Save,
  RotateCcw,
  CalendarCheck2,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Clock,
  UserCheck,
  ArrowUpRight,
} from 'lucide-react';
import { db } from '../../../firebaseClient';
import {
  CLIENT_STATUS_OPTIONS,
  updateClientRecord,
} from '../../../services/clientService';

const LEAD_SOURCE_OPTIONS = [
  'Word of Mouth / Referral',
  'Website',
  'Google Search',
  'Social Media',
  'Event / Live Show',
  'Repeat Client',
  'Direct Outreach',
  'Other',
];

// Status buckets for the Lifetime Bookings summary
const BOOKED_STATUSES = new Set(['Confirmed', 'Completed']);
const PENDING_STATUSES = new Set(['New Inquiry', 'New Request']);
const EXCLUDED_STATUSES = new Set(['Canceled', 'Rejected']);


/**
 * Formats a Firestore Timestamp into a compact Pacific local date/time string.
 */
function formatTimestamp(ts) {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  return ts.toDate().toLocaleString('en-US', {
    timeZone: 'America/Los_Angeles',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Formats a Firestore Timestamp, Date, or ISO string as Pacific YYYY-MM-DD
 * so Lead dates align cleanly with Booking eventDate values.
 */
function formatShortDate(value) {
  if (!value) return 'Date TBD';
  const dateObj =
    typeof value.toDate === 'function' ? value.toDate() : new Date(value);
  if (Number.isNaN(dateObj.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dateObj);
}


/**
 * Maps client status to its global CSS pill modifier.
 */
function getClientStatusPillClass(status) {
  switch (status) {
    case 'VIP':
      return 'client-status-pill client-status-pill--vip';
    case 'Do Not Book':
      return 'client-status-pill client-status-pill--dnb';
    default:
      return 'client-status-pill client-status-pill--active';
  }
}

/**
 * Builds an editable form snapshot from a client document.
 */
function buildDraftFromClient(client) {
  return {
    firstName: client?.firstName || '',
    lastName: client?.lastName || '',
    organization: client?.organization || '',
    email: client?.email || '',
    phone: client?.phone || '',
    status: client?.status || 'Active',
    leadSource: client?.leadSource || '',
    leadSourceDetails: client?.leadSourceDetails || '',
    notes: client?.notes || '',
  };
}

/**
 * In-place right-column Client Manager card.
 * Mirrors LeadManager's pinned header, scrollable body, and sticky footer.
 */
export default function ClientManager({
  env = 'test',
  client = null,
  currentUserEmail = '',
  onClose,
  onNavigateToRecord,
}) {
  const [draft, setDraft] = useState(() => buildDraftFromClient(client));
  const [saveState, setSaveState] = useState('idle'); // idle | saving | success | error
  const [saveMessage, setSaveMessage] = useState('');

  const [linkedBookings, setLinkedBookings] = useState([]);
  const [linkedLeads, setLinkedLeads] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Sync draft whenever a different client is selected or updated in Firestore
  useEffect(() => {
    if (!client) return;
    setDraft(buildDraftFromClient(client));
    setSaveState('idle');
    setSaveMessage('');
  }, [client]);

  // Lazy-fetch linked Bookings and Leads when a client is selected
  useEffect(() => {
    if (!client) {
      setLinkedBookings([]);
      setLinkedLeads([]);
      return;
    }

    let isMounted = true;
    const bookingIds = Array.isArray(client.bookingIds) ? client.bookingIds : [];
    const leadIds = Array.isArray(client.leadIds) ? client.leadIds : [];

    if (bookingIds.length === 0 && leadIds.length === 0) {
      setLinkedBookings([]);
      setLinkedLeads([]);
      setHistoryLoading(false);
      return;
    }

    const bookingsCol = env === 'test' ? 'bookings_test' : 'bookings';
    const leadsCol = env === 'test' ? 'leads_test' : 'leads';

    async function loadHistory() {
      setHistoryLoading(true);
      try {
        const [bookingSnaps, leadSnaps] = await Promise.all([
          Promise.all(bookingIds.map((id) => getDoc(doc(db, bookingsCol, id)))),
          Promise.all(leadIds.map((id) => getDoc(doc(db, leadsCol, id)))),
        ]);

        if (!isMounted) return;

        setLinkedBookings(
          bookingSnaps
            .filter((snap) => snap.exists())
            .map((snap) => ({ id: snap.id, ...snap.data() })),
        );

        setLinkedLeads(
          leadSnaps
            .filter((snap) => snap.exists())
            .map((snap) => ({ id: snap.id, ...snap.data() })),
        );
      } catch (error) {
        console.error('Failed to load client history:', error);
      } finally {
        if (isMounted) setHistoryLoading(false);
      }
    }

    loadHistory();
    return () => {
      isMounted = false;
    };
  }, [client, env]);

  const isDirty = useMemo(() => {
    if (!client) return false;
    const baseline = buildDraftFromClient(client);
    return Object.keys(baseline).some((key) => draft[key] !== baseline[key]);
  }, [client, draft]);

  if (!client) return null;

  const bookingStats = useMemo(() => {
    let booked = 0;
    let inPipeline = 0;
    let pending = 0;

    linkedBookings.forEach((bk) => {
      const status = bk.eventStatus || 'New Inquiry';
      if (EXCLUDED_STATUSES.has(status)) return;
      if (BOOKED_STATUSES.has(status)) {
        booked += 1;
      } else if (PENDING_STATUSES.has(status)) {
        pending += 1;
      } else {
        inPipeline += 1;
      }
    });

    return { booked, inPipeline, pending };
  }, [linkedBookings]);

  const fullName =
    [client.firstName, client.lastName].filter(Boolean).join(' ') || 'Unnamed Client';
  const isSaving = saveState === 'saving';

  const handleChange = (e) => {
    const { name, value } = e.target;
    setDraft((prev) => ({ ...prev, [name]: value }));
    if (saveState !== 'idle') {
      setSaveState('idle');
      setSaveMessage('');
    }
  };

  const handleReset = () => {
    setDraft(buildDraftFromClient(client));
    setSaveState('idle');
    setSaveMessage('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!draft.firstName.trim()) {
      setSaveState('error');
      setSaveMessage('First name is required.');
      return;
    }

    if (!draft.email.trim() && !draft.phone.trim()) {
      setSaveState('error');
      setSaveMessage('Client must have at least an email address or phone number.');
      return;
    }

    setSaveState('saving');
    setSaveMessage('');

    try {
      await updateClientRecord(env, client.id, draft, currentUserEmail || 'admin');
      setSaveState('success');
      setSaveMessage('Client profile updated.');
    } catch (error) {
      console.error('Failed to update client:', error);
      setSaveState('error');
      setSaveMessage(error.message || 'Failed to save client changes.');
    }
  };

  return (
    <div className="lead-manager-card">
      {/* Pinned Header (Unified 3-Row Layout matching LeadManager) */}
      <div className="lead-manager-header">
        <div className="lead-manager-header-main">
          <h3 className="forum lead-manager-title">
            Client <span className="section-heading-accent">Manager</span>
          </h3>
          <p className="lead-manager-identity">
            <span className="lead-manager-identity-name">{fullName}</span>
            <span className="lead-manager-identity-sep">·</span>
            <span className="lead-manager-code">{client.clientId || client.id}</span>
          </p>
          <div className="lead-manager-pills">
            <span className={getClientStatusPillClass(draft.status)}>
              {draft.status}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          className="btn-console-action shrink-0"
          title="Close Client Manager and return to Add Client"
        >
          <X className="lead-btn-icon" />
          <span>Add Client</span>
        </button>
      </div>

      {/* Scrollable Middle Content */}
      <div className="lead-manager-scroll-body console-scroll">
        <form
          id="client-manager-form"
          onSubmit={handleSave}
          className="lead-manager-form"
          noValidate
        >
          {/* Name */}
          <div className="intake-row-2col">
            <div>
              <label htmlFor="cm-firstName" className="drawer-label">
                First Name *
              </label>
              <input
                id="cm-firstName"
                name="firstName"
                type="text"
                value={draft.firstName}
                onChange={handleChange}
                disabled={isSaving}
                className="drawer-input"
              />
            </div>

            <div>
              <label htmlFor="cm-lastName" className="drawer-label">
                Last Name
              </label>
              <input
                id="cm-lastName"
                name="lastName"
                type="text"
                value={draft.lastName}
                onChange={handleChange}
                disabled={isSaving}
                className="drawer-input"
              />
            </div>
          </div>

          {/* Organization */}
          <div>
            <label htmlFor="cm-organization" className="drawer-label">
              Organization / Venue
            </label>
            <input
              id="cm-organization"
              name="organization"
              type="text"
              value={draft.organization}
              onChange={handleChange}
              placeholder="Company, school, or venue name"
              disabled={isSaving}
              className="drawer-input"
            />
          </div>

          {/* Contact Channels */}
          <div className="intake-row-2col">
            <div>
              <label htmlFor="cm-email" className="drawer-label">
                Email
              </label>
              <input
                id="cm-email"
                name="email"
                type="email"
                value={draft.email}
                onChange={handleChange}
                disabled={isSaving}
                className="drawer-input"
              />
            </div>

            <div>
              <label htmlFor="cm-phone" className="drawer-label">
                Phone
              </label>
              <input
                id="cm-phone"
                name="phone"
                type="tel"
                value={draft.phone}
                onChange={handleChange}
                disabled={isSaving}
                className="drawer-input"
              />
            </div>
          </div>

          {/* Status & Lead Source */}
          <div className="intake-row-2col">
            <div>
              <label htmlFor="cm-status" className="drawer-label">
                Client Status
              </label>
              <select
                id="cm-status"
                name="status"
                value={draft.status}
                onChange={handleChange}
                disabled={isSaving}
                className="drawer-input"
              >
                {CLIENT_STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cm-leadSource" className="drawer-label">
                Lead Source
              </label>
              <select
                id="cm-leadSource"
                name="leadSource"
                value={draft.leadSource}
                onChange={handleChange}
                disabled={isSaving}
                className="drawer-input"
              >
                <option value="">Select source...</option>
                {LEAD_SOURCE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Source Details */}
          <div>
            <label htmlFor="cm-leadSourceDetails" className="drawer-label">
              Source Details
            </label>
            <input
              id="cm-leadSourceDetails"
              name="leadSourceDetails"
              type="text"
              value={draft.leadSourceDetails}
              onChange={handleChange}
              disabled={isSaving}
              className="drawer-input"
            />
          </div>

          {/* Client Notes */}
          <div>
            <label htmlFor="cm-notes" className="drawer-label">
              Client Notes
            </label>
            <textarea
              id="cm-notes"
              name="notes"
              rows={2}
              value={draft.notes}
              onChange={handleChange}
              placeholder="Persistent preferences across events..."
              disabled={isSaving}
              className="drawer-input drawer-textarea intake-textarea--compact"
            />
          </div>
        </form>

        {/* Feedback Banners */}
        {saveState === 'success' && (
          <div className="intake-alert intake-alert--success" role="status">
            <CheckCircle2 className="lead-alert-icon" />
            <span>{saveMessage}</span>
          </div>
        )}

        {saveState === 'error' && (
          <div className="intake-alert intake-alert--error" role="alert">
            <AlertCircle className="lead-alert-icon" />
            <span>{saveMessage}</span>
          </div>
        )}

        {/* Lifetime Bookings History */}
        <div className="lead-manager-panel">
          <h4 className="client-history-heading">
            <CalendarCheck2 className="client-history-icon" />
            <span>
              Lifetime Bookings: {bookingStats.booked}
              {bookingStats.inPipeline > 0 ? ` · ${bookingStats.inPipeline} In Pipeline` : ''}
              {bookingStats.pending > 0 ? ` · ${bookingStats.pending} Pending` : ''}
            </span>
          </h4>

          {historyLoading ? (
            <p className="lead-manager-muted">Loading history...</p>
          ) : linkedBookings.length === 0 ? (
            <p className="lead-manager-muted">No linked bookings yet.</p>
          ) : (
            <div className="client-history-list">
              {linkedBookings.map((bk) => (
                <button
                  key={bk.id}
                  type="button"
                  onClick={() => onNavigateToRecord?.('events', bk.id)}
                  className="client-history-item client-history-item--interactive"
                  title="Open this booking in Event Management"
                >
                  <div className="client-history-line">
                    <span className="client-history-date">
                      {bk.eventDate || 'Date TBD'}
                    </span>
                    <span className="client-history-sep">·</span>
                    <span className="client-history-label">
                      {bk.eventType || bk.eventName || 'Untitled Event'}
                    </span>
                  </div>
                  <div className="client-history-actions">
                    <span className="client-history-badge">
                      {bk.eventStatus || 'New'}
                    </span>
                    <ArrowUpRight className="client-history-link-icon" aria-hidden="true" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Linked Leads History */}
        <div className="lead-manager-panel">
          <h4 className="client-history-heading">
            <Sparkles className="client-history-icon" />
            <span>Linked Leads ({linkedLeads.length})</span>
          </h4>

          {historyLoading ? (
            <p className="lead-manager-muted">Loading history...</p>
          ) : linkedLeads.length === 0 ? (
            <p className="lead-manager-muted">No linked leads recorded.</p>
          ) : (
            <div className="client-history-list">
              {linkedLeads.map((ld) => (
                <button
                  key={ld.id}
                  type="button"
                  onClick={() => onNavigateToRecord?.('leads', ld.id)}
                  className="client-history-item client-history-item--interactive"
                  title="Open this lead in Lead Management"
                >
                  <div className="client-history-line">
                    <span className="client-history-date">
                      {formatShortDate(ld.dateReceived || ld.createdAt)}
                    </span>
                    <span className="client-history-sep">·</span>
                    <span className="client-history-code">
                      {ld.leadId || ld.id}
                    </span>
                  </div>
                  <div className="client-history-actions">
                    <span className="client-history-badge client-history-badge--lead">
                      {ld.status || 'New'}
                    </span>
                    <ArrowUpRight className="client-history-link-icon" aria-hidden="true" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Audit Metadata */}
        <div className="client-audit-meta">
          <div className="client-audit-row">
            <Clock className="client-audit-icon" />
            <span>
              Created {formatTimestamp(client.createdAt)}
              {client.createdBy ? ` by ${client.createdBy}` : ''}
            </span>
          </div>
          <div className="client-audit-row">
            <UserCheck className="client-audit-icon" />
            <span>
              Updated {formatTimestamp(client.updatedAt)}
              {client.updatedBy ? ` by ${client.updatedBy}` : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Sticky Footer */}
      <div className="lead-manager-footer">
        <div className="client-manager-footer-row">
          <span
            className={`client-manager-dirty ${isDirty ? 'client-manager-dirty--unsaved' : ''
              }`}
          >
            {isDirty ? 'Unsaved changes' : 'Up to date'}
          </span>

          <div className="client-manager-footer-btns">
            {isDirty && (
              <button
                type="button"
                onClick={handleReset}
                disabled={isSaving}
                className="btn-console-action"
              >
                <RotateCcw className="lead-btn-icon" />
                <span>Reset</span>
              </button>
            )}

            <button
              type="submit"
              form="client-manager-form"
              disabled={isSaving || !isDirty}
              className="gold-button lead-manager-action-btn"
            >
              <Save className="lead-btn-icon" />
              <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

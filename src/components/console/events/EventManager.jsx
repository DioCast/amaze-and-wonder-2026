import React, { useState, useEffect } from 'react';
import { X, Save } from 'lucide-react';
import { auth } from '../../../firebaseClient';
import { updateBooking } from '../../../services/eventService';
import {
  upsertClientFromContact,
  appendBookingToClient,
} from '../../../services/clientService';
import ClientStatusBadge from '../shared/ClientStatusBadge';
import {
  getAllowedBookingStatusOptions,
  getTicketStatusPillClass,
} from '../../../constants/bookingOptions';
import {
  resolveActiveUserName,
  createAuditHistoryEntry,
} from '../../../utils/auditUtils';
import {
  resolveInitialIsTicketed,
  resolveInitialTicketStatus,
  buildBookingAudit,
} from '../../../utils/bookingAudit';
import EventContactDetails from './EventContactDetails';
import EventCoreDetails from './EventCoreDetails';
import EventFinancialDetails from './EventFinancialDetails';
import EventOtherDetails from './EventOtherDetails';

export default function EventManager({
  onClose,
  eventData,
  env = 'test',
  onNavigateToRecord,
  clientStatus = null,
}) {

  // 1. ALL State Hooks must go here at the very top (strictly before any early return)
  const [showHistory, setShowHistory] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Top-Level State Hooks for core workflow status, publishing, and audit note
  const [eventStatus, setEventStatus] = useState(eventData?.eventStatus || 'New Inquiry');
  const [isPublished, setIsPublished] = useState(Boolean(eventData?.isPublished));
  const [auditNote, setAuditNote] = useState('');

  // Client Contact & Attribution States
  const [firstName, setFirstName] = useState(eventData?.firstName || '');
  const [lastName, setLastName] = useState(eventData?.lastName || '');
  const [eventDate, setEventDate] = useState(eventData?.eventDate || '');
  const [eventSize, setEventSize] = useState(eventData?.eventSize || '');
  const [clientPhone, setClientPhone] = useState(eventData?.clientPhone || '');
  const [clientEmail, setClientEmail] = useState(eventData?.clientEmail || '');
  const [leadSource, setLeadSource] = useState(eventData?.leadSource || '');
  const [leadSourceDetails, setLeadSourceDetails] = useState(eventData?.leadSourceDetails || '');

  // Event Core Details States
  const [eventTime, setEventTime] = useState(eventData?.eventTime || '');
  const [eventTitle, setEventTitle] = useState(eventData?.eventTitle || '');
  const [eventType, setEventType] = useState(eventData?.eventType || '');
  const [eventVenueName, setEventVenueName] = useState(eventData?.eventVenueName || '');
  const [eventVenueAddress, setEventVenueAddress] = useState(eventData?.eventVenueAddress || '');

  // Financial States
  const [quotedPrice, setQuotedPrice] = useState(eventData?.eventQuotePrice || '');
  const [agreedPrice, setAgreedPrice] = useState(eventData?.eventAgreedPrice || '');
  const [paidBalance, setPaidBalance] = useState(eventData?.eventPaidBalance || '');
  const [depositRequired, setDepositRequired] = useState(eventData?.eventDeposit || '');
  const [isDepositSatisfiedChecked, setIsDepositSatisfied] = useState(eventData?.isDepositSatisfied || false);

  // Other Details & Ticketing States
  const [imageURL, setImageURL] = useState(eventData?.imageURL || '');
  const [isTicketed, setIsTicketed] = useState(() => resolveInitialIsTicketed(eventData));
  const [ticketURL, setTicketURL] = useState(eventData?.ticketURL || '');
  const [ticketPrice, setTicketPrice] = useState(eventData?.ticketPrice || '');
  const [ticketStatus, setTicketStatus] = useState(() =>
    resolveInitialTicketStatus(eventData, resolveInitialIsTicketed(eventData))
  );
  const [eventOverview, setEventOverview] = useState(eventData?.eventOverview || '');

  // Sync local form state whenever a different event record is selected
  useEffect(() => {
    if (eventData) {
      const hydratedIsTicketed = resolveInitialIsTicketed(eventData);

      setEventStatus(eventData.eventStatus || 'New Inquiry');
      setIsPublished(Boolean(eventData.isPublished));
      setEventDate(eventData.eventDate || '');
      setEventSize(eventData.eventSize || '');
      setFirstName(eventData.firstName || '');
      setLastName(eventData.lastName || '');
      setClientPhone(eventData.clientPhone || '');
      setClientEmail(eventData.clientEmail || '');
      setLeadSource(eventData.leadSource || '');
      setLeadSourceDetails(eventData.leadSourceDetails || '');
      setEventTime(eventData.eventTime || '');
      setEventTitle(eventData.eventTitle || '');
      setEventType(eventData.eventType || '');
      setEventVenueName(eventData.eventVenueName || '');
      setEventVenueAddress(eventData.eventVenueAddress || '');
      setQuotedPrice(eventData.eventQuotePrice || '');
      setAgreedPrice(eventData.eventAgreedPrice || '');
      setPaidBalance(eventData.eventPaidBalance || '');
      setDepositRequired(eventData.eventDeposit || '');
      setIsDepositSatisfied(eventData.isDepositSatisfied || false);
      setImageURL(eventData.imageURL || '');
      setIsTicketed(hydratedIsTicketed);
      setTicketURL(eventData.ticketURL || '');
      setTicketPrice(eventData.ticketPrice || '');
      setTicketStatus(resolveInitialTicketStatus(eventData, hydratedIsTicketed));
      setEventOverview(eventData.eventOverview || '');
      setAuditNote(localStorage.getItem(`auditNote_${eventData.id}`) || '');
      setShowHistory(false);
    }
  }, [eventData]);

  // Persist unsaved audit-note drafts per event ID
  useEffect(() => {
    if (eventData?.id) {
      if (auditNote) {
        localStorage.setItem(`auditNote_${eventData.id}`, auditNote);
      } else {
        localStorage.removeItem(`auditNote_${eventData.id}`);
      }
    }
  }, [auditNote, eventData]);

  if (!eventData) return null;

  // Enforce transition matrix; allow legacy 'Pending' records to enter the Contacted gate
  const persistedStatus = eventData.eventStatus || 'New Inquiry';
  const allowedStatusOptions =
    persistedStatus === 'Pending'
      ? ['Pending', 'Contacted', 'Canceled']
      : getAllowedBookingStatusOptions(persistedStatus);

  const activeUser = resolveActiveUserName(auth?.currentUser);
  const { effectiveTicketStatus, finalAuditNote, updateFields } = buildBookingAudit(
    eventData,
    {
      eventStatus,
      isPublished,
      auditNote,
      firstName,
      lastName,
      clientPhone,
      clientEmail,
      leadSource,
      leadSourceDetails,
      eventTitle,
      eventType,
      eventDate,
      eventTime,
      eventSize,
      eventVenueName,
      eventVenueAddress,
      quotedPrice,
      agreedPrice,
      paidBalance,
      depositRequired,
      isDepositSatisfiedChecked,
      imageURL,
      isTicketed,
      ticketStatus,
      ticketURL,
      ticketPrice,
      eventOverview,
    }
  );

  // Persist normalized fields, trigger Client Gate on 'Contacted', and log immutable audit trail
  const handleSaveUpdate = async () => {
    if (!finalAuditNote || isSaving) return;

    setIsSaving(true);
    try {
      const nextUpdateFields = { ...updateFields };
      let createdClientId = null;

      // Contacted Client Gate: create/link Client record once when moving to Contacted
      if (eventStatus === 'Contacted' && !eventData.clientId) {
        const clientRecord = await upsertClientFromContact(env, {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: clientEmail.trim(),
          phone: clientPhone.trim(),
          leadSource,
          leadSourceDetails: leadSourceDetails.trim(),
        });
        createdClientId = clientRecord.clientId;
        nextUpdateFields.clientId = createdClientId;
      }

      const auditEntry = createAuditHistoryEntry({
        status: eventStatus,
        note: createdClientId
          ? `${finalAuditNote} (Linked Client ${createdClientId})`
          : finalAuditNote,
        user: activeUser,
      });

      await updateBooking(eventData.id, nextUpdateFields, auditEntry, env);

      if (createdClientId) {
        await appendBookingToClient(env, createdClientId, eventData.id);
      }

      localStorage.removeItem(`auditNote_${eventData.id}`);
      console.log('Database synced and history logged successfully.');
      onClose();
    } catch (error) {
      console.error('Error updating document:', error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="lead-manager-card">
      {/* Pinned Header (Unified 3-Row Layout) */}
      <div className="lead-manager-header">
        <div className="min-w-0 pr-2">
          <h3 className="forum lead-manager-title">
            Event <span className="section-heading-accent">Manager</span>
          </h3>
          <p className="text-xs text-gray-300 mt-1 flex items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 shrink-0">
              <span className="font-semibold text-white">
                {[firstName, lastName].filter(Boolean).join(' ') || 'Client Name TBD'}
              </span>
              <ClientStatusBadge status={clientStatus} />
            </span>
            <span className="text-gray-500 shrink-0">·</span>
            <span className="truncate min-w-0">{eventTitle || 'Event Title TBD'}</span>
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="status-pill status-pill--booking">
              {eventStatus}
            </span>
            {isPublished && (
              <span className="status-pill status-pill--published">
                Published
              </span>
            )}
            {isTicketed && effectiveTicketStatus && (
              <span className={getTicketStatusPillClass(effectiveTicketStatus)}>
                {effectiveTicketStatus}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          className="btn-console-action shrink-0"
          title="Close Event Manager and return to Manual Booking Intake"
        >
          <X className="lead-btn-icon" />
          <span>Manual Entry</span>
        </button>
      </div>


      {/* Scrollable Middle Body (Base Form + Sliding History Overlay) */}
      <div className="flex-1 min-h-0 relative overflow-hidden">
        {/* A. Standard Form Fields */}
        <div
          className={`event-manager-form-pane console-scroll 
            ${showHistory ? 'event-manager-form-pane--hidden-mobile' :
              ''}`}>
          {eventData.rawMessage && (
            <div className="lead-manager-panel mb-4">
              <span className="lead-manager-section-label">AI Intake Source</span>
              <p className="lead-manager-copy">"{eventData.rawMessage}"</p>
            </div>
          )}


          <EventContactDetails
            bookingId={eventData.id}
            clientId={eventData.clientId || ''}
            leadId={eventData.leadId || ''}
            firstName={firstName} setFirstName={setFirstName}
            lastName={lastName} setLastName={setLastName}
            clientPhone={clientPhone} setClientPhone={setClientPhone}
            clientEmail={clientEmail} setClientEmail={setClientEmail}
            requestDate={eventData.createdAt}
            leadSource={leadSource} setLeadSource={setLeadSource}
            leadSourceDetails={leadSourceDetails} setLeadSourceDetails={setLeadSourceDetails}
            intakeChannel={eventData.intakeChannel || ''}
            onNavigateToRecord={onNavigateToRecord}
          />


          <EventCoreDetails
            eventTitle={eventTitle} setEventTitle={setEventTitle}
            eventType={eventType} setEventType={setEventType}
            eventDate={eventDate} setEventDate={setEventDate}
            eventTime={eventTime} setEventTime={setEventTime}
            eventSize={eventSize} setEventSize={setEventSize}
            eventVenueName={eventVenueName} setEventVenueName={setEventVenueName}
            eventVenueAddress={eventVenueAddress} setEventVenueAddress={setEventVenueAddress}
            isPublished={isPublished} setIsPublished={setIsPublished}
          />

          <EventFinancialDetails
            quotedPrice={quotedPrice} setQuotedPrice={setQuotedPrice}
            agreedPrice={agreedPrice} setAgreedPrice={setAgreedPrice}
            paidBalance={paidBalance} setPaidBalance={setPaidBalance}
            depositRequired={depositRequired} setDepositRequired={setDepositRequired}
            isDepositSatisfiedChecked={isDepositSatisfiedChecked} setIsDepositSatisfied={setIsDepositSatisfied}
          />

          <EventOtherDetails
            imageURL={imageURL} setImageURL={setImageURL}
            isTicketed={isTicketed} setIsTicketed={setIsTicketed}
            ticketURL={ticketURL} setTicketURL={setTicketURL}
            ticketPrice={ticketPrice} setTicketPrice={setTicketPrice}
            ticketStatus={ticketStatus} setTicketStatus={setTicketStatus}
            eventOverview={eventOverview} setEventOverview={setEventOverview}
          />
        </div>

        {/* B. Sliding Audit History Panel */}
        <div
          className={`event-manager-history-pane ${showHistory ? 'event-manager-history-pane--open' : ''
            }`}
        >
          <div className="event-manager-history-scroll console-scroll">
            <h3 className="text-[#EAB308] font-bold uppercase text-xs tracking-wider border-b border-[#333] pb-2 mb-3">
              Audit History
            </h3>

            <div className="space-y-2.5">
              {eventData.statusHistory && eventData.statusHistory.length > 0 ? (
                [...eventData.statusHistory].reverse().map((log, index) => (
                  <div key={index} className="lead-manager-history-row">
                    <div className="lead-manager-history-top">
                      <div className="lead-manager-history-badge-group">
                        <span className="status-pill status-pill--booking">
                          {log.status}
                        </span>
                        <span className="lead-manager-history-actor-inline">
                          {log.user || 'Admin'}
                        </span>
                      </div>
                      <span className="lead-manager-history-time">
                        {log.timestamp?.toDate
                          ? log.timestamp.toDate().toLocaleString('en-US', {
                            timeZone: 'America/Los_Angeles',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                          : 'Recent'}
                      </span>
                    </div>
                    <p className="lead-manager-history-note">{log.note}</p>
                  </div>
                ))
              ) : (
                <p className="lead-manager-muted">No history available for this record.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Compact Sticky Footer */}
      <div className="border-t border-[#333] bg-[#1a1a1a] flex-shrink-0">
        <div className="grid grid-cols-12 gap-2 px-3 pt-2.5 pb-2">
          <div className="col-span-5">
            <label className="drawer-label">Next Stage</label>
            <select
              value={eventStatus}
              onChange={(e) => setEventStatus(e.target.value)}
              className="drawer-input"
            >
              {allowedStatusOptions.map((stage) => (
                <option key={stage} value={stage}>
                  {stage}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-7">
            <label className="drawer-label">Audit Note</label>
            <input
              type="text"
              value={auditNote}
              onChange={(e) => setAuditNote(e.target.value)}
              placeholder="e.g., Sent quote for $800..."
              className="drawer-input"
            />
          </div>
        </div>

        <div className="event-manager-footer-actions">
          <button
            type="button"
            onClick={() => setShowHistory(!showHistory)}
            className="event-manager-history-toggle"
          >
            {showHistory ? 'Hide History' : 'View History'}
          </button>

          <button
            type="button"
            onClick={handleSaveUpdate}
            disabled={!finalAuditNote || isSaving}
            className="gold-button event-manager-save-btn"
          >
            <Save className="lead-btn-icon" />
            <span>{isSaving ? 'Saving...' : 'Save & Update'}</span>
          </button>
        </div>

      </div>

    </div>
  );
}

import React, { useState, useEffect } from 'react';
import { auth } from '../../firebaseClient';
import { updateBooking } from '../../services/eventService';
import {
  BOOKING_STATUS_OPTIONS,
  getTicketStatusPillClass,
} from '../../constants/bookingOptions';
import {
  resolveActiveUserName,
  createAuditHistoryEntry,
} from '../../utils/auditUtils';
import {
  resolveInitialIsTicketed,
  resolveInitialTicketStatus,
  buildBookingAudit,
} from '../../utils/bookingAudit';
import EventContactDetails from './EventContactDetails';
import EventCoreDetails from './EventCoreDetails';
import EventFinancialDetails from './EventFinancialDetails';
import EventOtherDetails from './EventOtherDetails';

export default function EventManager({ isOpen, onClose, eventData, env = 'prod' }) {
  // 1. ALL State Hooks must go here at the very top (strictly before any early return)
  // Drawer UI & submission states
  const [showHistory, setShowHistory] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Top-Level State Hooks for core workflow status, publishing, and audit note
  const [eventStatus, setEventStatus] = useState(eventData?.eventStatus || 'Pending');
  const [isPublished, setIsPublished] = useState(Boolean(eventData?.isPublished));
  const [auditNote, setAuditNote] = useState('');

  // Client Contact & Attribution States
  // Client Contact & Attribution States
  const [firstName, setFirstName] = useState(eventData?.firstName || '');
  const [lastName, setLastName] = useState(eventData?.lastName || '');
  const [eventDate, setEventDate] = useState(eventData?.eventDate || '');
  const [eventSize, setEventSize] = useState(eventData?.eventSize || '');
  const [clientPhone, setClientPhone] = useState(eventData?.clientPhone || '');
  const [clientEmail, setClientEmail] = useState(eventData?.clientEmail || '');
  const [leadSource, setLeadSource] = useState(eventData?.leadSource || '');
  const [leadSourceDetails, setLeadSourceDetails] = useState(eventData?.leadSourceDetails || '');

  // Event Core Details States (passed down to EventCoreDetails as props)
  const [eventTime, setEventTime] = useState(eventData?.eventTime || '');
  const [eventTitle, setEventTitle] = useState(eventData?.eventTitle || '');
  const [eventType, setEventType] = useState(eventData?.eventType || '');
  const [eventVenueName, setEventVenueName] = useState(eventData?.eventVenueName || '');
  const [eventVenueAddress, setEventVenueAddress] = useState(eventData?.eventVenueAddress || '');

  // Financial States (passed down to EventFinancialDetails as props)
  const [quotedPrice, setQuotedPrice] = useState(eventData?.eventQuotePrice || '');
  const [agreedPrice, setAgreedPrice] = useState(eventData?.eventAgreedPrice || '');
  const [paidBalance, setPaidBalance] = useState(eventData?.eventPaidBalance || '');
  const [depositRequired, setDepositRequired] = useState(eventData?.eventDeposit || '');
  const [isDepositSatisfiedChecked, setIsDepositSatisfied] = useState(eventData?.isDepositSatisfied || false);

  // Other Details & Ticketing States (passed down to EventOtherDetails as props)
  const [imageURL, setImageURL] = useState(eventData?.imageURL || '');
  const [isTicketed, setIsTicketed] = useState(() => resolveInitialIsTicketed(eventData));
  const [ticketURL, setTicketURL] = useState(eventData?.ticketURL || '');
  const [ticketPrice, setTicketPrice] = useState(eventData?.ticketPrice || '');
  const [ticketStatus, setTicketStatus] = useState(() =>
    resolveInitialTicketStatus(eventData, resolveInitialIsTicketed(eventData))
  );
  const [eventOverview, setEventOverview] = useState(eventData?.eventOverview || '');

  // Sync local form state whenever a different event record is opened in the drawer
  useEffect(() => {
    if (eventData) {
      const hydratedIsTicketed = resolveInitialIsTicketed(eventData);

      setEventStatus(eventData.eventStatus || 'Pending');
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
      // Load the draft for this specific event ID, or default to empty string
      setAuditNote(localStorage.getItem(`auditNote_${eventData.id}`) || '');
      // Force the history overlay closed when switching records
      setShowHistory(false);
    }
  }, [eventData]);

  // Persist unsaved audit-note drafts per event ID so accidental closes don't lose work
  useEffect(() => {
    if (eventData?.id) {
      if (auditNote) {
        localStorage.setItem(`auditNote_${eventData.id}`, auditNote);
      } else {
        localStorage.removeItem(`auditNote_${eventData.id}`);
      }
    }
  }, [auditNote, eventData]);

  // Automatically reset the history panel when the drawer closes
  useEffect(() => {
    if (!isOpen) {
      setShowHistory(false);
    }
  }, [isOpen]);

  // Early return strictly AFTER hooks
  if (!isOpen || !eventData) return null;

  // Delegate actor lookup and booking CDC diffing to centralized utility modules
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

  // Persist normalized fields and immutable audit trail through the eventService layer
  const handleSaveUpdate = async () => {
    if (!finalAuditNote || isSaving) return;

    setIsSaving(true);
    try {
      const auditEntry = createAuditHistoryEntry({
        status: eventStatus,
        note: finalAuditNote,
        user: activeUser,
      });

      await updateBooking(eventData.id, updateFields, auditEntry, env);

      // Clear local draft once Firestore write succeeds
      localStorage.removeItem(`auditNote_${eventData.id}`);

      console.log('Database synced and history logged successfully.');
      onClose();
    } catch (error) {
      console.error('Error updating document:', error);
    } finally {
      setIsSaving(false);
    }
  };

  // Drawer UI Render (layout and footer styles centralized in src/styles/global.css)
  return (
    <div className="drawer-backdrop">
      <div className="drawer-panel">

        {/* Header */}
        <div className="relative p-6 border-b border-[#333]">
          {/* X Button (Standard Top Right Alignment) */}
          <button
            onClick={onClose}
            className="absolute top-6 right-6 text-gray-400 hover:text-white text-xl font-bold transition-colors"
            aria-label="Close modal"
          >
            ✕
          </button>

          {/* Name Block (pr-8 prevents text overlap with the X button) */}
          <div className="flex flex-col items-start w-full pr-8">
            {/* 1st Row: Client Name */}
            <h2 className="text-xl font-bold text-white leading-tight mb-1">
              {[firstName, lastName].filter(Boolean).join(' ') || 'Client Name TBD'}
            </h2>

            {/* 2nd Row: Event Name */}
            <div className="text-sm font-medium text-gray-300 leading-snug">
              {eventTitle || 'Event Title TBD'}
            </div>

            {/* 3rd Row: Centralized Status, Visibility, and Ticketing Pills */}
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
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
        </div>

        {/* Scrollable Body (auto-fills space between header and sticky footer) */}
        <div className="flex-1 relative overflow-x-hidden">

          {/* A. The Standard Form Fields (Base Layer) */}
          <div className="absolute inset-0 p-6 overflow-y-auto drawer-scroll">

            {/* AI Source Block */}
            <div className="p-4 mb-6 bg-[#262626] rounded-md border border-[#333]">
              <span className="block mb-2 text-xs font-bold text-gray-400 uppercase">AI Intake Source</span>
              <p className="text-sm text-gray-300 font-mono break-words">
                "{eventData.rawMessage}"
              </p>
            </div>

            <EventContactDetails
              bookingId={eventData.id}
              firstName={firstName} setFirstName={setFirstName}
              lastName={lastName} setLastName={setLastName}
              clientPhone={clientPhone} setClientPhone={setClientPhone}
              clientEmail={clientEmail} setClientEmail={setClientEmail}
              requestDate={eventData.createdAt}
              leadSource={leadSource} setLeadSource={setLeadSource}
              leadSourceDetails={leadSourceDetails} setLeadSourceDetails={setLeadSourceDetails}
              intakeChannel={eventData.intakeChannel || ''}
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

          {/* B. The Sliding History Panel (Top Layer) */}
          <div
            className={`absolute inset-0 bg-[#1a1a1a] z-50 transition-transform duration-300 ease-in-out ${showHistory ? 'translate-x-0' : '-translate-x-full'}`}
          >
            <div className="p-6 h-full overflow-y-auto drawer-scroll">

              <h3 className="text-[#EAB308] font-bold uppercase text-xs tracking-wider border-b border-[#333] pb-2 mb-4">
                Audit History
              </h3>

              <div className="space-y-4">
                {eventData.statusHistory && eventData.statusHistory.length > 0 ? (
                  [...eventData.statusHistory].reverse().map((log, index) => (
                    <div key={index} className="bg-[#262626] p-3 rounded border border-[#444]">
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-xs font-bold text-gray-300">{log.user}</span>
                        <span className="text-[10px] text-gray-500">
                          {log.timestamp?.toDate ? log.timestamp.toDate().toLocaleString() : 'Recent'}
                        </span>
                      </div>
                      <span className="inline-block px-2 py-0.5 mb-2 text-[10px] font-bold text-[#854d0e] bg-[#fef08a] rounded-full">
                        {log.status}
                      </span>
                      {/* break-words and whitespace-pre-wrap force long URLs and notes to wrap properly */}
                      <p className="text-xs text-gray-400 leading-relaxed break-words whitespace-pre-wrap">
                        {log.note}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-gray-500 italic">No history available for this record.</p>
                )}
              </div>
            </div>
          </div>

        </div>

        {/* Sticky Footer */}
        <div className="drawer-footer">
          <div className="drawer-footer-controls">
            <div className="drawer-field-group">
              <label className="drawer-label">
                Next Stage
              </label>
              <select
                value={eventStatus}
                onChange={(e) => setEventStatus(e.target.value)}
                className="drawer-input"
              >
                {BOOKING_STATUS_OPTIONS.map((stage) => (
                  <option key={stage} value={stage}>
                    {stage}
                  </option>
                ))}
              </select>
            </div>

            <div className="drawer-field-group-compact">
              <label className="drawer-label">
                Audit Note
              </label>
              <textarea
                value={auditNote}
                onChange={(e) => setAuditNote(e.target.value)}
                rows="2"
                placeholder="e.g., Client renegotiated for $800 instead of $1000"
                className="drawer-input drawer-textarea"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="p-4 border-t border-[#333] flex justify-between items-center bg-[#1a1a1a]">
            <button
              onClick={() => setShowHistory(!showHistory)}
              className="text-xs font-bold text-gray-400 hover:text-[#EAB308] uppercase tracking-wider transition-colors"
            >
              {showHistory ? 'Hide History' : 'View History'}
            </button>

            <div className="flex gap-3">
              <button
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-gray-300 bg-transparent border border-[#444] rounded hover:bg-[#262626] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveUpdate}
                disabled={!finalAuditNote || isSaving}
                className={`px-4 py-2 text-sm font-medium rounded transition-colors ${finalAuditNote && !isSaving
                  ? 'bg-[#EAB308] text-black hover:bg-yellow-400'
                  : 'bg-[#333] text-gray-500 cursor-not-allowed'
                  }`}
              >
                {isSaving ? 'Saving...' : 'Save & Update'}
              </button>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
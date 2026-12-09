import React, { useState, useEffect } from 'react';
import { doc, updateDoc, arrayUnion } from 'firebase/firestore';
import { db, auth } from '../firebaseClient';
import EventContactDetails from './EventContactDetails';
import EventCoreDetails from './EventCoreDetails';
import EventFinancialDetails from './EventFinancialDetails';
import EventOtherDetails from './EventOtherDetails';

export default function EventManager({ isOpen, onClose, eventData }) {
  // 1. ALL State Hooks must go here at the very top (strictly before any early return)
  // Audit History drawer visibility
  const [showHistory, setShowHistory] = useState(false);

  // Top-Level State Hooks for core workflow status, publishing, and audit note
  const [eventStatus, setEventStatus] = useState(eventData?.eventStatus || 'Pending');
  const [isPublished, setIsPublished] = useState(Boolean(eventData?.isPublished));
  const [auditNote, setAuditNote] = useState('');

  // Client Contact Details States
  const [clientName, setClientName] = useState(eventData?.clientName || '');
  const [eventDate, setEventDate] = useState(eventData?.eventDate || '');
  const [eventSize, setEventSize] = useState(eventData?.eventSize || '');
  const [clientPhone, setClientPhone] = useState(eventData?.clientPhone || '');
  const [clientEmail, setClientEmail] = useState(eventData?.clientEmail || '');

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

  // Other Details States (passed down to EventOtherDetails as props)
  const [imageURL, setImageURL] = useState(eventData?.imageURL || '');
  const [ticketURL, setTicketURL] = useState(eventData?.ticketURL || '');
  const [ticketPrice, setTicketPrice] = useState(eventData?.ticketPrice || '');
  const [eventOverview, setEventOverview] = useState(eventData?.eventOverview || '');

  // Sync local form state whenever a different event record is opened in the drawer
  useEffect(() => {
    if (eventData) {
      setEventStatus(eventData.eventStatus || 'Pending');
      setIsPublished(Boolean(eventData.isPublished));
      setEventDate(eventData.eventDate || '');
      setEventSize(eventData.eventSize || '');
      setClientName(eventData.clientName || '');
      setClientPhone(eventData.clientPhone || '');
      setClientEmail(eventData.clientEmail || '');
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
      setTicketURL(eventData.ticketURL || '');
      setTicketPrice(eventData.ticketPrice || '');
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

  // Resolve the active Firebase Auth user for audit attribution (defaults to 'Admin')
  let activeUser = 'Admin';
  try {
    if (auth && auth.currentUser) {
      if (auth.currentUser.displayName) {
        activeUser = auth.currentUser.displayName;
      } else if (auth.currentUser.email) {
        // Isolates the prefix before the @ symbol
        const emailPrefix = auth.currentUser.email.split('@')[0];

        // Splits by periods, capitalizes each word, and joins with a space
        activeUser = emailPrefix
          .split('.')
          .map(part => part.charAt(0).toUpperCase() + part.slice(1))
          .join(' ');
      }
    }
  } catch (authError) {
    console.warn("Firebase Auth error. Defaulting to 'Admin'.");
  }

  // Detect Changes (Change Data Capture) to build an automatic audit trail entry
  const changes = [];
  // Core Status & Public Visibility
  if (eventStatus !== (eventData.eventStatus || 'Pending')) changes.push(`Status to "${eventStatus}"`);
  if (isPublished !== Boolean(eventData.isPublished)) {
    changes.push(`Publish status to "${isPublished ? 'Published' : 'Unpublished'}"`);
  }
  // Client Contact
  if (clientName !== (eventData.clientName || '' || 'Unknown')) changes.push(`Contact Name to "${clientName}"`);
  if (clientPhone !== (eventData.clientPhone || '' || 'Unknown')) changes.push(`Contact Phone to "${clientPhone}"`);
  if (clientEmail !== (eventData.clientEmail || '' || 'Unknown')) changes.push(`Contact Email to "${clientEmail}"`);
  // Event Core Details
  if (eventTitle !== (eventData.eventTitle || '' || 'TBD')) changes.push(`Event Title to "${eventTitle}"`);
  if (eventType !== (eventData.eventType || '')) changes.push(`Event Type to "${eventType}"`);
  if (eventDate !== (eventData.eventDate || '' || 'TBD')) changes.push(`Event Date to "${eventDate}"`);
  if (eventTime !== (eventData.eventTime || '' || 'TBD')) changes.push(`Event Time to "${eventTime}"`);
  if (Number(eventSize) !== (eventData.eventSize || 0)) changes.push(`Event Size to "${eventSize}"`);
  if (eventVenueName !== (eventData.eventVenueName || '')) changes.push(`Venue to "${eventVenueName}"`);
  if (eventVenueAddress !== (eventData.eventVenueAddress || '')) changes.push(`Venue Address to "${eventVenueAddress}"`);
  // Financials (Change Tracker)
  if (Number(quotedPrice) !== (eventData.eventQuotePrice || 0)) changes.push(`Quoted Price to $${quotedPrice}`);
  if (Number(agreedPrice) !== (eventData.eventAgreedPrice || 0)) changes.push(`Agreed Price to $${agreedPrice}`);

  // Dynamic Paid Balance Tracker: logs exact delta and recalculated remaining balance
  const oldPaidBalance = eventData.eventPaidBalance || 0;
  const newPaidBalance = Number(paidBalance) || 0;

  if (newPaidBalance !== oldPaidBalance) {
    const difference = newPaidBalance - oldPaidBalance;
    const currentAgreedPrice = Number(agreedPrice) || 0;
    const remainingBalance = currentAgreedPrice - newPaidBalance;

    const actionVerb = difference >= 0 ? "added" : "deducted";
    changes.push(`${actionVerb} $${Math.abs(difference)} to paid balance, new paid balance is $${newPaidBalance}, remaining balance is $${remainingBalance}`);
  }

  if (Number(depositRequired) !== (eventData.eventDeposit || 0)) changes.push(`Deposit Required to $${depositRequired}`);
  if (isDepositSatisfiedChecked !== (eventData.isDepositSatisfied || false)) changes.push(`IsDepositSatisfied to ${isDepositSatisfiedChecked}`);
  // Other Details
  if (imageURL !== (eventData.imageURL || '')) changes.push(`Image URL to "${imageURL}"`);
  if (ticketURL !== (eventData.ticketURL || '')) changes.push(`Ticket URL to "${ticketURL}"`);
  if (Number(ticketPrice) !== (eventData.ticketPrice || 0)) changes.push(`Ticket Price to $${ticketPrice}`);
  if (eventOverview !== (eventData.eventOverview || '')) changes.push(`Overview to "${eventOverview}"`);

  // Format the Final Audit String (also gates the Save button so empty saves are blocked)
  const systemLog = changes.length > 0
    ? `Updated ${changes.join(', ')}.`
    : '';

  const finalAuditNote = auditNote.trim()
    ? `${systemLog} | User Note: "${auditNote.trim()}"`
    : systemLog;

  // The Save Handler Function
  const handleSaveUpdate = async () => {
    try {
      // Targets 'bookings' to match your EventsPipeline / eventService listener
      const eventRef = doc(db, 'bookings', eventData.id);

      await updateDoc(eventRef, {
        // 1. Core Status & Public Visibility
        eventStatus: eventStatus,
        isPublished: isPublished,
        auditNote: auditNote,
        // 2. Client Contact
        clientName: clientName,
        clientPhone: clientPhone,
        clientEmail: clientEmail,
        // 3. Event Core Details
        eventTitle: eventTitle,
        eventType: eventType,
        eventDate: eventDate,
        eventTime: eventTime,
        eventSize: Number(eventSize),
        eventVenueName: eventVenueName,
        eventVenueAddress: eventVenueAddress,
        // 4. Financials
        eventQuotePrice: Number(quotedPrice),
        eventAgreedPrice: Number(agreedPrice),
        eventPaidBalance: Number(paidBalance),
        eventDeposit: Number(depositRequired),
        isDepositSatisfied: isDepositSatisfiedChecked,
        // 5. Other Details
        imageURL: imageURL,
        ticketURL: ticketURL,
        ticketPrice: Number(ticketPrice),
        eventOverview: eventOverview,
        // 6. System Data
        lastModified: new Date(),
        // Appends to the immutable history array instead of overwriting
        statusHistory: arrayUnion({
          status: eventStatus,
          note: finalAuditNote,
          user: activeUser,
          timestamp: new Date()
        })
      });

      // Clear local draft once Firestore write succeeds
      localStorage.removeItem(`auditNote_${eventData.id}`);

      console.log("Database synced and history logged successfully.");
      onClose();
    } catch (error) {
      console.error("Error updating document:", error);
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
              {clientName || eventData.clientName}
            </h2>

            {/* 2nd Row: Event Name */}
            <div className="text-sm font-medium text-gray-300 leading-snug">
              {eventTitle || 'Event Title TBD'}
            </div>

            {/* 3rd Row: Status and Publish Badges */}
            <div className="mt-2.5 flex items-center gap-2">
              <span className="inline-block px-2.5 py-1 text-xs font-bold text-[#854d0e] bg-[#fef08a] rounded-full">
                {eventStatus}
              </span>
              {isPublished && (
                <span className="inline-block px-2.5 py-1 text-xs font-bold text-[#065f46] bg-[#d1fae5] rounded-full">
                  Published
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Scrollable Body (auto-fills space between header and sticky footer) */}
        <div className="flex-1 relative overflow-x-hidden">

          {/* A. The Standard Form Fields (Base Layer) */}
          <div className="absolute inset-0 p-6 overflow-y-auto">
            {/* AI Source Block */}
            <div className="p-4 mb-6 bg-[#262626] rounded-md border border-[#333]">
              <span className="block mb-2 text-xs font-bold text-gray-400 uppercase">AI Intake Source</span>
              <p className="text-sm text-gray-300 font-mono break-words">
                "{eventData.rawMessage}"
              </p>
            </div>

            <EventContactDetails
              clientName={clientName} setClientName={setClientName}
              clientPhone={clientPhone} setClientPhone={setClientPhone}
              clientEmail={clientEmail} setClientEmail={setClientEmail}
              requestDate={eventData.createdAt}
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
              ticketURL={ticketURL} setTicketURL={setTicketURL}
              ticketPrice={ticketPrice} setTicketPrice={setTicketPrice}
              eventOverview={eventOverview} setEventOverview={setEventOverview}
            />
          </div>

          {/* B. The Sliding History Panel (Top Layer) */}
          <div
            className={`absolute inset-0 bg-[#1a1a1a] z-50 transition-transform duration-300 ease-in-out ${showHistory ? 'translate-x-0' : '-translate-x-full'}`}
          >
            <div className="p-6 h-full overflow-y-auto">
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
                <option value="Pending">Pending</option>
                <option value="Quote Sent">Quote Sent</option>
                <option value="Negotiating">Negotiating</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Completed">Completed</option>
                <option value="Canceled">Canceled</option>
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
                disabled={!finalAuditNote}
                className={`px-4 py-2 text-sm font-medium rounded transition-colors ${finalAuditNote
                  ? 'bg-[#EAB308] text-black hover:bg-yellow-400'
                  : 'bg-[#333] text-gray-500 cursor-not-allowed'
                  }`}
              >
                Save & Update
              </button>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
import React, { useState, useEffect } from 'react';
import { subscribeToEvents } from '../../services/eventService';
import { getTicketStatusPillClass } from '../../constants/bookingOptions';
import {
  resolveInitialIsTicketed,
  resolveInitialTicketStatus,
} from '../../utils/bookingAudit';
import { exportBookingsToCsv } from '../../utils/csvExport';
import EventManager from './EventManager';

export default function EventsPipeline({ env = 'prod' }) {
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Subscribe to the centralized Firestore listener (two-tier sort:
  // Pending leads pinned to the top by createdAt, all others by eventDate desc)
  useEffect(() => {
    const unsubscribe = subscribeToEvents((liveEvents) => {
      setEvents(liveEvents);
    }, undefined, env);

    // Detach the real-time listener on unmount or environment change to prevent memory leaks
    return () => unsubscribe();
  }, [env]);

  // Open the slide-over EventManager drawer populated with the clicked record
  const handleRowClick = (eventRecord) => {
    setSelectedEvent(eventRecord);
    setIsDrawerOpen(true);
  };

  // Trigger a client-side CSV download from the live, sorted pipeline dataset
  const handleExportCsv = () => {
    if (events.length === 0) return;
    exportBookingsToCsv(events);
  };

  return (
    <div className="w-full text-white">
      <div className="section-header section-header--with-actions">
        <div className="section-header-text">
          <h2 className="forum intake-heading">
            Events <span className="section-heading-accent">Pipeline</span>
          </h2>
          <p className="section-guide">
            Click any row to review or edit event details, update booking status, or manage public visibility.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={events.length === 0}
          className="btn-console-action"
          title={
            events.length === 0
              ? 'No bookings available to export'
              : `Export ${events.length} booking records to CSV`
          }
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span>Export CSV</span>
        </button>
      </div>

      <div className="overflow-x-auto bg-[#1a1a1a] border border-[#333] rounded-lg shadow-sm">
        {/* min-w-[800px] forces a clean horizontal scrollbar on mobile instead of squishing text */}
        <table className="w-full text-left border-collapse min-w-[800px]">
          <thead className="bg-[#262626] border-b border-[#333]">
            <tr>
              <th className="py-3 px-6 text-xs font-bold text-gray-300 uppercase tracking-wide">
                Contact
              </th>
              <th className="py-3 px-6 text-xs font-bold text-gray-300 uppercase tracking-wide">
                Event
              </th>
              <th className="py-3 px-6 text-xs font-bold text-gray-300 uppercase tracking-wide">
                Date
              </th>
              <th className="py-3 px-6 text-xs font-bold text-gray-300 uppercase tracking-wide">
                Venue
              </th>
              <th className="py-3 px-6 text-xs font-bold text-gray-300 uppercase tracking-wide">
                Type
              </th>
              <th className="py-3 px-6 text-xs font-bold text-gray-300 uppercase tracking-wide">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {events.length === 0 ? (
              <tr>
                <td
                  colSpan="6"
                  className="py-8 px-6 text-center text-sm text-gray-400"
                >
                  No bookings found.
                </td>
              </tr>
            ) : (
              events.map((evt) => {
                // Hydrate ticketing status consistently with EventManager for legacy records
                const isTicketed = resolveInitialIsTicketed(evt);
                const ticketStatus = isTicketed
                  ? resolveInitialTicketStatus(evt, isTicketed)
                  : '';

                return (
                  <tr
                    key={evt.id}
                    onClick={() => handleRowClick(evt)}
                    className="cursor-pointer border-b border-[#333] hover:bg-[#333] transition-colors duration-200"
                  >
                    <td className="py-4 px-6 text-sm font-medium text-white align-top">
                      {[evt.firstName, evt.lastName].filter(Boolean).join(' ') || 'Unknown'}
                    </td>
                    <td className="py-4 px-6 text-sm text-gray-400 align-top break-words max-w-[200px]">
                      {evt.eventTitle}
                    </td>
                    <td className="py-4 px-6 text-sm text-gray-400 align-top whitespace-nowrap">
                      {evt.eventDate}
                    </td>
                    <td className="py-4 px-6 text-sm text-gray-400 align-top break-words max-w-[250px]">
                      {evt.eventVenueName}
                    </td>
                    <td className="py-4 px-6 text-sm text-gray-400 align-top whitespace-nowrap">
                      {evt.eventType}
                    </td>
                    {/* Stacked Status Pillars: Booking Stage -> Public Visibility -> Ticket Sales */}
                    <td className="py-4 px-6 align-top">
                      <div className="status-pill-stack">
                        <span className="status-pill status-pill--booking">
                          {evt.eventStatus || 'Pending'}
                        </span>
                        {evt.isPublished && (
                          <span className="status-pill status-pill--published">
                            Published
                          </span>
                        )}
                        {isTicketed && ticketStatus && (
                          <span className={getTicketStatusPillClass(ticketStatus)}>
                            {ticketStatus}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Keep EventManager mounted here to isolate drawer state from App.jsx auth logic */}
      <EventManager
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        eventData={selectedEvent}
        env={env}
      />
    </div>
  );
}
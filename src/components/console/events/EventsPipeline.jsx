import React, { useState, useEffect, useMemo } from 'react';
import { Search } from 'lucide-react';
import { subscribeToEvents } from '../../../services/eventService';
import { getTicketStatusPillClass } from '../../../constants/bookingOptions';
import {
  resolveInitialIsTicketed,
  resolveInitialTicketStatus,
} from '../../../utils/bookingAudit';
import {
  exportBookingsToCsv,
  BOOKING_CSV_COLUMN_META,
} from '../../../utils/eventsCsvExport';
import CsvColumnPickerModal from '../shared/CsvColumnPickerModal';
import ClientStatusBadge from '../shared/ClientStatusBadge';

const PAGE_SIZE = 5;

const EVENT_FILTER_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'New Inquiry', label: 'New Inquiry' },
  { id: 'Contacted', label: 'Contacted' },
  { id: 'Confirmed', label: 'Confirmed' },
  { id: 'Completed', label: 'Completed' },
  { id: 'Canceled', label: 'Canceled' },
  { id: 'published', label: 'Published' },
  { id: 'ticketed', label: 'Ticketed' },
];

export default function EventsPipeline({
  env = 'test',
  selectedEventId = null,
  onSelectEvent,
  pendingRecordId = null,
  onClearPendingTarget,
  clientStatusMap = {},
}) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [page, setPage] = useState(1);
  // Controls the export-time column picker modal for the filtered events list
  const [isCsvPickerOpen, setIsCsvPickerOpen] = useState(false);



  // Subscribe to the centralized Firestore listener (two-tier sort:
  // New Inquiry / New Request pinned to the top by createdAt, all others by eventDate desc)
  useEffect(() => {
    setLoading(true);

    const unsubscribe = subscribeToEvents(
      (liveEvents) => {
        setEvents(liveEvents);
        setLoading(false);
      },
      () => {
        setLoading(false);
      },
      env,
    );

    // Detach the real-time listener on unmount or environment change to prevent memory leaks
    return () => unsubscribe();
  }, [env]);

  // Reset to page 1 whenever search, filter, or environment changes
  useEffect(() => {
    setPage(1);
  }, [searchTerm, activeFilter, env]);

  // Cross-module deep-link listener: wait for initial Firestore load, clear active
  // filters if needed, jump to the target event's page, open EventManager, and clear target.
  useEffect(() => {
    if (!pendingRecordId || loading) return;

    // Clear any active search or filter first so the target booking isn't hidden
    // and the page-reset effect doesn't overwrite our target page.
    if (searchTerm !== '' || activeFilter !== 'all') {
      setSearchTerm('');
      setActiveFilter('all');
      return;
    }

    const matchIndex = events.findIndex((evt) => evt.id === pendingRecordId);

    if (matchIndex !== -1) {
      const targetPage = Math.floor(matchIndex / PAGE_SIZE) + 1;
      setPage(targetPage);
      if (typeof onSelectEvent === 'function') {
        onSelectEvent(events[matchIndex]);
      }
    }

    // Always clear once resolved (even if not found) so it never re-fires later
    if (typeof onClearPendingTarget === 'function') {
      onClearPendingTarget();
    }
  }, [
    pendingRecordId,
    loading,
    events,
    searchTerm,
    activeFilter,
    onSelectEvent,
    onClearPendingTarget,
  ]);

  const filteredEvents = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return events.filter((evt) => {
      const status = evt.eventStatus || 'New Inquiry';

      // Group both unreviewed intake statuses ("New Inquiry" from public intake
      // and "New Request" from manual console entries with alreadyReplied: false)
      if (
        activeFilter === 'New Inquiry' &&
        status !== 'New Inquiry' &&
        status !== 'New Request'
      ) {
        return false;
      }
      if (activeFilter === 'Contacted' && status !== 'Contacted') {
        return false;
      }
      if (activeFilter === 'Confirmed' && status !== 'Confirmed') {
        return false;
      }
      if (activeFilter === 'Completed' && status !== 'Completed') {
        return false;
      }
      if (activeFilter === 'Canceled' && status !== 'Canceled') {
        return false;
      }
      if (activeFilter === 'published' && !evt.isPublished) {
        return false;
      }
      if (activeFilter === 'ticketed' && !resolveInitialIsTicketed(evt)) {
        return false;
      }

      if (!query) return true;

      const haystack = [
        evt.id,
        evt.clientId,
        evt.leadId,
        evt.firstName,
        evt.lastName,
        `${evt.firstName || ''} ${evt.lastName || ''}`,
        evt.clientEmail,
        evt.clientPhone,
        evt.eventTitle,
        evt.eventType,
        evt.eventDate,
        evt.eventVenueName,
        evt.eventVenueAddress,
        evt.eventStatus,
        evt.leadSource,
        evt.leadSourceDetails,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [events, searchTerm, activeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredEvents.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const paginatedEvents = useMemo(() => {
    const startIndex = (safePage - 1) * PAGE_SIZE;
    return filteredEvents.slice(startIndex, startIndex + PAGE_SIZE);
  }, [filteredEvents, safePage]);

  const pageNumbers = useMemo(
    () => Array.from({ length: totalPages }, (_, index) => index + 1),
    [totalPages],
  );

  // Open the CSV column picker instead of downloading immediately
  const handleOpenCsvPicker = () => {
    if (filteredEvents.length === 0) return;
    setIsCsvPickerOpen(true);
  };

  // Serialize only the columns and BOM preference chosen in the picker modal
  const handleConfirmCsvExport = ({ selectedKeys, includeBom }) => {
    setIsCsvPickerOpen(false);
    if (filteredEvents.length === 0) return;
    exportBookingsToCsv(filteredEvents, { selectedKeys, includeBom }, env);
  };

  const rangeStart = filteredEvents.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(safePage * PAGE_SIZE, filteredEvents.length);

  return (
    <div className="bg-[#1a1a1a] border border-[#333] rounded-xl p-4 sm:p-5 text-white h-full min-h-0 flex flex-col">
      <div className="flex items-start justify-between gap-3 border-b border-[#333] pb-3.5 mb-4 flex-wrap flex-shrink-0">
        <div>
          <h3 className="forum text-xl font-bold text-white">
            Events <span className="section-heading-accent">Pipeline</span>
          </h3>
          <p className="section-guide">
            Click any booking to review, update, publish details.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCsvPicker}
          disabled={filteredEvents.length === 0}
          className="btn-console-action"
          title={
            filteredEvents.length === 0
              ? 'No bookings available to export'
              : `Choose columns and export ${filteredEvents.length} booking records to CSV`
          }
        >
          Export CSV
        </button>

      </div>

      {/* Search & Filter Controls */}
      <div className="clients-directory-controls">
        <div className="clients-search-wrap">
          <Search className="clients-search-icon" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by client, title, venue, date, or ID..."
            className="intake-input clients-search-input"
            aria-label="Search events"
          />
        </div>

        <div className="clients-filter-row">
          {EVENT_FILTER_OPTIONS.map((opt) => {
            const isActive = activeFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setActiveFilter(opt.id)}
                className={`clients-filter-btn ${isActive ? 'clients-filter-btn--active' : ''}`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable row container inside the fixed-height left column */}
      <div className="flex-1 min-h-0 overflow-y-auto border border-[#2d2d2d] rounded-lg bg-[#151515] console-scroll">
        {paginatedEvents.length === 0 ? (
          <div className="py-8 px-4 text-center text-sm text-gray-400">
            {events.length === 0
              ? 'No bookings found in this environment.'
              : 'No bookings match your current search or filter.'}
          </div>
        ) : (
          paginatedEvents.map((evt) => {
            const fullName =
              [evt.firstName, evt.lastName].filter(Boolean).join(' ').trim() ||
              'Unknown Contact';
            const isTicketed = resolveInitialIsTicketed(evt);
            const ticketStatus = isTicketed
              ? resolveInitialTicketStatus(evt, isTicketed)
              : '';
            const isSelected = selectedEventId === evt.id;

            const metaParts = [
              evt.eventDate || 'Date TBD',
              evt.eventVenueName && evt.eventVenueName !== 'TBD'
                ? evt.eventVenueName
                : null,
              evt.eventType && evt.eventType !== 'Unknown'
                ? evt.eventType
                : null,
            ].filter(Boolean);

            return (
              <button
                key={evt.id}
                type="button"
                onClick={() => onSelectEvent && onSelectEvent(evt)}
                className={`w-full text-left px-4 py-3 border-b border-[#2d2d2d] transition-colors duration-150 block cursor-pointer ${isSelected
                  ? 'bg-[#2a2515] border-l-2 border-l-[#EAB308]'
                  : 'hover:bg-[#222222]'
                  }`}
              >
                {/* Line 1: Client Name + Event Title on left, Status Pills on right */}
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-3">
                  <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="inline-flex items-center gap-1 min-w-0">
                      <span className="text-sm font-semibold text-white truncate">
                        {fullName}
                      </span>
                      <ClientStatusBadge
                        status={evt.clientId ? clientStatusMap[evt.clientId] : null}
                      />
                    </span>
                    <span className="text-xs text-gray-400 truncate">
                      {evt.eventTitle || 'Event Title TBD'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-start sm:justify-end gap-1.5 sm:shrink-0">
                    <span className="status-pill status-pill--booking">
                      {evt.eventStatus || 'New Inquiry'}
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
                </div>

                {/* Line 2: Compact event metadata (Date • Venue • Type) */}
                <p className="mt-1.5 text-xs text-gray-300 leading-snug line-clamp-1">
                  {metaParts.join(' • ')}
                </p>
              </button>
            );
          })
        )}
      </div>

      {/* Always-visible pagination bar so footer height never shifts when pages grow */}
      <div className="mt-4 pt-3 border-t border-[#2d2d2d] flex items-center justify-between gap-2 flex-wrap text-xs text-gray-400 flex-shrink-0">
        <span>
          Showing {rangeStart}–{rangeEnd} of {filteredEvents.length}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            disabled={safePage <= 1}
            className="btn-console-action"
          >
            Prev
          </button>

          {pageNumbers.map((num) => {
            const isCurrent = num === safePage;
            return (
              <button
                key={num}
                type="button"
                onClick={() => setPage(num)}
                className={`px-2.5 py-1 rounded text-xs font-semibold border transition-colors cursor-pointer ${isCurrent
                  ? 'bg-[#EAB308] text-black border-[#EAB308]'
                  : 'bg-[#262626] text-gray-300 border-[#444] hover:border-[#EAB308] hover:text-[#EAB308]'
                  }`}
              >
                {num}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
            disabled={safePage >= totalPages}
            className="btn-console-action"
          >
            Next
          </button>
        </div>
      </div>

      {/* Export-time column picker scoped to the currently filtered bookings */}
      <CsvColumnPickerModal
        isOpen={isCsvPickerOpen}
        title="Export Events CSV"
        subtitle={`Exporting ${filteredEvents.length} filtered ${filteredEvents.length === 1 ? 'booking' : 'bookings'
          } (${env.toUpperCase()}).`}
        columnMeta={BOOKING_CSV_COLUMN_META}
        storageKey={`aw_events_csv_columns_${env}`}
        defaultIncludeBom={true}
        onClose={() => setIsCsvPickerOpen(false)}
        onConfirm={handleConfirmCsvExport}
      />
    </div>
  );
}


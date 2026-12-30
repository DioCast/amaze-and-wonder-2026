import React, { useState, useEffect, useMemo } from 'react';
import {
    Users,
    Search,
    Building2,
    Mail,
    Phone,
    CalendarCheck2,
    Sparkles,
    AlertCircle,
} from 'lucide-react';
import { subscribeToClients } from '../../../services/clientService';
import { subscribeToEvents } from '../../../services/eventService';

const PAGE_SIZE = 5;

// Status buckets matching ClientManager (Canceled/Rejected excluded from counts)
const BOOKED_STATUSES = new Set(['Confirmed', 'Completed']);
const PENDING_STATUSES = new Set(['New Inquiry', 'New Request']);
const EXCLUDED_STATUSES = new Set(['Canceled', 'Rejected']);

/**
 * Computes { booked, inPipeline, pending } counts for a client's linked bookingIds.
 */
function getClientBookingStats(bookingIds, eventStatusById) {
    let booked = 0;
    let inPipeline = 0;
    let pending = 0;

    if (!Array.isArray(bookingIds)) return { booked, inPipeline, pending };

    bookingIds.forEach((id) => {
        if (!eventStatusById.has(id)) return;
        const status = eventStatusById.get(id) || 'New Inquiry';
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
}


const FILTER_OPTIONS = [
    { id: 'all', label: 'All' },
    { id: 'repeat', label: 'Repeat (2+)' },
    { id: 'vip', label: 'VIP' },
    { id: 'dnb', label: 'Do Not Book' },
];

/**
 * Maps client status to shared global.css pill modifiers.
 */
function getStatusPillClass(status) {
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
 * Searchable, filterable, paginated Client Directory for the left column
 * of Client Management. Mirrors LeadsPipeline fixed-height + pagination layout.
 */
export default function ClientsDirectory({
    env = 'test',
    selectedClientId = null,
    onSelectClient,
    pendingRecordId = null,
    onClearPendingTarget,
}) {

    const [clients, setClients] = useState([]);
    const [events, setEvents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');
    const [searchTerm, setSearchTerm] = useState('');
    const [activeFilter, setActiveFilter] = useState('all');
    const [currentPage, setCurrentPage] = useState(1);

    useEffect(() => {
        setLoading(true);
        setErrorMsg('');

        const unsubscribe = subscribeToClients(
            env,
            (records) => {
                setClients(records);
                setLoading(false);
            },
            () => {
                setErrorMsg('Unable to load clients. Check Firestore permissions.');
                setLoading(false);
            },
        );

        return () => unsubscribe();
    }, [env]);

    useEffect(() => {
        const unsubscribe = subscribeToEvents(
            (records) => {
                setEvents(records);
            },
            () => {
                setEvents([]);
            },
            env,
        );

        return () => unsubscribe();
    }, [env]);

    // Reset to page 1 whenever search, filter, or environment changes
    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, activeFilter, env]);

    // Cross-module deep-link listener: locate the target client, jump to its page,
    // open ClientManager, and clear the pending target once consumed.
    useEffect(() => {
        if (!pendingRecordId || loading) return;

        // If a search or filter is active, clear it first so the target client
        // isn't hidden and the page-reset effect doesn't overwrite our target page.
        if (searchTerm !== '' || activeFilter !== 'all') {
            setSearchTerm('');
            setActiveFilter('all');
            return;
        }

        const matchIndex = clients.findIndex(
            (c) => c.id === pendingRecordId || c.clientId === pendingRecordId,
        );

        if (matchIndex !== -1) {
            const targetPage = Math.floor(matchIndex / PAGE_SIZE) + 1;
            setCurrentPage(targetPage);
            if (typeof onSelectClient === 'function') {
                onSelectClient(clients[matchIndex]);
            }
        }

        // Always clear once resolved (even if not found) so it never re-fires later
        if (typeof onClearPendingTarget === 'function') {
            onClearPendingTarget();
        }
    }, [
        pendingRecordId,
        loading,
        clients,
        searchTerm,
        activeFilter,
        onSelectClient,
        onClearPendingTarget,
    ]);

    const eventStatusById = useMemo(() => {
        const map = new Map();
        events.forEach((ev) => {
            map.set(ev.id, ev.eventStatus || 'New Inquiry');
        });
        return map;
    }, [events]);

    const filteredClients = useMemo(() => {
        const query = searchTerm.trim().toLowerCase();

        return clients.filter((client) => {
            const { booked } = getClientBookingStats(client.bookingIds, eventStatusById);
            const status = client.status || 'Active';

            if (activeFilter === 'repeat' && booked < 2) return false;
            if (activeFilter === 'vip' && status !== 'VIP') return false;
            if (activeFilter === 'dnb' && status !== 'Do Not Book') return false;

            if (!query) return true;

            const haystack = [
                client.clientId,
                client.id,
                client.firstName,
                client.lastName,
                `${client.firstName || ''} ${client.lastName || ''}`,
                client.organization,
                client.email,
                client.phone,
                client.phoneNormalized,
                client.leadSource,
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();

            return haystack.includes(query);
        });
    }, [clients, eventStatusById, searchTerm, activeFilter]);

    const totalPages = Math.max(1, Math.ceil(filteredClients.length / PAGE_SIZE));
    const safePage = Math.min(currentPage, totalPages);



    useEffect(() => {
        if (currentPage > totalPages) {
            setCurrentPage(totalPages);
        }
    }, [currentPage, totalPages]);

    const paginatedClients = useMemo(() => {
        const start = (safePage - 1) * PAGE_SIZE;
        return filteredClients.slice(start, start + PAGE_SIZE);
    }, [filteredClients, safePage]);

    const pageNumbers = useMemo(
        () => Array.from({ length: totalPages }, (_, index) => index + 1),
        [totalPages],
    );

    const rangeStart = filteredClients.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
    const rangeEnd = Math.min(safePage * PAGE_SIZE, filteredClients.length);

    return (
        <div className="clients-directory-card">
            {/* Header */}
            <div className="clients-directory-header">
                <div>
                    <h3 className="forum clients-directory-title">
                        <Users className="clients-directory-title-icon" />
                        <span>
                            Clients <span className="section-heading-accent">Directory</span>
                        </span>
                    </h3>
                    <p className="section-guide">
                        Select a client to view lifetime booking history, linked leads, and profile notes.
                    </p>
                </div>

                <span className="clients-count-badge">
                    {filteredClients.length} {filteredClients.length === 1 ? 'Client' : 'Clients'}
                </span>
            </div>

            {/* Search & Filter Controls */}
            <div className="clients-directory-controls">
                <div className="clients-search-wrap">
                    <Search className="clients-search-icon" />
                    <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search by name, org, email, phone, or Client ID..."
                        className="intake-input clients-search-input"
                        aria-label="Search clients"
                    />
                </div>

                <div className="clients-filter-row">
                    {FILTER_OPTIONS.map((opt) => {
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

            {/* Error State */}
            {errorMsg && (
                <div className="intake-alert intake-alert--error" role="alert">
                    <AlertCircle className="lead-alert-icon" />
                    <span>{errorMsg}</span>
                </div>
            )}

            {/* Scrollable Client Rows */}
            <div className="clients-list-scroll console-scroll">
                {loading ? (
                    <p className="clients-empty-state">Loading clients...</p>
                ) : paginatedClients.length === 0 ? (
                    <div className="clients-empty-state">
                        {clients.length === 0
                            ? 'No clients in this environment yet. Add one on the right or convert a lead.'
                            : 'No clients match your current search or filter.'}
                    </div>
                ) : (
                    paginatedClients.map((client) => {
                        const fullName =
                            [client.firstName, client.lastName].filter(Boolean).join(' ') || 'Unnamed Client';
                        const status = client.status || 'Active';
                        const bookingStats = getClientBookingStats(
                            client.bookingIds,
                            eventStatusById,
                        );
                        const bookingLabel = `${bookingStats.booked} · ${bookingStats.inPipeline} · ${bookingStats.pending}`;
                        const bookingTooltip = `Lifetime Bookings: ${bookingStats.booked} · ${bookingStats.inPipeline} In Pipeline · ${bookingStats.pending} Pending`;
                        const leadCount = Array.isArray(client.leadIds) ? client.leadIds.length : 0;
                        const isSelected = selectedClientId === client.id;

                        return (
                            <button
                                key={client.id}
                                type="button"
                                onClick={() => typeof onSelectClient === 'function' && onSelectClient(client)}
                                className={`clients-row ${isSelected ? 'clients-row--selected' : ''}`}
                            >
                                <div className="clients-row-top">
                                    <div className="clients-row-identity">
                                        <div className="clients-row-name-wrap">
                                            <span className="clients-row-name">{fullName}</span>
                                            <span className={getStatusPillClass(status)}>
                                                {status}
                                            </span>
                                        </div>

                                        {client.organization && (
                                            <div className="clients-row-org">
                                                <Building2 className="clients-row-icon clients-row-icon--org" />
                                                <span>{client.organization}</span>
                                            </div>
                                        )}
                                    </div>

                                    <span className="clients-row-id">
                                        {client.clientId || client.id}
                                    </span>
                                </div>

                                {/* Contact & Counts */}
                                <div className="clients-row-bottom">
                                    <div className="clients-row-contacts">
                                        {client.email && (
                                            <span className="clients-row-contact-item">
                                                <Mail className="clients-row-icon" />
                                                <span className="clients-row-contact-email">{client.email}</span>
                                            </span>
                                        )}
                                        {client.phone && (
                                            <span className="clients-row-contact-item">
                                                <Phone className="clients-row-icon" />
                                                <span>{client.phone}</span>
                                            </span>
                                        )}
                                    </div>

                                    <div className="clients-row-counts">
                                        <span
                                            className="clients-count-chip clients-count-chip--bookings"
                                            title={bookingTooltip}
                                        >
                                            <CalendarCheck2 className="clients-count-chip-icon" />
                                            <span>{bookingLabel}</span>
                                        </span>
                                        <span
                                            className="clients-count-chip"
                                            title="Linked Leads"
                                        >
                                            <Sparkles className="clients-count-chip-icon" />
                                            <span>{leadCount}</span>
                                        </span>
                                    </div>
                                </div>
                            </button>
                        );
                    })
                )}
            </div>

            {/* Always-visible pagination bar */}
            <div className="clients-pagination-bar">
                <span>
                    Showing {rangeStart}–{rangeEnd} of {filteredClients.length}
                </span>

                <div className="clients-pagination-actions">
                    <button
                        type="button"
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        disabled={safePage <= 1}
                        className="btn-console-action"
                    >
                        Prev
                    </button>

                    {pageNumbers.map((num) => (
                        <button
                            key={num}
                            type="button"
                            onClick={() => setCurrentPage(num)}
                            className={`clients-page-btn ${num === safePage ? 'clients-page-btn--active' : ''}`}
                        >
                            {num}
                        </button>
                    ))}

                    <button
                        type="button"
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        disabled={safePage >= totalPages}
                        className="btn-console-action"
                    >
                        Next
                    </button>
                </div>
            </div>
        </div>
    );
}

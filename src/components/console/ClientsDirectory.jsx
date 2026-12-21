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
import { subscribeToClients } from '../../services/clientService';

const PAGE_SIZE = 8;

const FILTER_OPTIONS = [
    { id: 'all', label: 'All' },
    { id: 'repeat', label: 'Repeat (2+)' },
    { id: 'vip', label: 'VIP' },
    { id: 'dnb', label: 'Do Not Book' },
];

/**
 * Returns badge styling classes based on client status.
 */
function getStatusBadgeClasses(status) {
    switch (status) {
        case 'VIP':
            return 'bg-amber-500/15 text-[#EAB308] border-[#EAB308]/40';
        case 'Do Not Book':
            return 'bg-red-500/15 text-red-300 border-red-500/40';
        default:
            return 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30';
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
}) {
    const [clients, setClients] = useState([]);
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

    // Reset to page 1 whenever search, filter, or environment changes
    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, activeFilter, env]);

    const filteredClients = useMemo(() => {
        const query = searchTerm.trim().toLowerCase();

        return clients.filter((client) => {
            const bookingCount = Array.isArray(client.bookingIds) ? client.bookingIds.length : 0;
            const status = client.status || 'Active';

            if (activeFilter === 'repeat' && bookingCount < 2) return false;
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
    }, [clients, searchTerm, activeFilter]);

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
                    <h3 className="forum text-xl font-bold text-white flex items-center gap-2">
                        <Users className="w-5 h-5 text-[#EAB308]" />
                        <span>
                            Clients <span className="section-heading-accent">Directory</span>
                        </span>
                    </h3>
                    <p className="section-guide">
                        Select a client to view lifetime booking history, linked leads, and profile notes.
                    </p>
                </div>

                <span className="px-2.5 py-1 text-xs font-semibold rounded bg-[#262626] text-gray-300 border border-[#444]">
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
                <div className="intake-alert intake-alert--error mb-4 flex-shrink-0" role="alert">
                    <AlertCircle className="lead-alert-icon" />
                    <span>{errorMsg}</span>
                </div>
            )}

            {/* Scrollable Client Rows */}
            <div className="clients-list-scroll console-scroll">
                {loading ? (
                    <p className="text-sm text-gray-400 py-8 text-center">Loading clients...</p>
                ) : paginatedClients.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-gray-400">
                        {clients.length === 0
                            ? 'No clients in this environment yet. Add one on the right or convert a lead.'
                            : 'No clients match your current search or filter.'}
                    </div>
                ) : (
                    <div className="divide-y divide-[#2d2d2d]">
                        {paginatedClients.map((client) => {
                            const fullName =
                                [client.firstName, client.lastName].filter(Boolean).join(' ') || 'Unnamed Client';
                            const status = client.status || 'Active';
                            const bookingCount = Array.isArray(client.bookingIds) ? client.bookingIds.length : 0;
                            const leadCount = Array.isArray(client.leadIds) ? client.leadIds.length : 0;
                            const isSelected = selectedClientId === client.id;

                            return (
                                <button
                                    key={client.id}
                                    type="button"
                                    onClick={() => typeof onSelectClient === 'function' && onSelectClient(client)}
                                    className={`w-full text-left px-3.5 py-3 transition-colors cursor-pointer block ${isSelected
                                            ? 'bg-[#2a2515] border-l-2 border-l-[#EAB308]'
                                            : 'hover:bg-[#1f1f1f]'
                                        }`}
                                >
                                    <div className="flex items-start justify-between gap-2 mb-1">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="text-sm font-semibold text-white truncate">
                                                    {fullName}
                                                </span>
                                                <span
                                                    className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${getStatusBadgeClasses(
                                                        status,
                                                    )}`}
                                                >
                                                    {status}
                                                </span>
                                            </div>

                                            {client.organization && (
                                                <div className="flex items-center gap-1.5 text-xs text-gray-400 mt-0.5 truncate">
                                                    <Building2 className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                                                    <span className="truncate">{client.organization}</span>
                                                </div>
                                            )}
                                        </div>

                                        <span className="text-[11px] font-mono text-gray-400 bg-[#222] border border-[#333] px-2 py-0.5 rounded shrink-0">
                                            {client.clientId || client.id}
                                        </span>
                                    </div>

                                    {/* Contact & Counts */}
                                    <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-xs text-gray-400">
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                                            {client.email && (
                                                <span className="inline-flex items-center gap-1 truncate max-w-[220px]">
                                                    <Mail className="w-3 h-3 text-gray-500 shrink-0" />
                                                    <span className="truncate">{client.email}</span>
                                                </span>
                                            )}
                                            {client.phone && (
                                                <span className="inline-flex items-center gap-1 shrink-0">
                                                    <Phone className="w-3 h-3 text-gray-500 shrink-0" />
                                                    <span>{client.phone}</span>
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            <span
                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#262626] border border-[#383838] text-[11px] text-amber-300 font-medium"
                                                title="Lifetime Bookings"
                                            >
                                                <CalendarCheck2 className="w-3 h-3" />
                                                <span>{bookingCount}</span>
                                            </span>
                                            <span
                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#262626] border border-[#383838] text-[11px] text-gray-300 font-medium"
                                                title="Linked Leads"
                                            >
                                                <Sparkles className="w-3 h-3 text-gray-400" />
                                                <span>{leadCount}</span>
                                            </span>
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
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

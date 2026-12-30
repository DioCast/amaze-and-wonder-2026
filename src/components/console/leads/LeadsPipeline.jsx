import React, { useState, useEffect, useMemo } from 'react';
import { Search } from 'lucide-react';
import { subscribeToLeads } from '../../../services/leadService';
import { getLeadStatusPillClass } from '../../../constants/leadOptions';
import {
    exportLeadsToCsv,
    LEAD_CSV_COLUMN_META,
} from '../../../utils/leadsCsvExport';
import CsvColumnPickerModal from '../shared/CsvColumnPickerModal';
import ClientStatusBadge from '../shared/ClientStatusBadge';

const PAGE_SIZE = 5;

const LEAD_FILTER_OPTIONS = [
    { id: 'all', label: 'All' },
    { id: 'New Inquiry', label: 'New Inquiry' },
    { id: 'Contacted', label: 'Contacted' },
    { id: 'Discussion', label: 'Discussion' },
    { id: 'Converted', label: 'Converted' },
    { id: 'Closed', label: 'Closed' },
];

/**
 * Resolves the best 1-line summary for a lead row so AI-triaged inquiries
 * and manually logged leads both surface useful context without bloat.
 */
function getLeadRowSummary(lead) {
    return (
        (lead.aiTriageSummary || '').trim() ||
        (lead.inquiryMessage || '').trim() ||
        (lead.notes || '').trim() ||
        'No inquiry summary yet.'
    );
}

export default function LeadsPipeline({
    env = 'test',
    selectedLeadId = null,
    onSelectLead,
    pendingRecordId = null,
    onClearPendingTarget,
    resolveClientStatus,
}) {
    const [leads, setLeads] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [activeFilter, setActiveFilter] = useState('all');
    const [page, setPage] = useState(1);
    // Controls the export-time column picker modal for the filtered leads list
    const [isCsvPickerOpen, setIsCsvPickerOpen] = useState(false);

    useEffect(() => {
        setLoading(true);

        const unsubscribe = subscribeToLeads(
            env,
            (liveLeads) => {
                setLeads(liveLeads);
                setLoading(false);
            },
            () => {
                setLoading(false);
            },
        );

        return () => unsubscribe();
    }, [env]);

    // Reset to page 1 whenever search, filter, or environment changes
    useEffect(() => {
        setPage(1);
    }, [searchTerm, activeFilter, env]);

    // Cross-module deep-link listener: wait for initial Firestore load, clear active
    // filters if needed, jump to the target lead's page, open LeadManager, and clear target.
    useEffect(() => {
        if (!pendingRecordId || loading) return;

        // Clear any active search or filter first so the target lead isn't hidden
        // and the page-reset effect doesn't overwrite our target page.
        if (searchTerm !== '' || activeFilter !== 'all') {
            setSearchTerm('');
            setActiveFilter('all');
            return;
        }

        const matchIndex = leads.findIndex(
            (lead) => lead.id === pendingRecordId || lead.leadId === pendingRecordId,
        );

        if (matchIndex !== -1) {
            const targetPage = Math.floor(matchIndex / PAGE_SIZE) + 1;
            setPage(targetPage);
            if (typeof onSelectLead === 'function') {
                onSelectLead(leads[matchIndex]);
            }
        }

        // Always clear once resolved (even if not found) so it never re-fires later
        if (typeof onClearPendingTarget === 'function') {
            onClearPendingTarget();
        }
    }, [
        pendingRecordId,
        loading,
        leads,
        searchTerm,
        activeFilter,
        onSelectLead,
        onClearPendingTarget,
    ]);

    const filteredLeads = useMemo(() => {
        const query = searchTerm.trim().toLowerCase();

        return leads.filter((lead) => {
            const rawStatus = lead.status || 'New Inquiry';
            const normalizedStatus = rawStatus === 'New' ? 'New Inquiry' : rawStatus;

            if (activeFilter !== 'all' && normalizedStatus !== activeFilter) {
                return false;
            }

            if (!query) return true;

            const haystack = [
                lead.leadId,
                lead.id,
                lead.firstName,
                lead.lastName,
                `${lead.firstName || ''} ${lead.lastName || ''}`,
                lead.email,
                lead.phone,
                lead.phoneNormalized,
                lead.leadSource,
                lead.leadSourceDetails,
                lead.aiTriageSummary,
                lead.inquiryMessage,
                lead.notes,
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();

            return haystack.includes(query);
        });
    }, [leads, searchTerm, activeFilter]);

    const totalPages = Math.max(1, Math.ceil(filteredLeads.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);

    useEffect(() => {
        if (page > totalPages) {
            setPage(totalPages);
        }
    }, [page, totalPages]);

    const paginatedLeads = useMemo(() => {
        const startIndex = (safePage - 1) * PAGE_SIZE;
        return filteredLeads.slice(startIndex, startIndex + PAGE_SIZE);
    }, [filteredLeads, safePage]);

    const pageNumbers = useMemo(
        () => Array.from({ length: totalPages }, (_, index) => index + 1),
        [totalPages],
    );

    // Open the CSV column picker instead of downloading immediately
    const handleOpenCsvPicker = () => {
        if (filteredLeads.length === 0) return;
        setIsCsvPickerOpen(true);
    };

    // Serialize only the columns and BOM preference chosen in the picker modal
    const handleConfirmCsvExport = ({ selectedKeys, includeBom }) => {
        setIsCsvPickerOpen(false);
        if (filteredLeads.length === 0) return;
        exportLeadsToCsv(filteredLeads, env, { selectedKeys, includeBom });
    };


    const rangeStart = filteredLeads.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
    const rangeEnd = Math.min(safePage * PAGE_SIZE, filteredLeads.length);

    return (
        <div className="bg-[#1a1a1a] border border-[#333] rounded-xl p-4 sm:p-5 text-white h-full min-h-0 flex flex-col">
            <div className="flex items-start justify-between gap-3 border-b border-[#333] pb-3.5 mb-4 flex-wrap flex-shrink-0">
                <div>
                    <h3 className="forum text-xl font-bold text-white">
                        Leads <span className="section-heading-accent">Pipeline</span>
                    </h3>
                    <p className="section-guide">
                        Click any lead to review, update status, or log follow-ups.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={handleOpenCsvPicker}
                    disabled={filteredLeads.length === 0}
                    className="btn-console-action"
                    title={
                        filteredLeads.length === 0
                            ? 'No leads available to export'
                            : `Choose columns and export ${filteredLeads.length} lead records to CSV`
                    }
                >
                    Export CSV
                </button>
            </div>

            {/* Search & Status Filter Controls */}
            <div className="clients-directory-controls">
                <div className="clients-search-wrap">
                    <Search className="clients-search-icon" />
                    <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search by name, email, phone, Lead ID, or summary..."
                        className="intake-input clients-search-input"
                        aria-label="Search leads"
                    />
                </div>

                <div className="clients-filter-row">
                    {LEAD_FILTER_OPTIONS.map((opt) => {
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
                {paginatedLeads.length === 0 ? (
                    <div className="py-8 px-4 text-center text-sm text-gray-400">
                        {leads.length === 0
                            ? 'No leads found in this environment.'
                            : 'No leads match your current search or filter.'}
                    </div>
                ) : (
                    paginatedLeads.map((lead) => {
                        const fullName =
                            [lead.firstName, lead.lastName].filter(Boolean).join(' ').trim() ||
                            'Unnamed Lead';
                        const contactLine = lead.email || lead.phone || 'No contact info';
                        const status = lead.status || 'New Inquiry';
                        const summaryText = getLeadRowSummary(lead);
                        const isSelected = selectedLeadId === lead.id;

                        return (
                            <button
                                key={lead.id}
                                type="button"
                                onClick={() => onSelectLead && onSelectLead(lead)}
                                className={`w-full text-left px-4 py-3 border-b border-[#2d2d2d] transition-colors duration-150 block cursor-pointer ${isSelected
                                    ? 'bg-[#2a2515] border-l-2 border-l-[#EAB308]'
                                    : 'hover:bg-[#222222]'
                                    }`}
                            >
                                {/* Line 1: Name + Email/Phone on left, Status pill on right */}
                                <div className="flex items-center justify-between gap-3">
                                    <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                        <span className="inline-flex items-center gap-1 min-w-0">
                                            <span className="text-sm font-semibold text-white truncate">
                                                {fullName}
                                            </span>
                                            <ClientStatusBadge
                                                status={resolveClientStatus?.(lead) || null}
                                            />
                                        </span>
                                        <span className="text-xs text-gray-400 truncate">
                                            {contactLine}
                                        </span>
                                    </div>

                                    <span className={getLeadStatusPillClass(status)}>
                                        {status}
                                    </span>
                                </div>

                                {/* Line 2: 1-line summary */}
                                <p className="mt-1.5 text-xs text-gray-300 leading-snug line-clamp-1">
                                    {summaryText}
                                </p>
                            </button>
                        );
                    })
                )}
            </div>

            {/* Always-visible pagination bar so footer height never shifts when pages grow */}
            <div className="mt-4 pt-3 border-t border-[#2d2d2d] flex items-center justify-between gap-2 flex-wrap text-xs text-gray-400 flex-shrink-0">
                <span>
                    Showing {rangeStart}–{rangeEnd} of {filteredLeads.length}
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

            {/* Export-time column picker scoped to the currently filtered leads */}
            <CsvColumnPickerModal
                isOpen={isCsvPickerOpen}
                title="Export Leads CSV"
                subtitle={`Exporting ${filteredLeads.length} filtered ${filteredLeads.length === 1 ? 'lead' : 'leads'
                    } (${env.toUpperCase()}).`}
                columnMeta={LEAD_CSV_COLUMN_META}
                storageKey={`aw_leads_csv_columns_${env}`}
                defaultIncludeBom={true}
                onClose={() => setIsCsvPickerOpen(false)}
                onConfirm={handleConfirmCsvExport}
            />
        </div>
    );
}

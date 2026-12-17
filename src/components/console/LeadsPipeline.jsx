import React, { useState, useEffect, useMemo } from 'react';
import { subscribeToLeads } from '../../services/leadService';
import { getLeadStatusPillClass } from '../../constants/leadOptions';
import { exportLeadsToCsv } from '../../utils/leadCsvExport';

const PAGE_SIZE = 8;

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
}) {
    const [leads, setLeads] = useState([]);
    const [page, setPage] = useState(1);

    useEffect(() => {
        const unsubscribe = subscribeToLeads(env, (liveLeads) => {
            setLeads(liveLeads);
        });

        return () => unsubscribe();
    }, [env]);

    const totalPages = Math.max(1, Math.ceil(leads.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);

    useEffect(() => {
        if (page > totalPages) {
            setPage(totalPages);
        }
    }, [page, totalPages]);

    const paginatedLeads = useMemo(() => {
        const startIndex = (safePage - 1) * PAGE_SIZE;
        return leads.slice(startIndex, startIndex + PAGE_SIZE);
    }, [leads, safePage]);

    const pageNumbers = useMemo(
        () => Array.from({ length: totalPages }, (_, index) => index + 1),
        [totalPages],
    );

    const handleExportCsv = () => {
        if (leads.length === 0) return;
        exportLeadsToCsv(leads, env);
    };

    const rangeStart = leads.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
    const rangeEnd = Math.min(safePage * PAGE_SIZE, leads.length);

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
                    onClick={handleExportCsv}
                    disabled={leads.length === 0}
                    className="btn-console-action"
                    title={
                        leads.length === 0
                            ? 'No leads available to export'
                            : `Export ${leads.length} lead records to CSV`
                    }
                >
                    Export CSV
                </button>
            </div>

            {/* Scrollable row container inside the fixed-height left column */}
            <div className="flex-1 min-h-0 overflow-y-auto border border-[#2d2d2d] rounded-lg bg-[#151515]">
                {paginatedLeads.length === 0 ? (
                    <div className="py-8 px-4 text-center text-sm text-gray-400">
                        No leads found in this environment.
                    </div>
                ) : (
                    paginatedLeads.map((lead) => {
                        const fullName =
                            [lead.firstName, lead.lastName].filter(Boolean).join(' ').trim() ||
                            'Unnamed Lead';
                        const contactLine = lead.email || lead.phone || 'No contact info';
                        const status = lead.status || 'New';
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
                                <div className="flex items-baseline justify-between gap-3">
                                    <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                        <span className="text-sm font-semibold text-white truncate">
                                            {fullName}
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
                    Showing {rangeStart}–{rangeEnd} of {leads.length}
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
        </div>
    );
}

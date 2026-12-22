import React, { useState, useEffect } from 'react';
import LeadsPipeline from './LeadsPipeline';
import LeadManualIntake from './LeadManualIntake';
import LeadManager from './LeadManager';

export default function LeadManagement({
    env = 'test',
    pendingRecordId = null,
    onClearPendingTarget,
    onNavigateToRecord,
}) {

    const [selectedLead, setSelectedLead] = useState(null);

    useEffect(() => {
        setSelectedLead(null);
    }, [env]);

    useEffect(() => {
        if (!selectedLead) return;

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setSelectedLead(null);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedLead]);

    return (
        <div className="w-full text-white">
            <div className="section-header">
                <h2 className="forum intake-heading">
                    Lead <span className="section-heading-accent">Management</span>
                </h2>
                <p className="section-guide">
                    Track incoming leads, log follow-ups, and convert qualified inquiries into bookings.
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:h-[680px]">
                {/* Left Column: Compact Leads Pipeline + CSV Export */}
                <div className="lg:col-span-7 lg:h-full lg:min-h-0">
                    <LeadsPipeline
                        env={env}
                        selectedLeadId={selectedLead?.id || null}
                        onSelectLead={(lead) => setSelectedLead(lead)}
                        pendingRecordId={pendingRecordId}
                        onClearPendingTarget={onClearPendingTarget}
                    />
                </div>

                {/* Right Column: LeadManager swaps in over LeadManualIntake for the active record */}
                <div className="lg:col-span-5 lg:h-full lg:min-h-0">
                    {selectedLead ? (
                        <LeadManager
                            lead={selectedLead}
                            env={env}
                            onClose={() => setSelectedLead(null)}
                            onNavigateToRecord={onNavigateToRecord}
                        />
                    ) : (
                        <LeadManualIntake env={env} />
                    )}
                </div>
            </div>

        </div>
    );
}

import React, { useState, useEffect } from 'react';
import LeadsPipeline from './LeadsPipeline';
import LeadManualIntake from './LeadManualIntake';
import LeadManager from './LeadManager';
import {
    subscribeToClients,
    normalizeEmail,
    normalizePhoneDigits,
} from '../../../services/clientService';

export default function LeadManagement({
    env = 'test',
    pendingRecordId = null,
    onClearPendingTarget,
    onNavigateToRecord,
}) {

    const [selectedLead, setSelectedLead] = useState(null);

    const [clientStatusLookup, setClientStatusLookup] = useState({
        byId: {},
        byEmail: {},
        byPhone: {},
    });

    // Subscribe to Clients as the single source of truth for VIP / Do Not Book badges
    useEffect(() => {
        const unsubscribe = subscribeToClients(env, (clients) => {
            const byId = {};
            const byEmail = {};
            const byPhone = {};

            clients.forEach((c) => {
                if (!c.status) return;
                const idKey = c.clientId || c.id;
                if (idKey) byId[idKey] = c.status;
                if (c.email) byEmail[normalizeEmail(c.email)] = c.status;
                if (c.phoneNormalized) byPhone[c.phoneNormalized] = c.status;
            });

            setClientStatusLookup({ byId, byEmail, byPhone });
        });

        return () => unsubscribe();
    }, [env]);

    const resolveLeadClientStatus = (lead) => {
        if (!lead) return null;
        if (lead.clientId && clientStatusLookup.byId[lead.clientId]) {
            return clientStatusLookup.byId[lead.clientId];
        }
        const emailKey = normalizeEmail(lead.email);
        if (emailKey && clientStatusLookup.byEmail[emailKey]) {
            return clientStatusLookup.byEmail[emailKey];
        }
        const phoneKey = lead.phoneNormalized || normalizePhoneDigits(lead.phone);
        if (phoneKey && clientStatusLookup.byPhone[phoneKey]) {
            return clientStatusLookup.byPhone[phoneKey];
        }
        return null;
    };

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
                        resolveClientStatus={resolveLeadClientStatus}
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
                            clientStatus={resolveLeadClientStatus(selectedLead)}
                        />
                    ) : (
                        <LeadManualIntake env={env} />
                    )}
                </div>
            </div>

        </div>
    );
}

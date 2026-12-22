import React, { useState, useEffect } from 'react';
import ClientsDirectory from './ClientsDirectory';
import ClientManualEntry from './ClientManualEntry';
import ClientManager from './ClientManager';

/**
 * Top-level Client Management workspace.
 * Mirrors LeadManagement: fixed 680px two-column grid on desktop where
 * ClientManager swaps in over ClientManualEntry for the selected client.
 */
export default function ClientManagement({
    env = 'test',
    currentUserEmail = '',
    pendingRecordId = null,
    onClearPendingTarget,
    onNavigateToRecord,
}) {
    const [selectedClient, setSelectedClient] = useState(null);

    useEffect(() => {
        setSelectedClient(null);
    }, [env]);

    useEffect(() => {
        if (!selectedClient) return undefined;

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setSelectedClient(null);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedClient]);

    return (
        <div className="client-management-shell">
            <div className="section-header">
                <h2 className="forum intake-heading">
                    Client <span className="section-heading-accent">Management</span>
                </h2>
                <p className="section-guide">
                    Search your customer directory, manage VIP or Do Not Book flags, and review lifetime booking history.
                </p>
            </div>

            <div className="client-management-grid">
                {/* Left Column: Fixed-Height Searchable Client Directory */}
                <div className="client-management-col--left">
                    <ClientsDirectory
                        env={env}
                        selectedClientId={selectedClient?.id || null}
                        onSelectClient={(client) => setSelectedClient(client)}
                        pendingRecordId={pendingRecordId}
                        onClearPendingTarget={onClearPendingTarget}
                    />
                </div>

                {/* Right Column: ClientManager swaps in over ClientManualEntry */}
                <div className="client-management-col--right">
                    {selectedClient ? (
                        <ClientManager
                            env={env}
                            client={selectedClient}
                            currentUserEmail={currentUserEmail}
                            onClose={() => setSelectedClient(null)}
                            onNavigateToRecord={onNavigateToRecord}
                        />
                    ) : (
                        <ClientManualEntry
                            env={env}
                            currentUserEmail={currentUserEmail}
                        />
                    )}
                </div>
            </div>
        </div>
    );
}

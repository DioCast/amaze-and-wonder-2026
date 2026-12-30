import React, { useState, useEffect } from 'react';
import EventsPipeline from './EventsPipeline';
import EventManualBookingIntake from './EventManualBookingIntake';
import EventManager from './EventManager';
import { subscribeToClients } from '../../../services/clientService';

export default function EventManagement({
    env = 'test',
    pendingRecordId = null,
    onClearPendingTarget,
    onNavigateToRecord,
}) {
    const [selectedEvent, setSelectedEvent] = useState(null);

    const [clientStatusMap, setClientStatusMap] = useState({});

    // Subscribe to Clients as the single source of truth for VIP / Do Not Book badges
    useEffect(() => {
        const unsubscribe = subscribeToClients(env, (clients) => {
            const nextMap = {};
            clients.forEach((c) => {
                const key = c.clientId || c.id;
                if (key && c.status) {
                    nextMap[key] = c.status;
                }
            });
            setClientStatusMap(nextMap);
        });

        return () => unsubscribe();
    }, [env]);

    // Clear the active selection whenever the environment toggles to prevent cross-env edits
    useEffect(() => {
        setSelectedEvent(null);
    }, [env]);

    // Allow Escape key to close EventManager and return to Manual Booking Intake
    useEffect(() => {
        if (!selectedEvent) return;

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setSelectedEvent(null);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedEvent]);

    return (
        <div className="w-full text-white">
            <div className="section-header">
                <h2 className="forum intake-heading">
                    Event <span className="section-heading-accent">Management</span>
                </h2>
                <p className="section-guide">
                    Review incoming bookings, manage event logistics, and control public show visibility.
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:h-[680px]">
                {/* Left Column: Events Pipeline + CSV Export */}
                <div className="lg:col-span-7 lg:h-full lg:min-h-0">
                    <EventsPipeline
                        env={env}
                        selectedEventId={selectedEvent?.id || null}
                        onSelectEvent={(evt) => setSelectedEvent(evt)}
                        pendingRecordId={pendingRecordId}
                        onClearPendingTarget={onClearPendingTarget}
                        clientStatusMap={clientStatusMap}
                    />
                </div>

                {/* Right Column: EventManager swaps in over EventManualBookingIntake for the active record */}
                <div className="lg:col-span-5 lg:h-full lg:min-h-0">
                    {selectedEvent ? (
                        <EventManager
                            eventData={selectedEvent}
                            env={env}
                            onClose={() => setSelectedEvent(null)}
                            onNavigateToRecord={onNavigateToRecord}
                            clientStatus={
                                selectedEvent.clientId
                                    ? clientStatusMap[selectedEvent.clientId]
                                    : null
                            }
                        />
                    ) : (
                        <EventManualBookingIntake
                            env={env}
                            onNavigateToRecord={onNavigateToRecord}
                        />
                    )}
                </div>
            </div>
        </div>
    );
}

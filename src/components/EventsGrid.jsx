import React, { useState, useEffect } from 'react';
import EventCard from './EventCard';
import {
    subscribeToUpcomingEvents,
    subscribeToPastEvents,
} from '../services/eventService';

// Centralize per-variant behavior outside the component so references stay stable
const GRID_CONFIG = {
    upcoming: {
        heading: 'Upcoming Events',
        loadingText: 'Loading upcoming events...',
        emptyText: 'No upcoming events currently scheduled.',
        subscribe: subscribeToUpcomingEvents,
    },
    past: {
        heading: 'Past Events',
        loadingText: 'Loading past events...',
        emptyText: 'No past events to display yet.',
        subscribe: subscribeToPastEvents,
    },
};

export default function EventsGrid({ variant = 'upcoming' }) {
    const [events, setEvents] = useState([]);
    const [isLoading, setIsLoading] = useState(true);

    // Fall back safely to 'upcoming' if an unexpected variant prop is passed
    const activeConfig = GRID_CONFIG[variant] || GRID_CONFIG.upcoming;

    useEffect(() => {
        setIsLoading(true);

        // Subscribe via the centralized service layer (enforces eventStatus, isPublished, and date filters)
        const unsubscribe = activeConfig.subscribe(
            (liveEvents) => {
                setEvents(liveEvents);
                setIsLoading(false);
            },
            () => {
                // Ensure the loading state clears cleanly if Firestore reports a missing composite index
                setIsLoading(false);
            }
        );

        // Detach the real-time listener on unmount or variant change
        return () => unsubscribe();
    }, [variant, activeConfig]);

    return (
        <div className="w-full text-white">
            <h2 className="forum text-3xl font-bold mb-6 border-b border-[#333] pb-3">
                {activeConfig.heading}
            </h2>

            {isLoading ? (
                <div className="text-center text-gray-400 py-10">
                    {activeConfig.loadingText}
                </div>
            ) : events.length === 0 ? (
                <div className="text-center text-gray-500 py-10">
                    {activeConfig.emptyText}
                </div>
            ) : (
                /* Mobile: 1 col, Tablet: 2 cols, Desktop: 4 cols (matches service limit(4)) */
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
                    {events.map((event) => (
                        <EventCard key={event.id} event={event} variant={variant} />
                    ))}
                </div>
            )}
        </div>
    );
}
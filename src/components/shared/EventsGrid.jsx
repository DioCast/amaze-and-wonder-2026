import React, { useState, useEffect } from 'react';
import EventCard from './EventCard';
import {
    subscribeToUpcomingEvents,
    subscribeToPastEvents,
} from '../../services/eventService';

// Centralize per-variant behavior outside the component so references stay stable
const GRID_CONFIG = {
    upcoming: {
        headingPrefix: 'Upcoming',
        headingAccent: 'Events',
        guideText: 'Live preview of published upcoming shows as they will appear on the public website.',
        loadingText: 'Loading upcoming events...',
        emptyText: 'No upcoming events currently scheduled.',
        subscribe: subscribeToUpcomingEvents,
    },
    past: {
        headingPrefix: 'Past',
        headingAccent: 'Events',
        guideText: 'Published past shows archived for public display.',
        loadingText: 'Loading past events...',
        emptyText: 'No past events to display yet.',
        subscribe: subscribeToPastEvents,
    },
};

export default function EventsGrid({ variant = 'upcoming', env = 'prod' }) {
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
            },
            env
        );

        // Detach the real-time listener on unmount or variant/env change
        return () => unsubscribe();
    }, [variant, env, activeConfig]);

    return (
        <div className="w-full text-white">
            <div className="section-header">
                <h2 className="forum intake-heading">
                    {activeConfig.headingPrefix}{' '}
                    <span className="section-heading-accent">
                        {activeConfig.headingAccent}
                    </span>
                </h2>
                <p className="section-guide">{activeConfig.guideText}</p>
            </div>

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
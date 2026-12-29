import React, { useState, useEffect } from 'react';
import {
    getTicketStatusPillClass,
    shouldShowPublicTicketBadge,
} from '../../constants/bookingOptions';
import {
    resolveInitialIsTicketed,
    resolveInitialTicketStatus,
} from '../../utils/bookingAudit';

const DEFAULT_EVENT_IMAGE = '/images/placeholder.png';

/**
 * Formats an upcoming event's date and optional 24-hour time string
 * (e.g., "2026-10-12", "19:30" -> "Mon, Oct 12 • 7:30 PM").
 * Guards against non-ISO values like "TBD" so "Invalid Date" never renders.
 */
const formatUpcomingDateTime = (dateStr, timeStr) => {
    if (!dateStr) return '';

    const dateObj = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(dateObj.getTime())) return dateStr;

    const formattedDate = dateObj.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
    });

    let formattedTime = '';
    if (timeStr && timeStr.includes(':')) {
        const [hours, minutes] = timeStr.split(':');
        const h = parseInt(hours, 10);
        if (!Number.isNaN(h)) {
            const ampm = h >= 12 ? 'PM' : 'AM';
            const h12 = h % 12 || 12;
            const minStr = !minutes || minutes === '00' ? '' : `:${minutes}`;
            formattedTime = ` • ${h12}${minStr} ${ampm}`;
        }
    }

    return `${formattedDate}${formattedTime}`;
};

/**
 * Formats a past event's date in the same editorial style as upcoming events,
 * adding the year and omitting the time (e.g., "2026-09-12" -> "Sat, Sep 12, 2026").
 */
const formatPastDate = (dateStr) => {
    if (!dateStr) return '';

    const dateObj = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(dateObj.getTime())) return dateStr;

    return dateObj.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
};

export default function EventCard({ event, variant = 'upcoming' }) {
    const isPast = variant === 'past';
    const {
        imageURL,
        eventTitle,
        eventVenueName,
        eventDate,
        eventTime,
        eventOverview,
        ticketURL,
        ticketPrice,
    } = event;

    const normalizedImageURL =
        typeof imageURL === 'string' ? imageURL.trim() : '';
    const [imgSrc, setImgSrc] = useState(
        normalizedImageURL || DEFAULT_EVENT_IMAGE,
    );
    const [imageFailed, setImageFailed] = useState(false);

    useEffect(() => {
        setImgSrc(normalizedImageURL || DEFAULT_EVENT_IMAGE);
        setImageFailed(false);
    }, [event?.id, normalizedImageURL]);

    const handleImageError = () => {
        if (imgSrc !== DEFAULT_EVENT_IMAGE) {
            setImgSrc(DEFAULT_EVENT_IMAGE);
            return;
        }
        setImageFailed(true);
    };

    // Hydrate ticketing status consistently with EventsPipeline and EventManager
    const isTicketed = resolveInitialIsTicketed(event);
    const ticketStatus = isTicketed
        ? resolveInitialTicketStatus(event, isTicketed)
        : '';

    // Surface the red "Sold Out" badge on both Upcoming (scarcity) and Past (social proof) cards
    const showTicketBadge =
        isTicketed && shouldShowPublicTicketBadge(ticketStatus);

    // Derive Upcoming CTA state from normalized ticketStatus + URL presence
    const isOnSaleNow = ticketStatus === 'On Sale Now';
    const isSoldOut = ticketStatus === 'Sold Out';
    const isNotYetOnSale = !isOnSaleNow && !isSoldOut;
    const trimmedTicketURL = typeof ticketURL === 'string' ? ticketURL.trim() : '';

    // Display "Price TBD" only during pre-sale; hide empty/zero prices on live or sold-out shows
    const numericPrice = Number(ticketPrice);
    const hasPrice = Number.isFinite(numericPrice) && numericPrice > 0;
    const priceLabel = hasPrice
        ? `From $${numericPrice.toFixed(2)}`
        : isNotYetOnSale
            ? 'Price TBD'
            : '';

    return (
        <div className="flex flex-col bg-[#2a2828] rounded-xl border border-[#444] overflow-hidden w-full h-full shadow-md">
            {/* Upcoming uses a 16:9 widescreen frame; Past uses 4:3 for a compact, squarish tile */}
            <div
                className={`w-full ${isPast ? 'aspect-[4/3]' : 'aspect-[16/9]'
                    } bg-[#1a1a1a] relative shrink-0`}
            >
                {!imageFailed ? (
                    <img
                        src={imgSrc}
                        alt={eventTitle || 'Event image'}
                        onError={handleImageError}
                        className="absolute inset-0 w-full h-full object-cover"
                    />
                ) : (
                    <div className="flex items-center justify-center w-full h-full text-gray-500 text-sm font-medium">
                        No Image Available
                    </div>
                )}

                {/* Upper-right "Sold Out" pill overlay (positioned via global.css) */}
                {showTicketBadge && (
                    <span
                        className={`${getTicketStatusPillClass(ticketStatus)} event-card-ticket-badge`}
                    >
                        {ticketStatus}
                    </span>
                )}
            </div>

            {/* Card Text Content */}
            <div className={`flex flex-col flex-1 ${isPast ? 'p-4' : 'p-5'}`}>
                <h3
                    className={`font-bold text-white leading-tight ${isPast ? 'text-base mb-1.5 line-clamp-2' : 'text-[1.15rem] mb-2'
                        }`}
                >
                    {eventTitle || 'Event Title TBD'}
                </h3>

                {isPast ? (
                    /* Past variant: editorial date with year (no time) + single-line venue */
                    <div className="mb-2.5">
                        <p className="text-xs font-semibold text-gray-200 mb-0.5">
                            {formatPastDate(eventDate)}
                        </p>
                        {eventVenueName && (
                            <p className="text-xs font-medium text-gray-400 truncate">
                                {eventVenueName}
                            </p>
                        )}
                    </div>
                ) : (
                    /* Upcoming variant: full weekday/date/time + venue name */
                    <div className="mb-3">
                        <p className="text-[0.95rem] font-bold text-gray-200 mb-1">
                            {formatUpcomingDateTime(eventDate, eventTime)}
                        </p>
                        <p className="text-sm font-medium text-gray-400">
                            {eventVenueName || 'Venue TBD'}
                        </p>
                    </div>
                )}

                {/* Short clamped overview keeps card heights uniform across each row */}
                <p
                    className={
                        isPast
                            ? 'text-xs text-gray-400 line-clamp-2'
                            : `text-sm text-gray-300 line-clamp-3${isTicketed ? ' mb-6' : ''}`
                    }
                >
                    {eventOverview || 'No description provided.'}
                </p>

                {/* Ticket Price & Status-Driven CTA (Upcoming ticketed events only) */}
                {!isPast && isTicketed && (
                    <div className="mt-auto pt-2">
                        {priceLabel && (
                            <div className="text-sm font-bold text-white mb-2">
                                {priceLabel}
                            </div>
                        )}

                        {isSoldOut ? (
                            <button
                                type="button"
                                disabled
                                className="event-card-cta-disabled"
                            >
                                Sold Out
                            </button>
                        ) : isOnSaleNow ? (
                            trimmedTicketURL ? (
                                <a
                                    href={trimmedTicketURL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="block w-full text-center py-2.5 px-4 rounded-lg font-semibold text-sm bg-[#EAB308] text-black hover:bg-yellow-400 transition-colors"
                                >
                                    Get Tickets
                                </a>
                            ) : (
                                <div className="event-card-cta-door">
                                    Tickets at the Door
                                </div>
                            )
                        ) : (
                            <button
                                type="button"
                                disabled
                                className="event-card-cta-disabled"
                            >
                                Tickets Coming Soon
                            </button>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

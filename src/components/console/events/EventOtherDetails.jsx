import React from 'react';
import { TICKET_STATUS_OPTIONS } from '../../../constants/bookingOptions';

export default function EventOtherDetails({
    imageURL, setImageURL,
    // Safe defaults guard against partially hydrated or standalone renders
    isTicketed = false, setIsTicketed = () => { },
    ticketURL, setTicketURL,
    ticketPrice, setTicketPrice,
    ticketStatus = '', setTicketStatus = () => { },
    eventOverview, setEventOverview,
}) {
    const effectiveTicketStatus = ticketStatus || TICKET_STATUS_OPTIONS[0];

    // Preserve any legacy or manually edited Firestore ticketStatus outside the normalized list
    const isLegacyTicketStatus =
        Boolean(ticketStatus) && !TICKET_STATUS_OPTIONS.includes(ticketStatus);

    // Option A failsafe: warn staff when a live show has no online checkout URL
    const showDoorOnlyWarning =
        Boolean(isTicketed) &&
        effectiveTicketStatus === 'On Sale Now' &&
        !String(ticketURL || '').trim();

    // Ensure enabling ticketing always initializes a valid default status
    // without wiping local URL/price inputs if staff accidentally toggle off and back on
    const handleTicketedToggle = (e) => {
        const checked = e.target.checked;
        setIsTicketed(checked);
        if (checked && !ticketStatus) {
            setTicketStatus(TICKET_STATUS_OPTIONS[0]);
        }
    };

    return (
        <div className="event-section-card">
            <h3 className="event-section-heading">
                Other Details
            </h3>

            {/* Event Promo / Card Image URL */}
            <div className="drawer-field-group">
                <label className="drawer-label">
                    Image URL
                </label>
                <input
                    type="text"
                    value={imageURL}
                    onChange={(e) => setImageURL(e.target.value)}
                    className="drawer-input drawer-input--dark"
                    placeholder="https://..."
                />
            </div>

            {/* Ticketing Toggle & Conditional Fields */}
            <div className="event-subpanel">
                <label className="event-checkbox-card-label">
                    <input
                        type="checkbox"
                        checked={Boolean(isTicketed)}
                        onChange={handleTicketedToggle}
                        className="event-section-checkbox"
                    />
                    <span>
                        <span className="event-checkbox-card-title">
                            Ticketed Event
                        </span>
                        <span className="event-checkbox-card-sub">
                            Enable if this show sells public tickets (displays ticket status in the pipeline and public card).
                        </span>
                    </span>
                </label>

                {isTicketed && (
                    <div className="event-subpanel-body">
                        <div className="drawer-field-group">
                            <label className="drawer-label">
                                Ticket URL
                            </label>
                            <input
                                type="text"
                                value={ticketURL}
                                onChange={(e) => setTicketURL(e.target.value)}
                                className="drawer-input drawer-input--dark"
                                placeholder="https://eventbrite.com/..."
                            />
                            {showDoorOnlyWarning && (
                                <div role="status" className="drawer-hint-warning">
                                    No Ticket URL entered — public card will display{' '}
                                    <strong>“Tickets at the Door”</strong>. Paste a URL
                                    for an active <strong>“Get Tickets”</strong> button.
                                </div>
                            )}
                        </div>

                        <div className="event-section-grid event-section-grid--flush">
                            <div className="event-section-cell">
                                <label className="drawer-label">
                                    Ticket Price
                                </label>
                                <div className="event-currency-wrap">
                                    <span className="event-currency-prefix">$</span>
                                    <input
                                        type="number"
                                        value={ticketPrice}
                                        onChange={(e) => setTicketPrice(e.target.value)}
                                        className="drawer-input drawer-input--dark drawer-input--currency"
                                        placeholder="0.00"
                                    />
                                </div>
                            </div>

                            <div className="event-section-cell">
                                <label className="drawer-label">
                                    Ticket Status
                                </label>
                                <select
                                    value={effectiveTicketStatus}
                                    onChange={(e) => setTicketStatus(e.target.value)}
                                    className="drawer-input drawer-input--dark"
                                >
                                    {isLegacyTicketStatus && (
                                        <option value={ticketStatus}>
                                            {ticketStatus} (Legacy)
                                        </option>
                                    )}
                                    {TICKET_STATUS_OPTIONS.map((status) => (
                                        <option key={status} value={status}>
                                            {status}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Public / Internal Event Summary */}
            <div>
                <label className="drawer-label">
                    Event Overview
                </label>
                <textarea
                    rows="3"
                    value={eventOverview}
                    onChange={(e) => setEventOverview(e.target.value)}
                    className="drawer-input drawer-input--dark drawer-textarea--resizable"
                />
            </div>
        </div>
    );
}

import React from 'react';
import { TICKET_STATUS_OPTIONS } from '../../constants/bookingOptions';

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
        <div className="p-4 mb-6 bg-[#262626] border border-[#333] rounded-md shadow-sm">
            <h3 className="mb-4 text-xs font-bold text-white uppercase tracking-wider border-b border-[#444] pb-2">
                Other Details
            </h3>

            {/* Event Promo / Card Image URL */}
            <div className="mb-4">
                <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                    Image URL
                </label>
                <input
                    type="text"
                    value={imageURL}
                    onChange={(e) => setImageURL(e.target.value)}
                    className="w-full py-2 px-3 text-sm border border-[#444] bg-[#1a1a1a] text-white rounded outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-colors"
                    placeholder="https://..."
                />
            </div>

            {/* Ticketing Toggle & Conditional Fields */}
            <div className="mb-4 p-3 bg-[#1f1f1f] border border-[#3a3a3a] rounded">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                        type="checkbox"
                        checked={Boolean(isTicketed)}
                        onChange={handleTicketedToggle}
                        className="mt-0.5 h-4 w-4 accent-[#EAB308] cursor-pointer"
                    />
                    <span>
                        <span className="block text-xs font-semibold text-white uppercase tracking-wide">
                            Ticketed Event
                        </span>
                        <span className="block text-xs text-gray-400 mt-0.5">
                            Enable if this show sells public tickets (displays ticket status in the pipeline and public card).
                        </span>
                    </span>
                </label>

                {isTicketed && (
                    <div className="mt-4 pt-4 border-t border-[#333]">
                        <div className="mb-4">
                            <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                                Ticket URL
                            </label>
                            <input
                                type="text"
                                value={ticketURL}
                                onChange={(e) => setTicketURL(e.target.value)}
                                className="w-full py-2 px-3 text-sm border border-[#444] bg-[#1a1a1a] text-white rounded outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-colors"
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

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                                    Ticket Price
                                </label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-400 font-medium">
                                        $
                                    </span>
                                    <input
                                        type="number"
                                        value={ticketPrice}
                                        onChange={(e) => setTicketPrice(e.target.value)}
                                        className="w-full py-2 pr-3 pl-7 text-sm border border-[#444] bg-[#1a1a1a] text-white rounded outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-colors"
                                        placeholder="0.00"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                                    Ticket Status
                                </label>
                                <select
                                    value={effectiveTicketStatus}
                                    onChange={(e) => setTicketStatus(e.target.value)}
                                    className="w-full py-2 px-3 text-sm border border-[#444] bg-[#1a1a1a] text-white rounded outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-colors"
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
                <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                    Event Overview
                </label>
                <textarea
                    rows="3"
                    value={eventOverview}
                    onChange={(e) => setEventOverview(e.target.value)}
                    className="w-full py-2 px-3 text-sm border border-[#444] bg-[#1a1a1a] text-white rounded outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-colors resize-y"
                />
            </div>
        </div>
    );
}
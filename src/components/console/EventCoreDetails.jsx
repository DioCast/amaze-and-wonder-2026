import React from 'react';

export default function EventCoreDetails({
    eventTitle, setEventTitle,
    eventType, setEventType,
    eventDate, setEventDate,
    eventTime, setEventTime,
    eventSize, setEventSize,
    eventVenueName, setEventVenueName,
    eventVenueAddress, setEventVenueAddress,
    isPublished, setIsPublished
}) {
    return (
        <div className="p-4 mb-6 bg-[#262626] border border-[#333] rounded-md shadow-sm">
            <h3 className="mb-4 text-xs font-bold text-white uppercase tracking-wider border-b border-[#444] pb-2">
                Event Core Details
            </h3>

            {/* Public display gate: controls whether a Confirmed/Completed event appears on public grids */}
            <div className="mb-4 flex items-center">
                <label className="flex items-center cursor-pointer group">
                    <input
                        type="checkbox"
                        checked={!!isPublished}
                        onChange={(e) => setIsPublished(e.target.checked)}
                        className="w-5 h-5 accent-[#EAB308] bg-[#1a1a1a] border-[#444] rounded cursor-pointer"
                    />
                    <span className="ml-2 text-sm font-bold text-gray-300 group-hover:text-white transition-colors">
                        Publish to Events
                    </span>
                </label>
            </div>

            <div className="mb-4">
                <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                    Event Title
                </label>
                <input
                    type="text"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    className="w-full py-2 px-3 text-sm border border-[#444] bg-[#1a1a1a] text-white rounded outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-colors"
                />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                    <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                        Event Date
                    </label>
                    {/* Invert webkit picker icon so the calendar glyph stays visible on dark backgrounds */}
                    <input
                        type="date"
                        value={eventDate}
                        onChange={(e) => setEventDate(e.target.value)}
                        className="w-full py-2 px-3 text-sm border border-[#444] bg-[#1a1a1a] text-white rounded outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-colors [&::-webkit-calendar-picker-indicator]:filter [&::-webkit-calendar-picker-indicator]:invert"
                    />
                </div>
                <div>
                    <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                        Event Time
                    </label>
                    <input
                        type="time"
                        value={eventTime}
                        onChange={(e) => setEventTime(e.target.value)}
                        className="w-full py-2 px-3 text-sm border border-[#444] bg-[#1a1a1a] text-white rounded outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-colors [&::-webkit-calendar-picker-indicator]:filter [&::-webkit-calendar-picker-indicator]:invert"
                    />
                </div>
                <div>
                    <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                        Event Type
                    </label>
                    {/* Values align strictly with the backend AI extraction prompt enum */}
                    <select
                        value={eventType}
                        onChange={(e) => setEventType(e.target.value)}
                        className="w-full py-2 px-3 text-sm border border-[#444] bg-[#1a1a1a] text-white rounded outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-colors"
                    >
                        <option value="">Select...</option>
                        <option value="Corporate">Corporate</option>
                        <option value="Private">Private</option>
                        <option value="Public">Public</option>
                        <option value="Fundraising">Fundraising</option>
                        <option value="Birthday">Birthday</option>
                        <option value="School">School</option>
                        <option value="Other">Other</option>
                        <option value="Unknown">Unknown</option>
                    </select>
                </div>
                <div>
                    <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                        Audience Size
                    </label>
                    {/* Numeric input enforces clean guest counts matching Firestore's number field */}
                    <input
                        type="number"
                        min="0"
                        value={eventSize}
                        onChange={(e) => setEventSize(e.target.value)}
                        className="w-full py-2 px-3 text-sm border border-[#444] bg-[#1a1a1a] text-white rounded outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-colors"
                    />
                </div>
            </div>

            {/* Venue blocks kept full width to prevent truncation on long venue names and addresses */}
            <div className="mb-4">
                <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                    Venue Name
                </label>
                <input
                    type="text"
                    value={eventVenueName}
                    onChange={(e) => setEventVenueName(e.target.value)}
                    className="w-full py-2 px-3 text-sm border border-[#444] bg-[#1a1a1a] text-white rounded outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-colors"
                />
            </div>

            <div>
                <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                    Venue Address
                </label>
                <textarea
                    rows="2"
                    value={eventVenueAddress}
                    onChange={(e) => setEventVenueAddress(e.target.value)}
                    className="w-full py-2 px-3 text-sm border border-[#444] bg-[#1a1a1a] text-white rounded outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-colors resize-none"
                />
            </div>
        </div>
    );
}
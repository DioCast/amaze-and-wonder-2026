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
        <div className="event-section-card">
            <h3 className="event-section-heading">
                Event Core Details
            </h3>

            {/* Public display gate: controls whether a Confirmed/Completed event appears on public grids */}
            <div className="event-section-checkbox-row">
                <label className="event-section-checkbox-label">
                    <input
                        type="checkbox"
                        checked={!!isPublished}
                        onChange={(e) => setIsPublished(e.target.checked)}
                        className="event-section-checkbox"
                    />
                    <span>Publish to Events</span>
                </label>
            </div>

            <div className="drawer-field-group">
                <label className="drawer-label">
                    Event Title
                </label>
                <input
                    type="text"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    className="drawer-input drawer-input--dark"
                />
            </div>

            <div className="event-section-grid">
                <div className="event-section-cell">
                    <label className="drawer-label">
                        Event Date
                    </label>
                    <input
                        type="date"
                        value={eventDate}
                        onChange={(e) => setEventDate(e.target.value)}
                        className="drawer-input drawer-input--dark"
                    />
                </div>
                <div className="event-section-cell">
                    <label className="drawer-label">
                        Event Time
                    </label>
                    <input
                        type="time"
                        value={eventTime}
                        onChange={(e) => setEventTime(e.target.value)}
                        className="drawer-input drawer-input--dark"
                    />
                </div>
                <div className="event-section-cell">
                    <label className="drawer-label">
                        Event Type
                    </label>
                    {/* Values align strictly with the backend AI extraction prompt enum */}
                    <select
                        value={eventType}
                        onChange={(e) => setEventType(e.target.value)}
                        className="drawer-input drawer-input--dark"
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
                <div className="event-section-cell">
                    <label className="drawer-label">
                        Audience Size
                    </label>
                    {/* Numeric input enforces clean guest counts matching Firestore's number field */}
                    <input
                        type="number"
                        min="0"
                        value={eventSize}
                        onChange={(e) => setEventSize(e.target.value)}
                        className="drawer-input drawer-input--dark"
                    />
                </div>
            </div>

            {/* Venue blocks kept full width to prevent truncation on long venue names and addresses */}
            <div className="drawer-field-group">
                <label className="drawer-label">
                    Venue Name
                </label>
                <input
                    type="text"
                    value={eventVenueName}
                    onChange={(e) => setEventVenueName(e.target.value)}
                    className="drawer-input drawer-input--dark"
                />
            </div>

            <div>
                <label className="drawer-label">
                    Venue Address
                </label>
                <textarea
                    rows="2"
                    value={eventVenueAddress}
                    onChange={(e) => setEventVenueAddress(e.target.value)}
                    className="drawer-input drawer-input--dark drawer-textarea"
                />
            </div>
        </div>
    );
}

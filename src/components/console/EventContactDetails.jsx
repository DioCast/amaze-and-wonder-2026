import React, { useState } from 'react';
import {
    LEAD_SOURCE_OPTIONS,
    SOCIAL_PLATFORM_OPTIONS,
    formatIntakeChannel,
} from '../../constants/bookingOptions';

export default function EventContactDetails({
    bookingId = '',
    clientId = '',
    leadId = '',
    firstName, setFirstName,
    lastName, setLastName,
    clientPhone, setClientPhone,
    clientEmail, setClientEmail,
    requestDate,
    leadSource = '', setLeadSource = () => { },
    leadSourceDetails = '', setLeadSourceDetails = () => { },
    intakeChannel = '',
}) {
    const [copiedField, setCopiedField] = useState('');

    // Safely format Firestore timestamp or fallback to string
    const displayDate = requestDate?.toDate
        ? requestDate.toDate().toLocaleString()
        : (requestDate || 'N/A');

    const handleCopy = async (fieldKey, value) => {
        if (!value) return;
        try {
            await navigator.clipboard.writeText(value);
            setCopiedField(fieldKey);
            setTimeout(() => setCopiedField(''), 1800);
        } catch (err) {
            console.error(`Failed to copy ${fieldKey}:`, err);
        }
    };

    const isSocialMedia = leadSource === 'Social Media';

    // Preserve any legacy or manually edited Firestore values that fall outside normalized lists
    const isLegacyLeadSource = Boolean(leadSource) && !LEAD_SOURCE_OPTIONS.includes(leadSource);
    const isLegacySocialPlatform =
        isSocialMedia &&
        Boolean(leadSourceDetails) &&
        !SOCIAL_PLATFORM_OPTIONS.includes(leadSourceDetails);

    // Clear dependent details whenever the primary source changes to prevent mismatched attribution
    const handleLeadSourceChange = (e) => {
        const nextSource = e.target.value;
        setLeadSource(nextSource);
        setLeadSourceDetails('');
    };

    const isSourceDetailsDisabled = !leadSource && !leadSourceDetails;

    return (
        <div className="event-section-card">
            <h3 className="event-section-heading">
                Client Contact Details
            </h3>

            {/* Row 1: Client First & Last Name */}
            <div className="event-section-grid">
                <div className="event-section-cell">
                    <label className="drawer-label">First Name</label>
                    <input
                        type="text"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        className="drawer-input drawer-input--dark"
                    />
                </div>
                <div className="event-section-cell">
                    <label className="drawer-label">Last Name</label>
                    <input
                        type="text"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        className="drawer-input drawer-input--dark"
                    />
                </div>
            </div>

            {/* Row 2: Direct Contact Info */}
            <div className="event-section-grid">
                <div className="event-section-cell">
                    <label className="drawer-label">Phone</label>
                    <input
                        type="tel"
                        value={clientPhone}
                        onChange={(e) => setClientPhone(e.target.value)}
                        className="drawer-input drawer-input--dark"
                    />
                </div>
                <div className="event-section-cell">
                    <label className="drawer-label">Email</label>
                    <input
                        type="email"
                        value={clientEmail}
                        onChange={(e) => setClientEmail(e.target.value)}
                        className="drawer-input drawer-input--dark"
                    />
                </div>
            </div>

            {/* Row 3: Marketing Attribution (Cascading Social Platform vs. Free-Text Details) */}
            <div className="event-section-grid">
                <div className="event-section-cell">
                    <label className="drawer-label">Lead Source</label>
                    <select
                        value={leadSource}
                        onChange={handleLeadSourceChange}
                        className="drawer-input drawer-input--dark"
                    >
                        <option value="">Not specified</option>
                        {isLegacyLeadSource && (
                            <option value={leadSource}>{leadSource} (Legacy)</option>
                        )}
                        {LEAD_SOURCE_OPTIONS.map((option) => (
                            <option key={option} value={option}>
                                {option}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="event-section-cell">
                    <label className="drawer-label">
                        {isSocialMedia ? 'Social Platform' : 'Source Details'}
                    </label>
                    {isSocialMedia ? (
                        <select
                            value={leadSourceDetails}
                            onChange={(e) => setLeadSourceDetails(e.target.value)}
                            className="drawer-input drawer-input--dark"
                        >
                            <option value="">Select platform...</option>
                            {isLegacySocialPlatform && (
                                <option value={leadSourceDetails}>
                                    {leadSourceDetails} (Legacy)
                                </option>
                            )}
                            {SOCIAL_PLATFORM_OPTIONS.map((platform) => (
                                <option key={platform} value={platform}>
                                    {platform}
                                </option>
                            ))}
                        </select>
                    ) : (
                        <input
                            type="text"
                            value={leadSourceDetails}
                            onChange={(e) => setLeadSourceDetails(e.target.value)}
                            disabled={isSourceDetailsDisabled}
                            placeholder={
                                leadSource
                                    ? 'e.g., Referrer name, venue, or notes...'
                                    : 'Select a lead source first'
                            }
                            className={`drawer-input ${isSourceDetailsDisabled ? 'drawer-input--disabled' : 'drawer-input--dark'}`}
                        />
                    )}
                </div>
            </div>

            {/* Row 4: Read-Only System Metadata (Request Date & Intake Origin) */}
            <div className="event-section-grid">
                <div className="event-section-cell">
                    <label className="drawer-label">Request Date</label>
                    <input
                        type="text"
                        value={displayDate}
                        disabled
                        className="drawer-input drawer-input--disabled"
                    />
                </div>
                <div className="event-section-cell">
                    <label className="drawer-label">Intake Channel</label>
                    <input
                        type="text"
                        value={formatIntakeChannel(intakeChannel)}
                        disabled
                        className="drawer-input drawer-input--disabled"
                    />
                </div>
            </div>

            {/* Row 5: Read-Only Conditional Full-Width Reference IDs (Hidden when empty) */}
            {(clientId || leadId || bookingId) && (
                <div className="event-id-stack">
                    {[
                        { key: 'clientId', label: 'Client ID', value: clientId, colorClass: 'event-id-emerald' },
                        { key: 'leadId', label: 'Lead ID', value: leadId, colorClass: 'event-id-amber' },
                        { key: 'bookingId', label: 'Booking ID', value: bookingId, colorClass: 'event-id-muted' },
                    ]
                        .filter((item) => Boolean(item.value))
                        .map((item) => (
                            <div key={item.key}>
                                <label className="drawer-label">{item.label}</label>
                                <div className="event-id-row">
                                    <input
                                        type="text"
                                        value={item.value}
                                        disabled
                                        className={`drawer-input drawer-input--disabled drawer-input--mono ${item.colorClass}`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => handleCopy(item.key, item.value)}
                                        className="btn-console-action lead-manager-id-copy-btn"
                                        title={`Copy ${item.label}`}
                                    >
                                        {copiedField === item.key ? 'Copied' : 'Copy'}
                                    </button>
                                </div>
                            </div>
                        ))}
                </div>
            )}
        </div>
    );
}

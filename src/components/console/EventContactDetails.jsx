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

    return (
        <div className="p-4 mb-6 bg-[#262626] border border-[#333] rounded-md shadow-sm">
            <h3 className="mb-4 text-xs font-bold text-white uppercase tracking-wider border-b border-[#444] pb-2">
                Client Contact Details
            </h3>

            {/* Row 1: Client First & Last Name */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                    <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                        First Name
                    </label>
                    <input
                        type="text"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        className="w-full py-2 px-3 text-sm border border-[#444] bg-[#1a1a1a] text-white rounded outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-colors"
                    />
                </div>
                <div>
                    <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                        Last Name
                    </label>
                    <input
                        type="text"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        className="w-full py-2 px-3 text-sm border border-[#444] bg-[#1a1a1a] text-white rounded outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-colors"
                    />
                </div>
            </div>

            {/* Row 2: Direct Contact Info */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                    <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                        Phone
                    </label>
                    <input
                        type="tel"
                        value={clientPhone}
                        onChange={(e) => setClientPhone(e.target.value)}
                        className="w-full py-2 px-3 text-sm border border-[#444] bg-[#1a1a1a] text-white rounded outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-colors"
                    />
                </div>
                <div>
                    <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                        Email
                    </label>
                    <input
                        type="email"
                        value={clientEmail}
                        onChange={(e) => setClientEmail(e.target.value)}
                        className="w-full py-2 px-3 text-sm border border-[#444] bg-[#1a1a1a] text-white rounded outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-colors"
                    />
                </div>
            </div>

            {/* Row 3: Marketing Attribution (Cascading Social Platform vs. Free-Text Details) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                    <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                        Lead Source
                    </label>
                    <select
                        value={leadSource}
                        onChange={handleLeadSourceChange}
                        className="w-full py-2 px-3 text-sm border border-[#444] bg-[#1a1a1a] text-white rounded outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-colors"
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

                <div>
                    <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                        {isSocialMedia ? 'Social Platform' : 'Source Details'}
                    </label>
                    {isSocialMedia ? (
                        <select
                            value={leadSourceDetails}
                            onChange={(e) => setLeadSourceDetails(e.target.value)}
                            className="w-full py-2 px-3 text-sm border border-[#444] bg-[#1a1a1a] text-white rounded outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-colors"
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
                            disabled={!leadSource && !leadSourceDetails}
                            placeholder={
                                leadSource
                                    ? 'e.g., Referrer name, venue, or notes...'
                                    : 'Select a lead source first'
                            }
                            className={`w-full py-2 px-3 text-sm rounded outline-none transition-colors ${!leadSource && !leadSourceDetails
                                ? 'border border-[#333] bg-[#333] text-gray-400 cursor-not-allowed'
                                : 'border border-[#444] bg-[#1a1a1a] text-white focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308]'
                                }`}
                        />
                    )}
                </div>
            </div>

            {/* Row 4: Read-Only System Metadata (Request Date & Intake Origin) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                    <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                        Request Date
                    </label>
                    <input
                        type="text"
                        value={displayDate}
                        disabled
                        className="w-full py-2 px-3 text-sm border border-[#333] bg-[#333] text-gray-400 rounded cursor-not-allowed outline-none"
                    />
                </div>
                <div>
                    <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                        Intake Channel
                    </label>
                    <input
                        type="text"
                        value={formatIntakeChannel(intakeChannel)}
                        disabled
                        className="w-full py-2 px-3 text-sm border border-[#333] bg-[#333] text-gray-400 rounded cursor-not-allowed outline-none"
                    />
                </div>
            </div>

            {/* Row 5: Read-Only Conditional Full-Width Reference IDs (Hidden when empty) */}
            {(clientId || leadId || bookingId) && (
                <div className="space-y-4">
                    {[
                        { key: 'clientId', label: 'Client ID', value: clientId, colorClass: 'text-emerald-400' },
                        { key: 'leadId', label: 'Lead ID', value: leadId, colorClass: 'text-amber-400' },
                        { key: 'bookingId', label: 'Booking ID', value: bookingId, colorClass: 'text-gray-300' },
                    ]
                        .filter((item) => Boolean(item.value))
                        .map((item) => (
                            <div key={item.key}>
                                <label className="block text-xs font-semibold text-gray-300 uppercase mb-1">
                                    {item.label}
                                </label>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="text"
                                        value={item.value}
                                        disabled
                                        className={`w-full py-2 px-3 text-sm font-mono border border-[#333] bg-[#333] ${item.colorClass} rounded cursor-not-allowed outline-none`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => handleCopy(item.key, item.value)}
                                        className="px-3 py-2 text-xs font-semibold border border-[#444] bg-[#1a1a1a] text-gray-200 hover:border-[#EAB308] hover:text-[#EAB308] rounded transition-colors shrink-0"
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

import React, { useState, useEffect } from 'react';
import {
    User,
    Mail,
    Phone,
    Briefcase,
    Tag,
    Users,
    Calendar,
    Clock,
    MapPin,
    Building2,
    Send,
    CheckCircle2,
    AlertCircle,
    Hash,
    BadgeCheck,
    Compass,
    Megaphone,
} from 'lucide-react';
import {
    INTAKE_CHANNELS,
    LEAD_SOURCE_OPTIONS,
    SOCIAL_PLATFORM_OPTIONS,
    getLeadSourcePlaceholder,
    formatIntakeChannel,
} from '../../constants/bookingOptions';
import { submitBookingIntake } from '../../services/intakeService';

const DRAFT_STORAGE_KEY = 'manualBookingIntakeDraft';

const INITIAL_FORM_STATE = {
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    leadSource: '',
    leadSourceDetails: '',
    message: '',
    alreadyReplied: false,
};

/**
 * Staff-facing Manual Booking Intake form inside the Event Management Console.
 * Submits structured contact/attribution fields alongside natural-language event
 * notes to processBookingIntake, where Gemini extracts and normalizes the event
 * record before writing to Firestore and dispatching emails.
 */
export default function EventManualBookingIntake({ env = 'prod' }) {
    const [formData, setFormData] = useState(() => ({
        ...INITIAL_FORM_STATE,
        message: localStorage.getItem(DRAFT_STORAGE_KEY) || '',
    }));

    const [status, setStatus] = useState('idle'); // idle | loading | success | error
    const [responseMsg, setResponseMsg] = useState('');
    const [bookingId, setBookingId] = useState('');
    const [bookingData, setBookingData] = useState(null);
    const [submittedNote, setSubmittedNote] = useState('');
    const [submittedAlreadyReplied, setSubmittedAlreadyReplied] = useState(false);

    // Preserve the freeform notes draft across accidental refreshes
    useEffect(() => {
        if (formData.message) {
            localStorage.setItem(DRAFT_STORAGE_KEY, formData.message);
        } else {
            localStorage.removeItem(DRAFT_STORAGE_KEY);
        }
    }, [formData.message]);

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        const nextValue = type === 'checkbox' ? checked : value;

        setFormData((prev) => {
            // Reset dependent details when Lead Source changes so a stale
            // social platform or referrer note never carries into a new category
            if (name === 'leadSource') {
                return {
                    ...prev,
                    leadSource: nextValue,
                    leadSourceDetails: '',
                };
            }

            return {
                ...prev,
                [name]: nextValue,
            };
        });
    };

    const isLoading = status === 'loading';
    const isSocialMedia = formData.leadSource === 'Social Media';
    // Only require leadSourceDetails when Social Media is chosen
    const isSocialPlatformMissing = isSocialMedia && !formData.leadSourceDetails;
    const isSubmitDisabled =
        isLoading ||
        !formData.email.trim() ||
        !formData.leadSource ||
        isSocialPlatformMissing ||
        !formData.message.trim();
    const consoleChannelLabel = formatIntakeChannel(INTAKE_CHANNELS.MANAGEMENT_CONSOLE);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isSubmitDisabled) return;

        // Snapshot values before clearing formData so the post-submit summary stays accurate
        const noteSnapshot = formData.message.trim();
        const alreadyRepliedSnapshot = formData.alreadyReplied;

        setStatus('loading');
        setResponseMsg('');
        setBookingId('');
        setBookingData(null);
        setSubmittedNote(noteSnapshot);
        setSubmittedAlreadyReplied(alreadyRepliedSnapshot);

        const payload = {
            env,
            // Identifies staff-entered bookings for reporting and enables the alreadyReplied email variant
            intakeChannel: INTAKE_CHANNELS.MANAGEMENT_CONSOLE,
            firstName: formData.firstName.trim(),
            lastName: formData.lastName.trim(),
            email: formData.email.trim(),
            phone: formData.phone.trim(),
            leadSource: formData.leadSource,
            leadSourceDetails: formData.leadSourceDetails.trim(),
            message: noteSnapshot,
            alreadyReplied: alreadyRepliedSnapshot,
        };

        try {
            const result = await submitBookingIntake(payload);
            setStatus('success');
            setResponseMsg('Booking request logged and added to the Events Pipeline.');
            setBookingId(result.documentId || '');
            setBookingData(result.data || null);
            setFormData(INITIAL_FORM_STATE);
            localStorage.removeItem(DRAFT_STORAGE_KEY);
        } catch (error) {
            setStatus('error');
            setResponseMsg(error.message || 'Failed to process booking intake.');
        }
    };

    const formatLeadSourceDisplay = (data) => {
        if (!data?.leadSource) return 'Not specified';
        return data.leadSourceDetails
            ? `${data.leadSource} — ${data.leadSourceDetails}`
            : data.leadSource;
    };

    return (
        <div>
            <div className="intake-grid">
                {/* LEFT COLUMN: Title & Staff Workflow Guide */}
                <div>
                    <h2 className="forum intake-heading">
                        Manual <span className="intake-heading-accent">Booking Intake</span>
                    </h2>
                    <p className="intake-subtitle">
                        Log phone calls, texts, direct emails, or in-person leads straight into the
                        Events Pipeline. Event details are extracted automatically from your notes.
                    </p>

                    <div className="intake-guide-card">
                        <span className="intake-guide-title">Quick Staff Tips</span>

                        <p>
                            <strong className="text-white">Gmail Header Paste:</strong> You can paste a
                            full sender header like{' '}
                            <code className="text-[#EAB308]">{'Jane Doe <jane@domain.com>'}</code>{' '}
                            directly into Email. Name and phone can stay blank if they are already in the
                            notes.
                        </p>

                        <p>
                            <strong className="text-white">Already Replied:</strong> Check this box if
                            you already answered the client in Gmail. They still receive their Booking ID
                            summary, without a generic “we just received your request” opener.
                        </p>

                        <p>
                            <strong className="text-white">Lead Source:</strong> Required for
                            pipeline reporting. Select{' '}
                            <em className="text-gray-300">Not sure / Don't remember</em> if the
                            client didn't mention how they found Amaze & Wonder.
                        </p>
                    </div>
                </div>

                {/* RIGHT COLUMN: Structured Intake Form */}
                <div>
                    <form onSubmit={handleSubmit} className="intake-form">
                        {/* Name Row */}
                        <div className="intake-row-2col">
                            <div>
                                <label htmlFor="manual-firstName" className="intake-label">
                                    First Name <span className="intake-label-optional">(Optional)</span>
                                </label>
                                <input
                                    id="manual-firstName"
                                    type="text"
                                    name="firstName"
                                    placeholder="First"
                                    value={formData.firstName}
                                    onChange={handleChange}
                                    disabled={isLoading}
                                    className="intake-input"
                                />
                            </div>

                            <div>
                                <label htmlFor="manual-lastName" className="intake-label">
                                    Last Name <span className="intake-label-optional">(Optional)</span>
                                </label>
                                <input
                                    id="manual-lastName"
                                    type="text"
                                    name="lastName"
                                    placeholder="Last"
                                    value={formData.lastName}
                                    onChange={handleChange}
                                    disabled={isLoading}
                                    className="intake-input"
                                />
                            </div>
                        </div>

                        {/* Email & Phone Row */}
                        <div className="intake-row-2col">
                            <div>
                                <label htmlFor="manual-email" className="intake-label">
                                    Email <span className="intake-label-required">*</span>{' '}
                                    <span className="intake-label-optional">(or Gmail header)</span>
                                </label>
                                {/* Intentionally type="text" so full Gmail sender headers are accepted */}
                                <input
                                    id="manual-email"
                                    type="text"
                                    name="email"
                                    required
                                    placeholder="client@domain.com or Name <email>"
                                    value={formData.email}
                                    onChange={handleChange}
                                    disabled={isLoading}
                                    className="intake-input"
                                />
                            </div>

                            <div>
                                <label htmlFor="manual-phone" className="intake-label">
                                    Phone <span className="intake-label-optional">(Optional)</span>
                                </label>
                                <input
                                    id="manual-phone"
                                    type="tel"
                                    name="phone"
                                    placeholder="(619) 555-0199"
                                    value={formData.phone}
                                    onChange={handleChange}
                                    disabled={isLoading}
                                    className="intake-input"
                                />
                            </div>
                        </div>

                        {/* Lead Attribution Row (Cascading Social Platform vs. Contextual Details) */}
                        <div className="intake-row-2col">
                            <div>
                                <label htmlFor="manual-leadSource" className="intake-label">
                                    Lead Source <span className="intake-label-required">*</span>
                                </label>
                                <select
                                    id="manual-leadSource"
                                    name="leadSource"
                                    required
                                    value={formData.leadSource}
                                    onChange={handleChange}
                                    disabled={isLoading}
                                    className="intake-select"
                                >
                                    <option value="">Select a lead source...</option>
                                    {LEAD_SOURCE_OPTIONS.map((option) => (
                                        <option key={option} value={option}>
                                            {option}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label htmlFor="manual-leadSourceDetails" className="intake-label">
                                    {isSocialMedia ? (
                                        <>
                                            Social Platform{' '}
                                            <span className="intake-label-required">*</span>
                                        </>
                                    ) : (
                                        <>
                                            Source Details{' '}
                                            <span className="intake-label-optional">(Optional)</span>
                                        </>
                                    )}
                                </label>
                                {isSocialMedia ? (
                                    <select
                                        id="manual-leadSourceDetails"
                                        name="leadSourceDetails"
                                        required
                                        value={formData.leadSourceDetails}
                                        onChange={handleChange}
                                        disabled={isLoading}
                                        className="intake-select"
                                    >
                                        <option value="">Select platform...</option>
                                        {SOCIAL_PLATFORM_OPTIONS.map((platform) => (
                                            <option key={platform} value={platform}>
                                                {platform}
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    <input
                                        id="manual-leadSourceDetails"
                                        type="text"
                                        name="leadSourceDetails"
                                        placeholder={getLeadSourcePlaceholder(formData.leadSource)}
                                        value={formData.leadSourceDetails}
                                        onChange={handleChange}
                                        disabled={isLoading}
                                        className="intake-input"
                                    />
                                )}
                            </div>
                        </div>

                        {/* Event Notes / Natural Language Message */}
                        <div>
                            <label htmlFor="manual-message" className="intake-label">
                                Event Notes / Client Message{' '}
                                <span className="intake-label-required">*</span>
                            </label>
                            <textarea
                                id="manual-message"
                                name="message"
                                rows="4"
                                required
                                placeholder="Paste the client's email or summarize the event (e.g., Corporate holiday party for 60 guests on Dec 12 at 7 PM in La Jolla)..."
                                value={formData.message}
                                onChange={handleChange}
                                disabled={isLoading}
                                className="intake-textarea"
                            />
                        </div>

                        {/* Already Replied Toggle */}
                        <label htmlFor="manual-alreadyReplied" className="intake-checkbox-row">
                            <input
                                id="manual-alreadyReplied"
                                type="checkbox"
                                name="alreadyReplied"
                                checked={formData.alreadyReplied}
                                onChange={handleChange}
                                disabled={isLoading}
                                className="intake-checkbox"
                            />
                            <div>
                                <span className="block text-sm font-semibold text-white">
                                    I have already replied to this client directly
                                </span>
                                <span className="block text-xs text-gray-400 mt-0.5">
                                    Adjusts the confirmation email wording so the client receives their
                                    Booking ID without a duplicate “we just got your message” note.
                                </span>
                            </div>
                        </label>

                        {/* Submit Button */}
                        <button
                            type="submit"
                            disabled={isSubmitDisabled}
                            className="gold-button w-full py-3.5 px-6 rounded-md font-bold text-base"
                        >
                            <span>{isLoading ? 'Processing with Gemini...' : 'Log Booking Request'}</span>
                            {!isLoading && <Send size={18} />}
                        </button>
                    </form>

                    {/* Status Feedback */}
                    {status === 'success' && (
                        <div className="intake-alert intake-alert--success">
                            <CheckCircle2 size={20} className="shrink-0" />
                            <span>
                                {responseMsg} <strong>Booking ID:</strong> {bookingId}
                            </span>
                        </div>
                    )}

                    {status === 'error' && (
                        <div className="intake-alert intake-alert--error">
                            <AlertCircle size={20} className="shrink-0" />
                            <span>{responseMsg}</span>
                        </div>
                    )}
                </div>
            </div>

            {/* EXTRACTED DETAILS SUMMARY CARD */}
            {bookingData && (
                <div className="intake-summary-card">
                    <h3 className="text-white text-lg font-bold border-b border-[#333] pb-3 mb-4">
                        Logged Booking Summary
                    </h3>

                    <div className="intake-summary-grid">
                        <div className="flex items-center gap-2">
                            <Hash size={17} className="text-[#EAB308] shrink-0" />
                            <strong className="text-white">Booking ID:</strong> {bookingId}
                        </div>
                        <div className="flex items-center gap-2">
                            <BadgeCheck size={17} className="text-[#EAB308] shrink-0" />
                            <strong className="text-white">Status:</strong>{' '}
                            {bookingData.eventStatus || 'Pending'}
                        </div>
                        <div className="flex items-center gap-2">
                            <Compass size={17} className="text-[#EAB308] shrink-0" />
                            <strong className="text-white">Intake Channel:</strong>{' '}
                            {submittedAlreadyReplied
                                ? `${consoleChannelLabel} — Already Replied`
                                : consoleChannelLabel}
                        </div>
                        <div className="flex items-center gap-2">
                            <Megaphone size={17} className="text-[#EAB308] shrink-0" />
                            <strong className="text-white">Lead Source:</strong>{' '}
                            {formatLeadSourceDisplay(bookingData)}
                        </div>
                        <div className="flex items-center gap-2">
                            <User size={17} className="text-[#EAB308] shrink-0" />
                            <strong className="text-white">Client Name:</strong>{' '}
                            {[bookingData.firstName, bookingData.lastName].filter(Boolean).join(' ') || 'Unknown'}
                        </div>
                        <div className="flex items-center gap-2">
                            <Mail size={17} className="text-[#EAB308] shrink-0" />
                            <strong className="text-white">Email:</strong> {bookingData.clientEmail}
                        </div>
                        <div className="flex items-center gap-2">
                            <Phone size={17} className="text-[#EAB308] shrink-0" />
                            <strong className="text-white">Phone:</strong> {bookingData.clientPhone}
                        </div>
                        <div className="flex items-center gap-2">
                            <Briefcase size={17} className="text-[#EAB308] shrink-0" />
                            <strong className="text-white">Event Title:</strong> {bookingData.eventTitle}
                        </div>
                        <div className="flex items-center gap-2">
                            <Tag size={17} className="text-[#EAB308] shrink-0" />
                            <strong className="text-white">Event Type:</strong> {bookingData.eventType}
                        </div>
                        <div className="flex items-center gap-2">
                            <Users size={17} className="text-[#EAB308] shrink-0" />
                            <strong className="text-white">Est. Guests:</strong> {bookingData.eventSize}
                        </div>
                        <div className="flex items-center gap-2">
                            <Calendar size={17} className="text-[#EAB308] shrink-0" />
                            <strong className="text-white">Date:</strong> {bookingData.eventDate}
                        </div>
                        <div className="flex items-center gap-2">
                            <Clock size={17} className="text-[#EAB308] shrink-0" />
                            <strong className="text-white">Time:</strong> {bookingData.eventTime}
                        </div>
                        <div className="flex items-center gap-2">
                            <Building2 size={17} className="text-[#EAB308] shrink-0" />
                            <strong className="text-white">Venue:</strong> {bookingData.eventVenueName}
                        </div>
                        <div className="flex items-center gap-2">
                            <MapPin size={17} className="text-[#EAB308] shrink-0" />
                            <strong className="text-white">Address:</strong> {bookingData.eventVenueAddress}
                        </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-dashed border-[#333] text-gray-400 text-sm">
                        <strong className="text-gray-300">Raw Note:</strong> {submittedNote}
                    </div>
                </div>
            )}
        </div>
    );
}
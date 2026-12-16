import React, { useState, useRef } from 'react';
import {
    Mail,
    Send,
    CheckCircle2,
    AlertCircle,
} from 'lucide-react';
import {
    INTAKE_CHANNELS,
    LEAD_SOURCE_OPTIONS,
    SOCIAL_PLATFORM_OPTIONS,
    getLeadSourcePlaceholder,
} from '../../constants/bookingOptions';
import {
    submitBookingIntake,
    submitGeneralInquiry,
} from '../../services/intakeService';
import ProtectedEmail from '../shared/ProtectedEmail';

// Must match the anti-spam honeypot key expected by the deployed Cloud Functions
const HONEYPOT_FIELD_NAME = 'website';

const INITIAL_FORM_STATE = {
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    leadSource: '',
    leadSourceDetails: '',
    message: '',
    [HONEYPOT_FIELD_NAME]: '',
};

/**
 * Public-facing Contact Form for Amaze & Wonder.
 * Supports two explicit visitor modes via accessible radio cards:
 *   - "booking": routes to processBookingIntake (Gemini extraction + Firestore + confirmation email)
 *   - "general": routes to processGeneralInquiry (stateless Resend dispatch)
 *
 * Intentionally omits an outer <section> or card container so it can be staged
 * inside ManagementConsole's `.console-section-card` and later mounted directly
 * inside MainSite's `<section id="contact">` without layout changes.
 */
export default function MainContactForm({ env = 'prod' }) {
    const [inquiryType, setInquiryType] = useState('booking'); // 'booking' | 'general'
    const [formData, setFormData] = useState(INITIAL_FORM_STATE);
    const [status, setStatus] = useState('idle'); // idle | loading | success | error
    const [responseMsg, setResponseMsg] = useState('');
    const [bookingId, setBookingId] = useState('');
    // Lets clicks on the outer shell or muted bottom hint focus the textarea seamlessly
    const messageTextareaRef = useRef(null);

    // Track when the form became interactive for backend dwell-time spam checks
    const formLoadedAtRef = useRef(Date.now());

    const isBookingMode = inquiryType === 'booking';
    const isLoading = status === 'loading';
    const isSocialMedia = formData.leadSource === 'Social Media';
    // Only require leadSourceDetails when Social Media is chosen
    const isSocialPlatformMissing = isSocialMedia && !formData.leadSourceDetails;
    // Mirrors native placeholder behavior: fades in as soon as the first character is typed
    const showPersistentHint = isBookingMode && formData.message.length > 0;

    const handleModeChange = (nextMode) => {
        setInquiryType(nextMode);
        // Clear stale feedback banners when switching between Booking and General Inquiry
        if (status === 'success' || status === 'error') {
            setStatus('idle');
            setResponseMsg('');
            setBookingId('');
        }
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => {
            // Reset dependent details when Lead Source changes so a stale
            // social platform or referrer note never carries into a new category
            if (name === 'leadSource') {
                return {
                    ...prev,
                    leadSource: value,
                    leadSourceDetails: '',
                };
            }

            return {
                ...prev,
                [name]: value,
            };
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (
            !formData.firstName.trim() ||
            !formData.lastName.trim() ||
            !formData.email.trim() ||
            !formData.leadSource ||
            isSocialPlatformMissing ||
            !formData.message.trim()
        ) {
            return;
        }

        setStatus('loading');
        setResponseMsg('');
        setBookingId('');

        // Shared payload structure accepted by both intake Cloud Functions
        const payload = {
            env,
            intakeChannel: INTAKE_CHANNELS.CONTACT_FORM,
            firstName: formData.firstName.trim(),
            lastName: formData.lastName.trim(),
            email: formData.email.trim(),
            phone: formData.phone.trim(),
            leadSource: formData.leadSource,
            leadSourceDetails: formData.leadSourceDetails.trim(),
            message: formData.message.trim(),
            // Anti-spam signals evaluated server-side
            [HONEYPOT_FIELD_NAME]: formData[HONEYPOT_FIELD_NAME],
            formLoadedAt: formLoadedAtRef.current,
        };

        try {
            if (isBookingMode) {
                const result = await submitBookingIntake(payload);
                setStatus('success');
                setBookingId(result.documentId || '');
                setResponseMsg(
                    'Thank you! Your booking inquiry has been received. Please check your inbox for your confirmation email.'
                );
            } else {
                await submitGeneralInquiry(payload);
                setStatus('success');
                setBookingId('');
                setResponseMsg(
                    'Thank you for reaching out! Your message has been sent and our team will get back to you soon.'
                );
            }

            // Reset inputs and refresh dwell-time baseline for any subsequent submission
            setFormData(INITIAL_FORM_STATE);
            formLoadedAtRef.current = Date.now();
        } catch (error) {
            setStatus('error');
            setResponseMsg(
                error.message || 'There was a problem submitting your form. Please try again.'
            );
        }
    };

    const isSubmitDisabled =
        isLoading ||
        !formData.firstName.trim() ||
        !formData.lastName.trim() ||
        !formData.email.trim() ||
        !formData.leadSource ||
        isSocialPlatformMissing ||
        !formData.message.trim();

    return (
        <div className="intake-grid">
            {/* LEFT COLUMN: Contact Heading, Direct Email & Mode-Aware Guidance */}
            <div>
                <h2 className="forum intake-heading">
                    Get In <span className="intake-heading-accent">Touch</span>
                </h2>
                <p className="intake-subtitle">
                    Planning an unforgettable event or just have a question about Amaze & Wonder?
                    Send us a note and we will respond promptly.
                </p>

                {/* Direct Email Block (assembled on user click to prevent spam harvesting) */}
                <div className="mb-6">
                    <div className="flex items-center gap-2 mb-2">
                        <Mail size={20} className="text-[#EAB308]" />
                        <span className="text-xs uppercase tracking-wider text-gray-400">
                            Direct Email
                        </span>
                    </div>
                    <ProtectedEmail size="lg" />
                </div>

                {/* Contextual Helper Card adapts based on the selected radio card */}
                <div className="intake-guide-card">
                    <span className="intake-guide-title">
                        {isBookingMode ? 'Helpful Event Details' : 'How We Can Help'}
                    </span>

                    {isBookingMode ? (
                        <>
                            <p>
                                <strong className="text-white">Share the basics:</strong> Include your
                                target date, approximate start time, city or venue, and estimated guest
                                count so we can check availability right away.
                            </p>
                            <p>
                                <strong className="text-white">Instant confirmation:</strong> You will
                                receive an automated summary email with your Booking ID for easy reference.
                            </p>
                        </>
                    ) : (
                        <>
                            <p>
                                <strong className="text-white">Questions & lessons:</strong> Ask about
                                private magic lessons, team-building workshops, upcoming San Diego brewery
                                shows, or media inquiries.
                            </p>
                            <p>
                                <strong className="text-white">Ready to check a date?</strong> Switch to{' '}
                                <strong className="text-[#EAB308]">Book an Event</strong> above so your
                                request goes straight into our booking calendar.
                            </p>
                        </>
                    )}
                </div>
            </div>

            {/* RIGHT COLUMN: Public Contact & Booking Form */}
            <div>
                <form onSubmit={handleSubmit} className="intake-form">
                    {/* Anti-spam honeypot: kept in DOM off-screen rather than type="hidden" so bots interact with it while users and screen readers skip it */}
                    <div
                        aria-hidden="true"
                        className="absolute -left-[9999px] top-auto w-px h-px overflow-hidden opacity-0 pointer-events-none"
                    >
                        <label htmlFor="contact-website">Website</label>
                        <input
                            id="contact-website"
                            type="text"
                            name={HONEYPOT_FIELD_NAME}
                            tabIndex={-1}
                            autoComplete="off"
                            value={formData[HONEYPOT_FIELD_NAME]}
                            onChange={handleChange}
                        />
                    </div>

                    {/* Inquiry Mode Selector: Side-by-Side Semantic Radio Cards */}
                    <div>
                        <span className="intake-label">
                            How can we help you? <span className="intake-label-required">*</span>
                        </span>

                        <div className="intake-radio-grid" role="radiogroup" aria-label="Inquiry type">
                            <label
                                htmlFor="contact-mode-booking"
                                className={`intake-radio-card ${isBookingMode ? 'intake-radio-card--active' : ''
                                    }`}
                            >
                                <input
                                    id="contact-mode-booking"
                                    type="radio"
                                    name="inquiryType"
                                    value="booking"
                                    checked={isBookingMode}
                                    onChange={() => handleModeChange('booking')}
                                    disabled={isLoading}
                                    className="intake-radio-input"
                                />
                                <div>
                                    <span className="block text-sm font-semibold text-white">
                                        Booking Inquiry
                                    </span>
                                    <span className="block text-xs text-gray-400 mt-0.5">
                                        Planning an event? Inquire about availability, pricing, and options, even if you're still working out the details.
                                    </span>
                                </div>
                            </label>

                            <label
                                htmlFor="contact-mode-general"
                                className={`intake-radio-card ${!isBookingMode ? 'intake-radio-card--active' : ''
                                    }`}
                            >
                                <input
                                    id="contact-mode-general"
                                    type="radio"
                                    name="inquiryType"
                                    value="general"
                                    checked={!isBookingMode}
                                    onChange={() => handleModeChange('general')}
                                    disabled={isLoading}
                                    className="intake-radio-input"
                                />
                                <div>
                                    <span className="block text-sm font-semibold text-white">
                                        General Inquiry
                                    </span>
                                    <span className="block text-xs text-gray-400 mt-0.5">
                                        Have a question about our shows, magic lessons, or something else? We'd love to hear from you!
                                    </span>
                                </div>
                            </label>
                        </div>
                    </div>

                    {/* Name Row (First & Last required, matching the live public form) */}
                    <div className="intake-row-2col">
                        <div>
                            <label htmlFor="contact-firstName" className="intake-label">
                                First Name <span className="intake-label-required">*</span>
                            </label>
                            <input
                                id="contact-firstName"
                                type="text"
                                name="firstName"
                                placeholder="First"
                                required
                                value={formData.firstName}
                                onChange={handleChange}
                                disabled={isLoading}
                                className="intake-input"
                            />
                        </div>

                        <div>
                            <label htmlFor="contact-lastName" className="intake-label">
                                Last Name <span className="intake-label-required">*</span>
                            </label>
                            <input
                                id="contact-lastName"
                                type="text"
                                name="lastName"
                                placeholder="Last"
                                required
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
                            <label htmlFor="contact-email" className="intake-label">
                                Email <span className="intake-label-required">*</span>
                            </label>
                            <input
                                id="contact-email"
                                type="email"
                                name="email"
                                placeholder="you@example.com"
                                required
                                value={formData.email}
                                onChange={handleChange}
                                disabled={isLoading}
                                className="intake-input"
                            />
                        </div>

                        <div>
                            <label htmlFor="contact-phone" className="intake-label">
                                Phone <span className="intake-label-optional">(Optional)</span>
                            </label>
                            <input
                                id="contact-phone"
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
                            <label htmlFor="contact-leadSource" className="intake-label">
                                How did you hear about us?{' '}
                                <span className="intake-label-required">*</span>
                            </label>
                            <select
                                id="contact-leadSource"
                                name="leadSource"
                                required
                                value={formData.leadSource}
                                onChange={handleChange}
                                disabled={isLoading}
                                className="intake-select"
                            >
                                <option value="">Select an option...</option>
                                {LEAD_SOURCE_OPTIONS.map((option) => (
                                    <option key={option} value={option}>
                                        {option}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label htmlFor="contact-leadSourceDetails" className="intake-label">
                                {isSocialMedia ? (
                                    <>
                                        Social Platform{' '}
                                        <span className="intake-label-required">*</span>
                                    </>
                                ) : (
                                    <>
                                        Details{' '}
                                        <span className="intake-label-optional">(Optional)</span>
                                    </>
                                )}
                            </label>
                            {isSocialMedia ? (
                                <select
                                    id="contact-leadSourceDetails"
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
                                    id="contact-leadSourceDetails"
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

                    {/* Message / Event Details Textarea */}
                    <div>
                        <label htmlFor="contact-message" className="intake-label">
                            {isBookingMode ? 'Event Details' : 'Message'}{' '}
                            <span className="intake-label-required">*</span>
                        </label>

                        {isBookingMode ? (
                            /* Composite shell keeps the muted hint inside the field boundary with zero layout jump */
                            <div
                                onClick={(e) => {
                                    if (e.target === e.currentTarget) {
                                        messageTextareaRef.current?.focus();
                                    }
                                }}
                                className={`intake-textarea-shell ${isLoading ? 'intake-textarea-shell--disabled' : ''
                                    }`}
                            >
                                <textarea
                                    ref={messageTextareaRef}
                                    id="contact-message"
                                    name="message"
                                    rows="4"
                                    required
                                    aria-describedby="contact-message-hint"
                                    placeholder="Write naturally, e.g., I'm planning a 50th birthday party for my wife with ~40 guests on Oct 18 at 7 PM in La Jolla.  Are you available?..."
                                    value={formData.message}
                                    onChange={handleChange}
                                    disabled={isLoading}
                                    className="intake-textarea"
                                />
                                <span
                                    id="contact-message-hint"
                                    className={`intake-textarea-hint ${showPersistentHint ? 'intake-textarea-hint--visible' : ''
                                        }`}
                                >
                                    Write naturally, e.g., I'm planning a 50th birthday party for my wife with ~40 guests on Oct 18 at 7 PM in La Jolla.  Are you available?
                                </span>
                            </div>
                        ) : (
                            <textarea
                                id="contact-message"
                                name="message"
                                rows="5"
                                required
                                placeholder="How can we help? Ask about magic lessons, upcoming shows, or anything else..."
                                value={formData.message}
                                onChange={handleChange}
                                disabled={isLoading}
                                className="intake-textarea"
                            />
                        )}
                    </div>

                    {/* Submit Button */}
                    <button
                        type="submit"
                        disabled={isSubmitDisabled}
                        className="gold-button w-full py-3.5 px-6 rounded-md font-bold text-base"
                    >
                        <span>
                            {isLoading
                                ? isBookingMode
                                    ? 'Submitting Booking Inquiry...'
                                    : 'Sending Message...'
                                : isBookingMode
                                    ? 'Send Booking Inquiry'
                                    : 'Send Message'}
                        </span>
                        {!isLoading && <Send size={18} />}
                    </button>
                </form>

                {/* Status Feedback */}
                {status === 'success' && (
                    <div className="intake-alert intake-alert--success">
                        <CheckCircle2 size={20} className="shrink-0" />
                        <span>
                            {responseMsg}
                            {bookingId && (
                                <>
                                    {' '}
                                    <strong>Booking ID:</strong> {bookingId}
                                </>
                            )}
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
    );
}
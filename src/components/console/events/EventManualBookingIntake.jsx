import React, { useState, useEffect } from 'react';
import {
    ArrowLeft,
    ArrowUpRight,
    Send,
    CheckCircle2,
    AlertCircle,
    UserCheck,
    AlertTriangle,
} from 'lucide-react';

import {
    INTAKE_CHANNELS,
    LEAD_SOURCE_OPTIONS,
    SOCIAL_PLATFORM_OPTIONS,
    getLeadSourcePlaceholder,
} from '../../../constants/bookingOptions';
import { submitBookingIntake } from '../../../services/intakeService';
import {
    findClientByContact,
    normalizeEmail,
    normalizePhoneDigits,
    upsertClientFromContact,
    appendBookingToClient,
} from '../../../services/clientService';
import { findActiveBookingsByContact } from '../../../services/eventService';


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
 * Builds an editable natural-language seed for Gemini from a lead's
 * Working Notes and Original Inquiry Message.
 */
function buildConversionMessageSeed(lead) {
    if (!lead) return '';
    const notes = (lead.notes || '').trim();
    const inquiry = (lead.inquiryMessage || '').trim();

    if (notes && inquiry) {
        return `Working Notes: ${notes}\n\nOriginal Inquiry:${inquiry}`;
    }
    return notes || inquiry;
}

/**
 * Unified Booking Intake card matching LeadManualIntake's compact layout.
 * - Standalone mode (conversionLead = null): Manual Booking Intake in Event Management.
 * - Conversion mode (conversionLead provided): Pre-filled in-place conversion inside Lead Management.
 */
export default function EventManualBookingIntake({
    env = 'test',
    conversionLead = null,
    onCancelConversion = null,
    onConversionSuccess = null,
    onNavigateToRecord = null,
}) {
    const isConversionMode = Boolean(conversionLead);

    const [formData, setFormData] = useState(() => {
        if (conversionLead) {
            return {
                firstName: conversionLead.firstName || '',
                lastName: conversionLead.lastName || '',
                email: conversionLead.email || '',
                phone: conversionLead.phone || '',
                leadSource: conversionLead.leadSource || '',
                leadSourceDetails: conversionLead.leadSourceDetails || '',
                message: buildConversionMessageSeed(conversionLead),
                alreadyReplied: true,
            };
        }
        return {
            ...INITIAL_FORM_STATE,
            message: localStorage.getItem(DRAFT_STORAGE_KEY) || '',
        };
    });

    const [status, setStatus] = useState('idle'); // idle | loading | success | error
    const [responseMsg, setResponseMsg] = useState('');
    const [bookingId, setBookingId] = useState('');
    const [matchedClient, setMatchedClient] = useState(null);
    const [activeBookings, setActiveBookings] = useState([]);
    const [isCheckingMatch, setIsCheckingMatch] = useState(false);
    const [duplicateConfirmed, setDuplicateConfirmed] = useState(false);
    const [clientAutoFilled, setClientAutoFilled] = useState(false);

    // Re-hydrate if switching between leads in conversion mode
    useEffect(() => {
        if (!conversionLead) return;
        setFormData({
            firstName: conversionLead.firstName || '',
            lastName: conversionLead.lastName || '',
            email: conversionLead.email || '',
            phone: conversionLead.phone || '',
            leadSource: conversionLead.leadSource || '',
            leadSourceDetails: conversionLead.leadSourceDetails || '',
            message: buildConversionMessageSeed(conversionLead),
            alreadyReplied: true,
        });
        setStatus('idle');
        setResponseMsg('');
        setBookingId('');
    }, [conversionLead?.id]);

    // Preserve standalone freeform notes draft across refreshes (never in conversion mode)
    useEffect(() => {
        if (isConversionMode) return;
        if (formData.message) {
            localStorage.setItem(DRAFT_STORAGE_KEY, formData.message);
        } else {
            localStorage.removeItem(DRAFT_STORAGE_KEY);
        }
    }, [formData.message, isConversionMode]);

    // Debounced live lookup for existing Client + active Bookings
    useEffect(() => {
        if (clientAutoFilled) return;

        const cleanEmail = normalizeEmail(formData.email);
        const cleanPhoneDigits = normalizePhoneDigits(formData.phone);
        const hasValidEmail = cleanEmail.includes('@') && cleanEmail.includes('.');
        const hasValidPhone = cleanPhoneDigits.length >= 10;

        setDuplicateConfirmed(false);

        if (!hasValidEmail && !hasValidPhone) {
            setMatchedClient(null);
            setActiveBookings([]);
            setIsCheckingMatch(false);
            return;
        }

        let isCancelled = false;
        setIsCheckingMatch(true);

        const timerId = setTimeout(async () => {
            try {
                const client = await findClientByContact(env, {
                    email: hasValidEmail ? cleanEmail : '',
                    phone: hasValidPhone ? formData.phone : '',
                });

                const bookings = await findActiveBookingsByContact(env, {
                    clientId: client?.clientId || client?.id || '',
                    email: hasValidEmail ? cleanEmail : '',
                });

                if (!isCancelled) {
                    setMatchedClient(client);
                    setActiveBookings(bookings);
                }
            } catch (err) {
                console.error('Deduplication lookup failed:', err);
            } finally {
                if (!isCancelled) {
                    setIsCheckingMatch(false);
                }
            }
        }, 400);

        return () => {
            isCancelled = true;
            clearTimeout(timerId);
        };
    }, [env, formData.email, formData.phone, clientAutoFilled]);

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        const nextValue = type === 'checkbox' ? checked : value;

        if (name === 'email' || name === 'phone') {
            setClientAutoFilled(false);
        }

        setFormData((prev) => ({
            ...prev,
            [name]: nextValue,
            ...(name === 'leadSource' ? { leadSourceDetails: '' } : {}),
        }));
    };

    const handleAutoFillClient = () => {
        if (!matchedClient) return;
        setFormData((prev) => ({
            ...prev,
            firstName: matchedClient.firstName || prev.firstName,
            lastName: matchedClient.lastName || prev.lastName,
            email: matchedClient.email || prev.email,
            phone: matchedClient.phone || prev.phone,
            // Preserve Client's original first-touch source; default this new booking to Returning Client if blank
            leadSource: prev.leadSource || 'Returning Client',
        }));
        setClientAutoFilled(true);
    };

    const isLoading = status === 'loading';
    const isSocialMedia = formData.leadSource === 'Social Media';
    const isSocialPlatformMissing = isSocialMedia && !formData.leadSourceDetails;
    const hasUnconfirmedDuplicate =
        activeBookings.length > 0 && !duplicateConfirmed;

    const isSubmitDisabled =
        isLoading ||
        isCheckingMatch ||
        !formData.email.trim() ||
        !formData.leadSource ||
        isSocialPlatformMissing ||
        !formData.message.trim() ||
        hasUnconfirmedDuplicate;


    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isSubmitDisabled) return;

        setStatus('loading');
        setResponseMsg('');
        setBookingId('');

        const effectiveAlreadyReplied = isConversionMode
            ? true
            : formData.alreadyReplied;
        const initialStatus = effectiveAlreadyReplied ? 'Contacted' : 'New Request';
        const sourceLeadId = isConversionMode
            ? conversionLead.leadId || conversionLead.id
            : null;

        const cleanContact = {
            firstName: formData.firstName.trim(),
            lastName: formData.lastName.trim(),
            email: formData.email.trim(),
            phone: formData.phone.trim(),
            leadSource: formData.leadSource,
            leadSourceDetails: formData.leadSourceDetails.trim(),
        };

        try {
            // Client-first gate: link an existing matched client immediately (even on "New Request"),
            // and only upsert/create a new Client record when entering at "Contacted" (Lead Conversion 
            // or Already Replied).
            let resolvedClientId = matchedClient?.clientId || matchedClient?.id || null;
            if (effectiveAlreadyReplied) {
                const clientRecord = await upsertClientFromContact(env, cleanContact);
                resolvedClientId = clientRecord.clientId;
            }


            const payload = {
                env,
                intakeChannel: INTAKE_CHANNELS.MANAGEMENT_CONSOLE,
                ...cleanContact,
                message: formData.message.trim(),
                alreadyReplied: effectiveAlreadyReplied,
                eventStatus: initialStatus,
                ...(resolvedClientId ? { clientId: resolvedClientId } : {}),
                ...(sourceLeadId ? { leadId: sourceLeadId } : {}),
            };

            const result = await submitBookingIntake(payload);
            const newBookingId = result.documentId || '';

            if (isConversionMode && typeof onConversionSuccess === 'function') {
                await onConversionSuccess({
                    bookingId: newBookingId,
                    clientId: resolvedClientId,
                    bookingData: result.data || null,
                    formData: payload,
                });
                return;
            }

            // Standalone Manual Intake: link the new bookingId onto the Client's bookingIds[]
            if (resolvedClientId && newBookingId) {
                await appendBookingToClient(env, resolvedClientId, newBookingId);
            }

            setStatus('success');
            setBookingId(newBookingId);
            setResponseMsg('Booking request logged and added to the Events Pipeline.');
            setFormData(INITIAL_FORM_STATE);
            setMatchedClient(null);
            setActiveBookings([]);
            setDuplicateConfirmed(false);
            setClientAutoFilled(false);
            localStorage.removeItem(DRAFT_STORAGE_KEY);
        } catch (error) {
            setStatus('error');
            setResponseMsg(error.message || 'Failed to process booking intake.');
        }
    };


    return (
        <div
            className={`lead-intake-card lead-intake-card--pinned ${isConversionMode ? 'lead-intake-card--conversion' : ''
                }`}
        >
            <div
                className={`lead-intake-header ${isConversionMode ? 'lead-intake-header--with-action' : ''
                    }`}
            >
                <div>
                    {isConversionMode && (
                        <div className="lead-manager-meta">
                            <span className="lead-manager-code">
                                {conversionLead.leadId || conversionLead.id}
                            </span>
                        </div>
                    )}
                    <h3 className="forum lead-intake-title">
                        {isConversionMode ? (
                            <>
                                Convert to <span className="section-heading-accent">Booking</span>
                            </>
                        ) : (
                            <>
                                Manual <span className="section-heading-accent">Booking Intake</span>
                            </>
                        )}
                    </h3>
                    <p className="section-guide">
                        {isConversionMode
                            ? 'Review pre-filled details and submit to create the booking via AI intake.'
                            : 'Log phone calls, texts, or direct emails straight into the Events Pipeline.'}
                    </p>
                </div>

                {isConversionMode && typeof onCancelConversion === 'function' && (
                    <button
                        type="button"
                        onClick={onCancelConversion}
                        disabled={isLoading}
                        className="btn-console-action"
                        title="Cancel conversion and return to Lead Manager"
                    >
                        <ArrowLeft className="lead-btn-icon" />
                        <span>Back to Lead</span>
                    </button>
                )}
            </div>

            <form onSubmit={handleSubmit} className="lead-intake-form-shell" noValidate>
                <div className="lead-intake-body console-scroll">
                    <div className="lead-intake-form lead-intake-form--compact">

                        {/* Row 1: Name */}
                        <div className="intake-row-2col">
                            <div>
                                <label htmlFor="booking-firstName" className="intake-label">
                                    First Name <span className="intake-label-optional">(Optional)</span>
                                </label>
                                <input
                                    id="booking-firstName"
                                    name="firstName"
                                    type="text"
                                    placeholder="First"
                                    value={formData.firstName}
                                    onChange={handleChange}
                                    disabled={isLoading}
                                    className="intake-input"
                                />
                            </div>

                            <div>
                                <label htmlFor="booking-lastName" className="intake-label">
                                    Last Name <span className="intake-label-optional">(Optional)</span>
                                </label>
                                <input
                                    id="booking-lastName"
                                    name="lastName"
                                    type="text"
                                    placeholder="Last"
                                    value={formData.lastName}
                                    onChange={handleChange}
                                    disabled={isLoading}
                                    className="intake-input"
                                />
                            </div>
                        </div>

                        {/* Row 2: Email & Phone */}
                        <div className="intake-row-2col">
                            <div>
                                <label htmlFor="booking-email" className="intake-label">
                                    Email <span className="intake-label-required">*</span>
                                </label>
                                {/* Intentionally type="text" so full Gmail sender headers are accepted */}
                                <input
                                    id="booking-email"
                                    name="email"
                                    type="text"
                                    required
                                    placeholder="client@domain.com or Name <email>"
                                    value={formData.email}
                                    onChange={handleChange}
                                    disabled={isLoading}
                                    className="intake-input"
                                />
                            </div>

                            <div>
                                <label htmlFor="booking-phone" className="intake-label">
                                    Phone <span className="intake-label-optional">(Optional)</span>
                                </label>
                                <input
                                    id="booking-phone"
                                    name="phone"
                                    type="tel"
                                    placeholder="(702) 555-0199"
                                    value={formData.phone}
                                    onChange={handleChange}
                                    disabled={isLoading}
                                    className="intake-input"
                                />
                            </div>
                        </div>

                        {/* Live Client Match & Duplicate Booking Guard */}
                        {isCheckingMatch && (
                            <div className="intake-match-checking" role="status">
                                Checking existing clients & active bookings...
                            </div>
                        )}

                        {!isCheckingMatch && matchedClient && (
                            <div
                                className={`intake-client-match ${matchedClient.status === 'Do Not Book'
                                    ? 'intake-client-match--danger'
                                    : ''
                                    } ${clientAutoFilled ? 'intake-client-match--compact' : ''}`}
                                role="status"
                            >
                                <div className="intake-client-match-info">
                                    <UserCheck className="intake-match-icon" />
                                    <div>
                                        <div className="intake-client-match-title">
                                            <span>Existing Client:</span>{' '}
                                            <strong>
                                                {matchedClient.clientId || matchedClient.id}
                                            </strong>
                                            {matchedClient.status &&
                                                matchedClient.status !== 'Active' && (
                                                    <span
                                                        className={`intake-client-status-tag ${matchedClient.status === 'VIP'
                                                            ? 'intake-client-status-tag--vip'
                                                            : 'intake-client-status-tag--dnb'
                                                            }`}
                                                    >
                                                        {matchedClient.status}
                                                    </span>
                                                )}
                                        </div>
                                        {!clientAutoFilled && (
                                            <div className="intake-client-match-sub">
                                                {[matchedClient.firstName, matchedClient.lastName]
                                                    .filter(Boolean)
                                                    .join(' ') || matchedClient.email}
                                                {matchedClient.leadSource
                                                    ? ` · Original Source: ${matchedClient.leadSource}`
                                                    : ''}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {!isConversionMode && !clientAutoFilled && (
                                    <button
                                        type="button"
                                        onClick={handleAutoFillClient}
                                        disabled={isLoading}
                                        className="intake-autofill-btn"
                                    >
                                        Auto-fill
                                    </button>
                                )}
                            </div>
                        )}

                        {!isCheckingMatch && activeBookings.length > 0 && (
                            <div className="intake-duplicate-warning" role="alert">
                                <div className="intake-duplicate-header">
                                    <AlertTriangle className="intake-duplicate-icon" />
                                    <div>
                                        <span className="intake-duplicate-title">
                                            Active Booking{activeBookings.length > 1 ? 's' : ''} Found for This Contact
                                        </span>
                                        <ul className="intake-duplicate-list">
                                            {activeBookings.slice(0, 3).map((b) => (
                                                <li key={b.id}>
                                                    <button
                                                        type="button"
                                                        onClick={() => onNavigateToRecord?.('events', b.id)}
                                                        disabled={!onNavigateToRecord}
                                                        className="intake-duplicate-link"
                                                        title="Open this booking in Event Manager to verify"
                                                    >
                                                        <span>
                                                            <strong>{b.id}</strong>
                                                            {b.eventDate ? ` · ${b.eventDate}` : ' · Date TBD'}
                                                            {b.eventTitle ? ` · ${b.eventTitle}` : ''}
                                                            {b.eventStatus ? ` (${b.eventStatus})` : ''}
                                                        </span>
                                                        <ArrowUpRight className="intake-duplicate-link-icon" aria-hidden="true" />
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>

                                <label
                                    htmlFor="booking-confirm-duplicate"
                                    className="intake-duplicate-confirm"
                                >
                                    <input
                                        id="booking-confirm-duplicate"
                                        type="checkbox"
                                        checked={duplicateConfirmed}
                                        onChange={(e) => setDuplicateConfirmed(e.target.checked)}
                                        disabled={isLoading}
                                        className="intake-checkbox"
                                    />
                                    <span>
                                        I verified this is a separate event — create new booking anyway.
                                    </span>
                                </label>
                            </div>
                        )}


                        {/* Row 3: Attribution */}
                        <div className="intake-row-2col">
                            <div>
                                <label htmlFor="booking-leadSource" className="intake-label">
                                    Lead Source <span className="intake-label-required">*</span>
                                </label>
                                <select
                                    id="booking-leadSource"
                                    name="leadSource"
                                    required
                                    value={formData.leadSource}
                                    onChange={handleChange}
                                    disabled={isLoading}
                                    className="intake-select"
                                >
                                    <option value="">Select one...</option>
                                    {LEAD_SOURCE_OPTIONS.map((option) => (
                                        <option key={option} value={option}>
                                            {option}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label htmlFor="booking-leadSourceDetails" className="intake-label">
                                    {isSocialMedia ? (
                                        <>
                                            Social Platform <span className="intake-label-required">*</span>
                                        </>
                                    ) : (
                                        <>
                                            Source Details <span className="intake-label-optional">(Optional)</span>
                                        </>
                                    )}
                                </label>
                                {isSocialMedia ? (
                                    <select
                                        id="booking-leadSourceDetails"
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
                                        id="booking-leadSourceDetails"
                                        name="leadSourceDetails"
                                        type="text"
                                        placeholder={getLeadSourcePlaceholder(formData.leadSource)}
                                        value={formData.leadSourceDetails}
                                        onChange={handleChange}
                                        disabled={isLoading}
                                        className="intake-input"
                                    />
                                )}
                            </div>
                        </div>

                        {/* Row 4: Event Notes / Natural Language Message */}
                        <div>
                            <label htmlFor="booking-message" className="intake-label">
                                Event Notes / Client Message <span className="intake-label-required">*</span>
                            </label>
                            {isConversionMode && (
                                <div className="intake-conversion-reminder" role="note">
                                    <AlertCircle className="intake-conversion-reminder-icon" />
                                    <span>
                                        Verify that <strong>event title, date, time, venue, guest count, and show type</strong> are included below before submitting—Gemini parses this box to build the booking.
                                    </span>
                                </div>
                            )}
                            <textarea
                                id="booking-message"
                                name="message"
                                rows={3}
                                required
                                placeholder="Summarize the event (e.g., Corporate holiday party for 60 guests on Dec 12 at 7 PM in La Jolla)..."
                                value={formData.message}
                                onChange={handleChange}
                                disabled={isLoading}
                                className={`intake-textarea ${isConversionMode
                                    ? 'intake-textarea--conversion'
                                    : 'intake-textarea--compact'
                                    }`}
                            />

                        </div>


                        {/* Already Replied Toggle (hidden in conversion mode; assumed true) */}
                        {!isConversionMode && (
                            <label
                                htmlFor="booking-alreadyReplied"
                                className="intake-checkbox-row intake-checkbox-row--compact"
                            >
                                <input
                                    id="booking-alreadyReplied"
                                    type="checkbox"
                                    name="alreadyReplied"
                                    checked={formData.alreadyReplied}
                                    onChange={handleChange}
                                    disabled={isLoading}
                                    className="intake-checkbox"
                                />
                                <div>
                                    <span className="block text-xs font-semibold text-white">
                                        Already replied to this client directly
                                    </span>
                                    <span className="block text-[11px] text-gray-400">
                                        Sends Booking ID summary without a duplicate opener.
                                    </span>
                                </div>
                            </label>
                        )}


                    </div>
                </div>

                {/* Pinned Footer: Submit Button + Status Alerts */}
                <div className="lead-intake-footer">
                    <button
                        type="submit"
                        disabled={isSubmitDisabled}
                        className="gold-button lead-intake-submit"
                    >
                        <span>
                            {isLoading
                                ? 'Processing with Gemini...'
                                : isConversionMode
                                    ? 'Create Booking & Convert Lead'
                                    : 'Log Booking Request'}
                        </span>
                        {!isLoading && <Send className="lead-btn-icon" />}
                    </button>

                    {status === 'success' && (
                        <div className="intake-alert intake-alert--success" role="status">
                            <CheckCircle2 className="lead-alert-icon" />
                            <span>
                                {responseMsg} <strong>Booking ID:</strong> {bookingId}
                            </span>
                        </div>
                    )}

                    {status === 'error' && (
                        <div className="intake-alert intake-alert--error" role="status">
                            <AlertCircle className="lead-alert-icon" />
                            <span>{responseMsg}</span>
                        </div>
                    )}
                </div>
            </form>
        </div>
    );
}

import React, { useState, useEffect } from 'react';
import {
    X,
    Save,
    ArrowRightCircle,
    CheckCircle2,
    AlertCircle,
    MessageSquarePlus,
} from 'lucide-react';
import { auth } from '../../firebaseClient';
import { resolveActiveUserName } from '../../utils/auditUtils';
import {
    LEAD_STATUS_OPTIONS,
    getLeadStatusPillClass,
} from '../../constants/leadOptions';
import {
    LEAD_SOURCE_OPTIONS,
    SOCIAL_PLATFORM_OPTIONS,
    getLeadSourcePlaceholder,
} from '../../constants/bookingOptions';
import { updateLead, convertLeadToBooking } from '../../services/leadService';

/**
 * Formats Firestore Timestamps, ISO strings, or Date values in America/Los_Angeles
 * so correspondence and audit timestamps stay consistent across the console.
 */
function formatHistoryTimestamp(value) {
    if (!value) return '';
    const dateObj =
        typeof value.toDate === 'function' ? value.toDate() : new Date(value);
    if (Number.isNaN(dateObj.getTime())) return String(value);
    return dateObj.toLocaleString('en-US', {
        timeZone: 'America/Los_Angeles',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

/**
 * Right-column editor card for inspecting, updating, logging correspondence on,
 * and converting an existing lead record into a client + draft booking.
 */
export default function LeadManager({ lead, env = 'test', onClose }) {
    const [formState, setFormState] = useState({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        leadSource: '',
        leadSourceDetails: '',
        status: 'New',
        notes: '',
    });
    const [historyEntries, setHistoryEntries] = useState([]);
    const [correspondenceNote, setCorrespondenceNote] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [isConverting, setIsConverting] = useState(false);
    const [feedback, setFeedback] = useState(null);
    const [conversionResult, setConversionResult] = useState(null);

    // Hydrate form fields and local correspondence history when switching leads
    useEffect(() => {
        if (!lead) return;
        setFormState({
            firstName: lead.firstName || '',
            lastName: lead.lastName || '',
            email: lead.email || '',
            phone: lead.phone || '',
            leadSource: lead.leadSource || '',
            leadSourceDetails: lead.leadSourceDetails || '',
            status: lead.status || 'New',
            notes: lead.notes || '',
        });
        setHistoryEntries(Array.isArray(lead.statusHistory) ? lead.statusHistory : []);
        setCorrespondenceNote('');
        setFeedback(null);
        setConversionResult(null);
    }, [lead?.id]);

    if (!lead) return null;

    const isSocialMedia = formState.leadSource === 'Social Media';
    const newestFirstHistory = [...historyEntries].reverse();

    // Separate the newest entry as Latest Log so older entries below do not repeat it
    const latestLog = newestFirstHistory[0] || null;
    const olderHistory = newestFirstHistory.slice(1);

    const activeClientId = conversionResult?.clientId || lead.clientId || null;
    const linkedBookingIds =
        Array.isArray(lead.bookingIds) && lead.bookingIds.length > 0
            ? lead.bookingIds
            : Array.isArray(lead.linkedBookings)
                ? lead.linkedBookings.map((item) => item.bookingId).filter(Boolean)
                : [];

    const handleFieldChange = (e) => {
        const { name, value } = e.target;
        setFormState((prev) => ({
            ...prev,
            [name]: value,
            // Reset source details when leadSource changes to avoid mismatched metadata
            ...(name === 'leadSource' ? { leadSourceDetails: '' } : {}),
        }));
    };

    const handleSaveChanges = async (e) => {
        e.preventDefault();
        setFeedback(null);
        setIsSaving(true);

        try {
            const statusChanged = formState.status !== (lead.status || 'New');
            const trimmedNote = correspondenceNote.trim();
            const actorName = resolveActiveUserName(auth.currentUser);

            // Record an audit/correspondence entry whenever a note or status change occurs
            let auditEntry = null;
            if (trimmedNote || statusChanged) {
                auditEntry = {
                    timestamp: new Date().toISOString(),
                    status: formState.status,
                    note:
                        trimmedNote ||
                        `Status updated from "${lead.status || 'New'}" to "${formState.status}".`,
                    user: actorName,
                };
            }

            await updateLead(
                env,
                lead.id,
                {
                    firstName: formState.firstName.trim(),
                    lastName: formState.lastName.trim(),
                    email: formState.email.trim().toLowerCase(),
                    phone: formState.phone.trim(),
                    leadSource: formState.leadSource.trim(),
                    leadSourceDetails: formState.leadSourceDetails.trim(),
                    status: formState.status,
                    notes: formState.notes,
                },
                auditEntry,
            );

            if (auditEntry) {
                setHistoryEntries((prev) => [...prev, auditEntry]);
            }

            setCorrespondenceNote('');
            setFeedback({
                type: 'success',
                message: `Saved updates for ${lead.leadId || lead.id}.`,
            });
        } catch (error) {
            console.error('Failed to update lead:', error);
            setFeedback({
                type: 'error',
                message: error.message || 'Could not save lead changes.',
            });
        } finally {
            setIsSaving(false);
        }
    };

    const handleConvertToBooking = async () => {
        setFeedback(null);
        setIsConverting(true);

        try {
            const nowIso = new Date().toISOString();
            const actorName = resolveActiveUserName(auth.currentUser);

            const leadAuditEntry = {
                timestamp: nowIso,
                status: 'Converted',
                note: 'Converted lead into Client and draft Booking.',
                user: actorName,
            };
            const bookingAuditEntry = {
                timestamp: nowIso,
                status: 'Pending',
                note: `Created from lead ${lead.leadId || lead.id}.`,
                user: actorName,
            };

            const result = await convertLeadToBooking(
                env,
                { ...lead, ...formState },
                {
                    firstName: formState.firstName,
                    lastName: formState.lastName,
                    email: formState.email,
                    phone: formState.phone,
                    leadSource: formState.leadSource,
                    leadSourceDetails: formState.leadSourceDetails,
                    leadAuditEntry,
                    bookingAuditEntry,
                },
            );

            setFormState((prev) => ({ ...prev, status: 'Converted' }));
            setHistoryEntries((prev) => [...prev, leadAuditEntry]);
            setConversionResult(result);
            setFeedback({
                type: 'success',
                message: `Converted to Client ${result.clientId} and Booking ${result.bookingId}.`,
            });
        } catch (error) {
            console.error('Failed to convert lead to booking:', error);
            setFeedback({
                type: 'error',
                message: error.message || 'Conversion failed. Please try again.',
            });
        } finally {
            setIsConverting(false);
        }
    };

    const isBusy = isSaving || isConverting;

    return (
        <div className="lead-manager-card">
            {/* Pinned Header */}
            <div className="lead-manager-header">
                <div>
                    <div className="lead-manager-meta">
                        <span className="lead-manager-code">{lead.leadId || lead.id}</span>
                        <span className={getLeadStatusPillClass(formState.status)}>
                            {formState.status}
                        </span>
                    </div>
                    <h3 className="forum lead-manager-title">
                        Lead <span className="section-heading-accent">Manager</span>
                    </h3>
                </div>

                <button
                    type="button"
                    onClick={onClose}
                    disabled={isBusy}
                    className="btn-console-action"
                    title="Close Lead Manager and return to Manual Lead Entry"
                >
                    <X className="lead-btn-icon" />
                    <span>Manual Entry</span>
                </button>
            </div>

            {/* Scrollable Middle Content */}
            <div className="lead-manager-scroll-body console-scroll">
                {/* Linked Client / Booking IDs + Deliberate Conversion Trigger */}
                <div className="lead-manager-panel lead-manager-links-box">
                    <div>
                        <div>
                            <span className="lead-manager-muted">Client ID: </span>
                            {activeClientId ? (
                                <span className="lead-manager-id-emerald">{activeClientId}</span>
                            ) : (
                                <span className="lead-manager-muted">Not created yet</span>
                            )}
                        </div>
                        <div>
                            <span className="lead-manager-muted">Booking IDs: </span>
                            {linkedBookingIds.length > 0 ? (
                                <span className="lead-manager-id-amber">
                                    {linkedBookingIds.join(', ')}
                                </span>
                            ) : (
                                <span className="lead-manager-muted">None linked</span>
                            )}
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handleConvertToBooking}
                        disabled={isBusy}
                        className="btn-console-action"
                        title="Convert this lead into a Client record and draft Booking"
                    >
                        <ArrowRightCircle className="lead-btn-icon" />
                        <span>{isConverting ? 'Converting...' : 'Convert to Booking'}</span>
                    </button>
                </div>

                {/* Read-Only AI Triage & Original Inquiry Context */}
                {(lead.aiTriageSummary || lead.inquiryMessage) && (
                    <div className="lead-manager-panel">
                        {lead.aiTriageSummary && (
                            <div>
                                <span className="lead-manager-section-label">AI Summary</span>
                                <p className="lead-manager-copy">{lead.aiTriageSummary}</p>
                            </div>
                        )}
                        {lead.inquiryMessage && (
                            <div>
                                <span className="lead-manager-section-label--muted">
                                    Original Message
                                </span>
                                <p className="lead-manager-copy">{lead.inquiryMessage}</p>
                            </div>
                        )}
                    </div>
                )}

                <form
                    id="lead-manager-form"
                    onSubmit={handleSaveChanges}
                    className="lead-manager-form"
                    noValidate
                >
                    {/* Row 1: Pipeline Status & Lead Source */}
                    <div className="intake-row-2col">
                        <div>
                            <label htmlFor="mgr-status" className="drawer-label">
                                Pipeline Status
                            </label>
                            <select
                                id="mgr-status"
                                name="status"
                                value={formState.status}
                                onChange={handleFieldChange}
                                disabled={isBusy}
                                className="drawer-input"
                            >
                                {LEAD_STATUS_OPTIONS.map((st) => (
                                    <option key={st} value={st}>
                                        {st}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label htmlFor="mgr-leadSource" className="drawer-label">
                                Lead Source
                            </label>
                            <select
                                id="mgr-leadSource"
                                name="leadSource"
                                value={formState.leadSource}
                                onChange={handleFieldChange}
                                disabled={isBusy}
                                className="drawer-input"
                            >
                                <option value="">Select source...</option>
                                {LEAD_SOURCE_OPTIONS.map((src) => (
                                    <option key={src} value={src}>
                                        {src}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Row 2: Source Details placed immediately beneath Lead Source */}
                    <div>
                        <label htmlFor="mgr-sourceDetails" className="drawer-label">
                            Source Details
                        </label>
                        {isSocialMedia ? (
                            <select
                                id="mgr-sourceDetails"
                                name="leadSourceDetails"
                                value={formState.leadSourceDetails}
                                onChange={handleFieldChange}
                                disabled={isBusy}
                                className="drawer-input"
                            >
                                <option value="">Select platform...</option>
                                {SOCIAL_PLATFORM_OPTIONS.map((plat) => (
                                    <option key={plat} value={plat}>
                                        {plat}
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <input
                                id="mgr-sourceDetails"
                                name="leadSourceDetails"
                                type="text"
                                value={formState.leadSourceDetails}
                                onChange={handleFieldChange}
                                disabled={isBusy}
                                placeholder={getLeadSourcePlaceholder(formState.leadSource)}
                                className="drawer-input"
                            />
                        )}
                    </div>

                    {/* Row 3: Contact Name */}
                    <div className="intake-row-2col">
                        <div>
                            <label htmlFor="mgr-firstName" className="drawer-label">
                                First Name
                            </label>
                            <input
                                id="mgr-firstName"
                                name="firstName"
                                type="text"
                                value={formState.firstName}
                                onChange={handleFieldChange}
                                disabled={isBusy}
                                className="drawer-input"
                            />
                        </div>

                        <div>
                            <label htmlFor="mgr-lastName" className="drawer-label">
                                Last Name
                            </label>
                            <input
                                id="mgr-lastName"
                                name="lastName"
                                type="text"
                                value={formState.lastName}
                                onChange={handleFieldChange}
                                disabled={isBusy}
                                className="drawer-input"
                            />
                        </div>
                    </div>

                    {/* Row 4: Contact Channels */}
                    <div className="intake-row-2col">
                        <div>
                            <label htmlFor="mgr-email" className="drawer-label">
                                Email
                            </label>
                            <input
                                id="mgr-email"
                                name="email"
                                type="email"
                                value={formState.email}
                                onChange={handleFieldChange}
                                disabled={isBusy}
                                className="drawer-input"
                            />
                        </div>

                        <div>
                            <label htmlFor="mgr-phone" className="drawer-label">
                                Phone
                            </label>
                            <input
                                id="mgr-phone"
                                name="phone"
                                type="tel"
                                value={formState.phone}
                                onChange={handleFieldChange}
                                disabled={isBusy}
                                className="drawer-input"
                            />
                        </div>
                    </div>

                    {/* Mutable Working Notes */}
                    <div>
                        <label htmlFor="mgr-notes" className="drawer-label">
                            Working Notes
                        </label>
                        <textarea
                            id="mgr-notes"
                            name="notes"
                            rows={2}
                            value={formState.notes}
                            onChange={handleFieldChange}
                            disabled={isBusy}
                            placeholder="Ongoing notes for this lead..."
                            className="drawer-input drawer-textarea intake-textarea--compact"
                        />
                    </div>

                    {/* New Correspondence / Follow-Up Entry */}
                    <div>
                        <label htmlFor="mgr-correspondence" className="drawer-label">
                            <span className="lead-manager-correspondence-header">
                                <MessageSquarePlus className="lead-btn-icon" />
                                <span>Log Correspondence / Follow-Up Note</span>
                            </span>
                        </label>
                        <input
                            id="mgr-correspondence"
                            type="text"
                            value={correspondenceNote}
                            onChange={(e) => setCorrespondenceNote(e.target.value)}
                            disabled={isBusy}
                            placeholder="e.g., Left voicemail or sent quote email..."
                            className="drawer-input"
                        />
                    </div>

                    {/* Latest Log Callout + Scrollable Older Correspondence History */}
                    <div className="lead-manager-panel">
                        <div className="lead-manager-history-header">
                            <span className="lead-manager-section-label--muted">
                                Activity & Correspondence
                            </span>
                        </div>

                        {latestLog ? (
                            <div className="lead-manager-latest-log">
                                <div className="lead-manager-history-top">
                                    <div className="lead-manager-history-badge-group">
                                        <span className={getLeadStatusPillClass(latestLog.status || 'New')}>
                                            {latestLog.status || 'Update'}
                                        </span>
                                        <span className="lead-manager-history-actor-inline">
                                            {latestLog.user || 'Admin'}
                                        </span>
                                    </div>
                                    <span className="lead-manager-history-time">
                                        {formatHistoryTimestamp(latestLog.timestamp)}
                                    </span>
                                </div>
                                <p className="lead-manager-history-note">{latestLog.note}</p>
                            </div>
                        ) : (
                            <p className="lead-manager-muted">
                                No correspondence or status logs yet.
                            </p>
                        )}

                        {olderHistory.length > 0 && (
                            <div className="lead-manager-history-list console-scroll">
                                {olderHistory.map((entry, idx) => (
                                    <div
                                        key={`${entry.timestamp || idx}-${idx}`}
                                        className="lead-manager-history-row"
                                    >
                                        <div className="lead-manager-history-top">
                                            <div className="lead-manager-history-badge-group">
                                                <span className={getLeadStatusPillClass(entry.status || 'New')}>
                                                    {entry.status || 'Update'}
                                                </span>
                                                <span className="lead-manager-history-actor-inline">
                                                    {entry.user || 'Admin'}
                                                </span>
                                            </div>
                                            <span className="lead-manager-history-time">
                                                {formatHistoryTimestamp(entry.timestamp)}
                                            </span>
                                        </div>
                                        <p className="lead-manager-history-note">{entry.note}</p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </form>

                {feedback && (
                    <div
                        className={`intake-alert ${feedback.type === 'success'
                                ? 'intake-alert--success'
                                : 'intake-alert--error'
                            }`}
                        role="status"
                    >
                        {feedback.type === 'success' ? (
                            <CheckCircle2 className="lead-alert-icon" />
                        ) : (
                            <AlertCircle className="lead-alert-icon" />
                        )}
                        <span>{feedback.message}</span>
                    </div>
                )}
            </div>

            {/* Pinned Save Lead Footer */}
            <div className="lead-manager-footer">
                <button
                    type="submit"
                    form="lead-manager-form"
                    disabled={isBusy}
                    className="gold-button lead-manager-save-btn"
                >
                    <Save className="lead-btn-icon" />
                    <span>{isSaving ? 'Saving Lead...' : 'Save Lead'}</span>
                </button>
            </div>
        </div>
    );
}

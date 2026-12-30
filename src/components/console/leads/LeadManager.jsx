import React, { useState, useEffect, useMemo } from 'react';
import {
    X,
    Save,
    ArrowRightCircle,
    CheckCircle2,
    AlertCircle,
    ArrowUpRight,
} from 'lucide-react';
import { auth } from '../../../firebaseClient';
import {
    resolveActiveUserName,
    createAuditHistoryEntry,
} from '../../../utils/auditUtils';
import { buildLeadAudit } from '../../../utils/leadAudit';
import {
    LEAD_CLOSED_REASONS,
    getAllowedLeadStatusOptions,
    getLeadStatusPillClass,
    normalizeLeadStatus,
} from '../../../constants/leadOptions';
import {
    LEAD_SOURCE_OPTIONS,
    SOCIAL_PLATFORM_OPTIONS,
    getLeadSourcePlaceholder,
} from '../../../constants/bookingOptions';
import { updateLead, finalizeLeadConversion } from '../../../services/leadService';
import EventManualBookingIntake from '../events/EventManualBookingIntake';
import ClientStatusBadge from '../shared/ClientStatusBadge';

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
 * and converting an existing lead record into a client + AI-parsed booking.
 */
export default function LeadManager({
    lead,
    env = 'test',
    onClose,
    onNavigateToRecord,
    clientStatus = null,
}) {
    const [formState, setFormState] = useState({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        leadSource: '',
        leadSourceDetails: '',
        status: 'New Inquiry',
        ClosedReason: '',
        ClosedDetails: '',
        notes: '',
    });
    const [historyEntries, setHistoryEntries] = useState([]);
    const [correspondenceNote, setCorrespondenceNote] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [isConvertingView, setIsConvertingView] = useState(false);
    const [showConvertConfirm, setShowConvertConfirm] = useState(false);
    const [feedback, setFeedback] = useState(null);
    const [conversionResult, setConversionResult] = useState(null);
    const [persistedLead, setPersistedLead] = useState(lead || null);

    // Hydrate form fields and local correspondence history when switching leads
    useEffect(() => {
        if (!lead) return;
        setPersistedLead(lead);

        setFormState({
            firstName: lead.firstName || '',
            lastName: lead.lastName || '',
            email: lead.email || '',
            phone: lead.phone || '',
            leadSource: lead.leadSource || '',
            leadSourceDetails: lead.leadSourceDetails || '',
            status: normalizeLeadStatus(lead.status),
            ClosedReason: lead.ClosedReason || '',
            ClosedDetails: lead.ClosedDetails || '',
            notes: lead.notes || '',
        });
        setHistoryEntries(Array.isArray(lead.statusHistory) ? lead.statusHistory : []);
        setCorrespondenceNote('');
        setFeedback(null);
        setConversionResult(null);
        setIsConvertingView(false);
    }, [lead?.id]);

    // Keep baseline aligned to the current lead ID (prevents a 1-render mismatch when switching rows)
    const baselineLead =
        persistedLead && lead && persistedLead.id === lead.id
            ? persistedLead
            : lead;

    // Live CDC diff & closing validation anchored to the latest persisted lead baseline
    const audit = useMemo(
        () => buildLeadAudit(baselineLead || {}, { ...formState, correspondenceNote }),
        [baselineLead, formState, correspondenceNote],
    );

    if (!lead) return null;

    const persistedStatus = normalizeLeadStatus(baselineLead?.status);

    const allowedStatusOptions = getAllowedLeadStatusOptions(persistedStatus).filter(
        (status) => status !== 'Converted' || persistedStatus === 'Converted',
    );
    const activeClientId = conversionResult?.clientId || lead.clientId || null;
    const activeBookingId =
        conversionResult?.bookingId || lead.convertedBookingId || null;
    const isTerminalConverted =
        persistedStatus === 'Converted' || Boolean(activeBookingId);
    const isClosedSelected = formState.status === 'Closed';
    const isDiscussionSelected = formState.status === 'Discussion';
    const showConvertAction = isDiscussionSelected && !isTerminalConverted;
    const hasPersistedWorkingNotes = Boolean((baselineLead?.notes || '').trim());
    const hasUnsavedChanges = Boolean(audit.finalAuditNote);
    const isBusy = isSaving;
    const isReadOnly = isBusy || isTerminalConverted;
    const canSave = !isReadOnly && hasUnsavedChanges && audit.isClosingValid;
    const canConvert =
        showConvertAction &&
        persistedStatus === 'Discussion' &&
        hasPersistedWorkingNotes &&
        !hasUnsavedChanges &&
        !isReadOnly;
    const isSocialMedia = formState.leadSource === 'Social Media';

    const leadFullName =
        [formState.firstName, formState.lastName].filter(Boolean).join(' ').trim() ||
        'Unknown Contact';

    const newestFirstHistory = [...historyEntries].reverse();
    const latestLog = newestFirstHistory[0] || null;
    const olderHistory = newestFirstHistory.slice(1);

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
        if (!audit.isClosingValid) {
            setFeedback({
                type: 'error',
                message: 'Please select a Closed Reason and enter Closed Details before saving.',
            });
            return;
        }
        if (!audit.finalAuditNote) return;

        setFeedback(null);
        setIsSaving(true);

        try {
            const actorName = resolveActiveUserName(auth.currentUser);
            const auditEntry = createAuditHistoryEntry({
                status: audit.updateFields.status,
                note: audit.finalAuditNote,
                user: actorName,
                timestamp: new Date().toISOString(),
            });

            await updateLead(env, lead.id, audit.updateFields, auditEntry);

            setPersistedLead((prev) => ({
                ...(prev || lead),
                ...audit.updateFields,
            }));

            setHistoryEntries((prev) => [...prev, auditEntry]);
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

    const handleStartConversion = () => {
        if (!canConvert) return;
        setShowConvertConfirm(true);
    };

    const handleConfirmConversion = () => {
        setShowConvertConfirm(false);
        setFeedback(null);
        setIsConvertingView(true);
    };

    const handleConversionSuccess = async ({ bookingId, clientId, formData: submittedForm }) => {
        const actorName = resolveActiveUserName(auth.currentUser);
        const leadAuditEntry = createAuditHistoryEntry({
            status: 'Converted',
            note: `Lead converted to Booking ${bookingId}.`,
            user: actorName,
            timestamp: new Date().toISOString(),
        });

        const result = await finalizeLeadConversion(
            env,
            baselineLead,
            {
                bookingId,
                clientId,
                firstName: submittedForm.firstName,
                lastName: submittedForm.lastName,
                email: submittedForm.email,
                phone: submittedForm.phone,
                leadSource: submittedForm.leadSource,
                leadSourceDetails: submittedForm.leadSourceDetails,
                leadAuditEntry,
            },
        );

        setPersistedLead((prev) => ({
            ...(prev || baselineLead),
            status: 'Converted',
            clientId: result.clientId,
            convertedBookingId: result.bookingId,
        }));
        setFormState((prev) => ({ ...prev, status: 'Converted' }));
        setHistoryEntries((prev) => [...prev, leadAuditEntry]);
        setConversionResult(result);
        setIsConvertingView(false);
        setFeedback({
            type: 'success',
            message: `Converted to Client ${result.clientId} and Booking ${result.bookingId}.`,
        });
    };

    // In-place crimson swap when converting this lead into a booking (committed DB state only)
    if (isConvertingView) {
        return (
            <EventManualBookingIntake
                env={env}
                conversionLead={baselineLead}
                onCancelConversion={() => setIsConvertingView(false)}
                onConversionSuccess={handleConversionSuccess}
            />
        );
    }

    return (
        <div className="lead-manager-card">
            {/* Pinned Header (Unified 3-Row Layout) */}
            <div className="lead-manager-header">
                <div className="lead-manager-header-main">
                    <h3 className="forum lead-manager-title">
                        Lead <span className="section-heading-accent">Manager</span>
                    </h3>
                    <p className="lead-manager-identity">
                        <span className="lead-manager-identity-name">{leadFullName}</span>
                        {clientStatus && (
                            <>
                                {' '}
                                <ClientStatusBadge status={clientStatus} />
                            </>
                        )}
                        <span className="lead-manager-identity-sep">·</span>
                        <span className="lead-manager-code">{lead.leadId || lead.id}</span>
                    </p>
                    <div className="lead-manager-pills">
                        <span className={getLeadStatusPillClass(formState.status)}>
                            {formState.status}
                        </span>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={onClose}
                    disabled={isBusy}
                    className="btn-console-action shrink-0"
                    title="Close Lead Manager and return to Manual Lead Entry"
                >
                    <X className="lead-btn-icon" />
                    <span>Manual Entry</span>
                </button>
            </div>

            {/* Scrollable Middle Content */}
            <div className="lead-manager-scroll-body console-scroll">
                {/* Read-Only AI Triage & Original Inquiry Context */}
                {(lead.aiTriageSummary || lead.inquiryMessage) && (
                    <div className="lead-manager-panel">
                        {lead.aiTriageSummary && (
                            <div className="lead-manager-context-block">
                                <span className="lead-manager-section-label">AI Summary</span>
                                <p className="lead-manager-copy">{lead.aiTriageSummary}</p>
                            </div>
                        )}
                        {lead.inquiryMessage && (
                            <div className="lead-manager-context-block lead-manager-context-block--message">
                                <span className="lead-manager-section-label lead-manager-section-label--message">
                                    Original Message
                                </span>
                                <p className="lead-manager-copy">{lead.inquiryMessage}</p>
                            </div>
                        )}
                    </div>
                )}

                {/* Linked Client / Booking IDs (Navigable cross-module links, hidden when empty) */}
                {(activeClientId || activeBookingId) && (
                    <div className="lead-manager-panel lead-manager-id-stack">
                        {activeClientId && (
                            <div>
                                <span className="drawer-label">Client ID</span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        onNavigateToRecord?.('clients', activeClientId)
                                    }
                                    disabled={typeof onNavigateToRecord !== 'function'}
                                    className="client-history-item client-history-item--interactive"
                                    title="Open this client in Client Management"
                                >
                                    <span className="drawer-input--mono event-id-emerald">
                                        {activeClientId}
                                    </span>
                                    <ArrowUpRight
                                        className="client-history-link-icon"
                                        aria-hidden="true"
                                    />
                                </button>
                            </div>
                        )}

                        {activeBookingId && (
                            <div>
                                <span className="drawer-label">Booking ID</span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        onNavigateToRecord?.('events', activeBookingId)
                                    }
                                    disabled={typeof onNavigateToRecord !== 'function'}
                                    className="client-history-item client-history-item--interactive"
                                    title="Open this booking in Event Management"
                                >
                                    <span className="drawer-input--mono event-id-amber">
                                        {activeBookingId}
                                    </span>
                                    <ArrowUpRight
                                        className="client-history-link-icon"
                                        aria-hidden="true"
                                    />
                                </button>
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
                    {/* Row 1: Contact Name */}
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
                                disabled={isReadOnly}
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
                                disabled={isReadOnly}
                                className="drawer-input"
                            />
                        </div>
                    </div>

                    {/* Row 2: Contact Channels */}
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
                                disabled={isReadOnly}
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
                                disabled={isReadOnly}
                                className="drawer-input"
                            />
                        </div>
                    </div>

                    {/* Row 3: Lead Source */}
                    <div>
                        <label htmlFor="mgr-leadSource" className="drawer-label">
                            Lead Source
                        </label>
                        <select
                            id="mgr-leadSource"
                            name="leadSource"
                            value={formState.leadSource}
                            onChange={handleFieldChange}
                            disabled={isReadOnly}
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

                    {/* Row 4: Source Details */}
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
                                disabled={isReadOnly}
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
                                disabled={isReadOnly}
                                placeholder={getLeadSourcePlaceholder(formState.leadSource)}
                                className="drawer-input"
                            />
                        )}
                    </div>

                    {/* Mutable Working Notes */}
                    <div>
                        <label htmlFor="mgr-notes" className="drawer-label">
                            Working Notes
                            <span className="drawer-label-hint">
                                (AI uses this to build the booking)
                            </span>
                        </label>
                        <textarea
                            id="mgr-notes"
                            name="notes"
                            rows={2}
                            value={formState.notes}
                            onChange={handleFieldChange}
                            disabled={isReadOnly}
                            placeholder="Add discussed event details (date, time, venue, guest count, show type)..."
                            className="drawer-input drawer-textarea intake-textarea--compact"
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
                                        <span className={getLeadStatusPillClass(latestLog.status || 'New Inquiry')}>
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
                                                <span className={getLeadStatusPillClass(entry.status || 'New Inquiry')}>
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

            {/* Compact Sticky Footer */}
            <div className="lead-manager-footer">
                <div className="lead-manager-footer-controls">
                    <div className="lead-manager-footer-status">
                        <label htmlFor="mgr-status" className="drawer-label">
                            Pipeline Status
                        </label>
                        <select
                            id="mgr-status"
                            name="status"
                            value={formState.status}
                            onChange={handleFieldChange}
                            disabled={isReadOnly}
                            className="drawer-input"
                        >
                            {allowedStatusOptions.map((st) => (
                                <option key={st} value={st}>
                                    {st}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="lead-manager-footer-note">
                        <label htmlFor="mgr-correspondence" className="drawer-label">
                            Follow-Up Note
                        </label>
                        <input
                            id="mgr-correspondence"
                            type="text"
                            value={correspondenceNote}
                            onChange={(e) => setCorrespondenceNote(e.target.value)}
                            disabled={isReadOnly}
                            placeholder="e.g., Left voicemail or sent quote..."
                            className="drawer-input"
                        />
                    </div>
                </div>

                {showConvertConfirm && (
                    <div
                        className="console-modal-backdrop"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="convert-modal-title"
                    >
                        <div className="console-modal-card">
                            <h4 id="convert-modal-title" className="console-modal-title">
                                Convert {leadFullName} into a Booking?
                            </h4>
                            <p className="console-modal-body">
                                This will open the pre-filled Booking Intake form. Once submitted, this lead will be locked as <strong>Converted</strong>.
                            </p>
                            <div className="console-modal-actions">
                                <button
                                    type="button"
                                    onClick={() => setShowConvertConfirm(false)}
                                    className="btn-console-action console-modal-btn"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleConfirmConversion}
                                    className="gold-button console-modal-btn"
                                >
                                    Continue
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Conditional Closing Reason & Details (shown right in footer when Closed is selected) */}
                {isClosedSelected && !isTerminalConverted && (
                    <div className="lead-manager-footer-closed">
                        <div>
                            <label htmlFor="mgr-closedReason" className="drawer-label">
                                Closed Reason *
                            </label>
                            <select
                                id="mgr-closedReason"
                                name="ClosedReason"
                                value={formState.ClosedReason}
                                onChange={handleFieldChange}
                                disabled={isReadOnly}
                                required
                                className="drawer-input"
                            >
                                <option value="">Select closing reason...</option>
                                {LEAD_CLOSED_REASONS.map((item) => (
                                    <option key={item.value} value={item.value}>
                                        {item.value}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label htmlFor="mgr-closedDetails" className="drawer-label">
                                Closed Details *
                            </label>
                            <input
                                id="mgr-closedDetails"
                                name="ClosedDetails"
                                type="text"
                                value={formState.ClosedDetails}
                                onChange={handleFieldChange}
                                disabled={isReadOnly}
                                required
                                placeholder="Specific context for closing this lead..."
                                className="drawer-input"
                            />
                        </div>
                    </div>
                )}

                <div
                    className={`lead-manager-footer-actions ${showConvertAction ? 'lead-manager-footer-actions--split' : ''
                        }`}
                >
                    {showConvertAction && (
                        <button
                            type="button"
                            onClick={handleStartConversion}
                            disabled={!canConvert}
                            className="btn-console-action lead-manager-action-btn"
                            title={
                                hasUnsavedChanges
                                    ? 'Save your changes before converting this lead to a booking'
                                    : hasPersistedWorkingNotes
                                        ? 'Convert this lead into a Client record and AI-parsed Booking'
                                        : 'Save discussed event details in Working Notes before converting'
                            }
                        >
                            <ArrowRightCircle className="lead-btn-icon" />
                            <span>Convert to Booking</span>
                        </button>
                    )}

                    <button
                        type="submit"
                        form="lead-manager-form"
                        disabled={!canSave}
                        className="gold-button lead-manager-action-btn"
                    >
                        <Save className="lead-btn-icon" />
                        <span>{isSaving ? 'Saving...' : 'Save Lead'}</span>
                    </button>
                </div>
            </div>
        </div>
    );
}

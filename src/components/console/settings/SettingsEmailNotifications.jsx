import React, { useState, useEffect, useMemo } from 'react';
import {
    Mail,
    Plus,
    Trash2,
    Save,
    RotateCcw,
    CheckCircle2,
    AlertCircle,
} from 'lucide-react';
import {
    isValidAdminEmail,
    subscribeToSettingsEmailNotifications,
    saveAdminNotificationEmails,
} from '../../../services/settingsService';

/**
 * Formats a Firestore Timestamp into a compact local date/time string.
 */
function formatUpdatedAt(timestamp) {
    if (!timestamp || typeof timestamp.toDate !== 'function') return '';
    return timestamp.toDate().toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}

/**
 * Production Admin Notification Settings card.
 * Manages Firestore /settings/notifications (adminEmails[]) with safe
 * backend .env fallback when the list is empty.
 */
export default function SettingsEmailNotifications({
    env = 'test',
    currentUserEmail = '',
}) {
    const [savedEmails, setSavedEmails] = useState([]);
    const [draftEmails, setDraftEmails] = useState([]);
    const [newEmail, setNewEmail] = useState('');
    const [inputError, setInputError] = useState('');
    const [meta, setMeta] = useState({ updatedAt: null, updatedBy: '', exists: false });
    const [loading, setLoading] = useState(true);
    const [status, setStatus] = useState('idle'); // idle | saving | success | error
    const [statusMsg, setStatusMsg] = useState('');

    useEffect(() => {
        const unsubscribe = subscribeToSettingsEmailNotifications(
            (settings) => {
                setSavedEmails(settings.adminEmails);
                setDraftEmails(settings.adminEmails);
                setMeta({
                    updatedAt: settings.updatedAt,
                    updatedBy: settings.updatedBy,
                    exists: settings.exists,
                });
                setLoading(false);
            },
            () => {
                setStatus('error');
                setStatusMsg('Unable to load notification settings. Check Firestore permissions.');
                setLoading(false);
            },
        );

        return () => unsubscribe();
    }, []);

    const isDirty = useMemo(() => {
        if (draftEmails.length !== savedEmails.length) return true;
        return draftEmails.some((email, idx) => email !== savedEmails[idx]);
    }, [draftEmails, savedEmails]);

    const handleAddEmail = (e) => {
        e.preventDefault();
        const trimmed = newEmail.trim();
        setInputError('');
        setStatus('idle');
        setStatusMsg('');

        if (!trimmed) return;

        if (!isValidAdminEmail(trimmed)) {
            setInputError('Please enter a valid email address (e.g., admin@domain.com).');
            return;
        }

        const alreadyExists = draftEmails.some(
            (existing) => existing.toLowerCase() === trimmed.toLowerCase(),
        );
        if (alreadyExists) {
            setInputError('That email address is already on the list.');
            return;
        }

        setDraftEmails((prev) => [...prev, trimmed]);
        setNewEmail('');
    };

    const handleRemoveEmail = (emailToRemove) => {
        setDraftEmails((prev) => prev.filter((item) => item !== emailToRemove));
        setStatus('idle');
        setStatusMsg('');
    };

    const handleReset = () => {
        setDraftEmails(savedEmails);
        setNewEmail('');
        setInputError('');
        setStatus('idle');
        setStatusMsg('');
    };

    const handleSave = async () => {
        setStatus('saving');
        setStatusMsg('');
        setInputError('');

        try {
            const saved = await saveAdminNotificationEmails(draftEmails, currentUserEmail);
            setSavedEmails(saved);
            setDraftEmails(saved);
            setStatus('success');
            setStatusMsg(
                saved.length > 0
                    ? 'Production admin notification recipients updated.'
                    : 'Recipient list cleared. Production will use the backend .env fallback.',
            );
        } catch (error) {
            setStatus('error');
            setStatusMsg(error.message || 'Failed to save notification settings.');
        }
    };

    const isSaving = status === 'saving';
    const lastUpdatedLabel = formatUpdatedAt(meta.updatedAt);

    return (
        <div className="settings-card">
            {/* Header */}
            <div className="settings-card-header">
                <div>
                    <h3 className="forum settings-card-title">
                        <Mail className="settings-card-title-icon" />
                        <span>
                            Email Notification <span className="section-heading-accent">Settings</span>
                        </span>
                    </h3>
                    <p className="section-guide">
                        Manage who receives live production email alerts for new bookings and general inquiries.
                    </p>
                </div>

                <span className="settings-count-badge">
                    {draftEmails.length} {draftEmails.length === 1 ? 'Recipient' : 'Recipients'}
                </span>
            </div>

            {/* Sandbox context note */}
            {env === 'test' && (
                <div className="settings-sandbox-note">
                    <strong>Sandbox Note:</strong> Test-mode emails still route to the backend{' '}
                    <code>.env</code> test override. Changes saved here apply to{' '}
                    <strong>Production</strong> alerts immediately.
                </div>
            )}

            {loading ? (
                <p className="settings-loading-text">Loading notification settings...</p>
            ) : (
                <>
                    {/* Add Recipient Form */}
                    <form onSubmit={handleAddEmail} className="settings-add-form" noValidate>
                        <input
                            type="email"
                            value={newEmail}
                            onChange={(e) => {
                                setNewEmail(e.target.value);
                                if (inputError) setInputError('');
                            }}
                            placeholder="Add admin email (e.g., anjo@amazeandwonder.com)"
                            disabled={isSaving}
                            className="intake-input settings-add-input"
                            aria-label="New admin notification email"
                        />
                        <button
                            type="submit"
                            disabled={isSaving || !newEmail.trim()}
                            className="btn-console-action settings-add-btn"
                        >
                            <Plus className="settings-icon-md" />
                            <span>Add Recipient</span>
                        </button>
                    </form>

                    {inputError && (
                        <p className="settings-input-error" role="alert">
                            {inputError}
                        </p>
                    )}

                    {/* Recipient List */}
                    <div className="settings-recipient-list">
                        {draftEmails.length === 0 ? (
                            <div className="settings-recipient-empty">
                                No custom recipients configured in Firestore. Production alerts will safely fall back
                                to the backend <code>ADMIN_NOTIFICATION_EMAIL</code> in <code>.env</code>.
                            </div>
                        ) : (
                            draftEmails.map((email) => (
                                <div key={email} className="settings-recipient-row">
                                    <span className="settings-recipient-email">{email}</span>
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveEmail(email)}
                                        disabled={isSaving}
                                        className="settings-remove-btn"
                                        title={`Remove ${email}`}
                                        aria-label={`Remove ${email}`}
                                    >
                                        <Trash2 className="settings-icon-md" />
                                    </button>
                                </div>
                            ))
                        )}
                    </div>

                    {/* Action Bar & Audit Metadata */}
                    <div className="settings-action-bar">
                        <div className="settings-action-status">
                            {isDirty ? (
                                <span className="settings-status-unsaved">Unsaved changes</span>
                            ) : lastUpdatedLabel ? (
                                <span>
                                    Last saved {lastUpdatedLabel}
                                    {meta.updatedBy ? ` by ${meta.updatedBy}` : ''}
                                </span>
                            ) : (
                                <span>Using backend .env default</span>
                            )}
                        </div>

                        <div className="settings-action-buttons">
                            {isDirty && (
                                <button
                                    type="button"
                                    onClick={handleReset}
                                    disabled={isSaving}
                                    className="btn-console-action settings-action-btn"
                                >
                                    <RotateCcw className="settings-icon-sm" />
                                    <span>Reset</span>
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={handleSave}
                                disabled={isSaving || !isDirty}
                                className="gold-button settings-save-btn"
                            >
                                <Save className="settings-icon-md" />
                                <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
                            </button>
                        </div>
                    </div>

                    {/* Feedback Banners */}
                    {status === 'success' && (
                        <div className="intake-alert intake-alert--success" role="status">
                            <CheckCircle2 className="lead-alert-icon" />
                            <span>{statusMsg}</span>
                        </div>
                    )}

                    {status === 'error' && (
                        <div className="intake-alert intake-alert--error" role="status">
                            <AlertCircle className="lead-alert-icon" />
                            <span>{statusMsg}</span>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

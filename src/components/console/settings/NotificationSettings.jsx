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
    subscribeToNotificationSettings,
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
export default function NotificationSettings({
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
        const unsubscribe = subscribeToNotificationSettings(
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
        <div className="bg-[#1a1a1a] border border-[#333] rounded-xl p-4 sm:p-5 text-white">
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#333] pb-3.5 mb-4 flex-wrap">
                <div>
                    <h3 className="forum text-xl font-bold text-white flex items-center gap-2">
                        <Mail className="w-5 h-5 text-[#EAB308]" />
                        <span>
                            Notification <span className="section-heading-accent">Settings</span>
                        </span>
                    </h3>
                    <p className="section-guide">
                        Manage who receives live production email alerts for new bookings and general inquiries.
                    </p>
                </div>

                <span className="px-2.5 py-1 text-xs font-semibold rounded bg-[#262626] text-gray-300 border border-[#444]">
                    {draftEmails.length} {draftEmails.length === 1 ? 'Recipient' : 'Recipients'}
                </span>
            </div>

            {/* Sandbox context note */}
            {env === 'test' && (
                <div className="mb-4 px-3 py-2 rounded-md bg-amber-500/10 border border-[#EAB308]/35 text-xs text-amber-200 leading-relaxed">
                    <strong>Sandbox Note:</strong> Test-mode emails still route to the backend{' '}
                    <code className="text-[#EAB308]">.env</code> test override. Changes saved here apply to{' '}
                    <strong>Production</strong> alerts immediately.
                </div>
            )}

            {loading ? (
                <p className="text-sm text-gray-400 py-4">Loading notification settings...</p>
            ) : (
                <>
                    {/* Add Recipient Form */}
                    <form onSubmit={handleAddEmail} className="flex flex-col sm:flex-row gap-2 mb-3" noValidate>
                        <input
                            type="email"
                            value={newEmail}
                            onChange={(e) => {
                                setNewEmail(e.target.value);
                                if (inputError) setInputError('');
                            }}
                            placeholder="Add admin email (e.g., anjo@amazeandwonder.com)"
                            disabled={isSaving}
                            className="intake-input flex-1"
                            aria-label="New admin notification email"
                        />
                        <button
                            type="submit"
                            disabled={isSaving || !newEmail.trim()}
                            className="btn-console-action inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                            <Plus className="w-4 h-4" />
                            <span>Add Recipient</span>
                        </button>
                    </form>

                    {inputError && (
                        <p className="text-xs text-red-400 mb-3" role="alert">
                            {inputError}
                        </p>
                    )}

                    {/* Recipient List */}
                    <div className="border border-[#2d2d2d] rounded-lg bg-[#151515] divide-y divide-[#2d2d2d] mb-4">
                        {draftEmails.length === 0 ? (
                            <div className="px-4 py-4 text-xs text-gray-400 leading-relaxed">
                                No custom recipients configured in Firestore. Production alerts will safely fall back
                                to the backend <code className="text-gray-300">ADMIN_NOTIFICATION_EMAIL</code> in{' '}
                                <code className="text-gray-300">.env</code>.
                            </div>
                        ) : (
                            draftEmails.map((email) => (
                                <div
                                    key={email}
                                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                                >
                                    <span className="text-gray-200 truncate">{email}</span>
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveEmail(email)}
                                        disabled={isSaving}
                                        className="text-gray-400 hover:text-red-400 transition-colors p-1 rounded cursor-pointer"
                                        title={`Remove ${email}`}
                                        aria-label={`Remove ${email}`}
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            ))
                        )}
                    </div>

                    {/* Action Bar & Audit Metadata */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#2d2d2d]">
                        <div className="text-xs text-gray-400">
                            {isDirty ? (
                                <span className="text-[#EAB308] font-semibold">Unsaved changes</span>
                            ) : lastUpdatedLabel ? (
                                <span>
                                    Last saved {lastUpdatedLabel}
                                    {meta.updatedBy ? ` by ${meta.updatedBy}` : ''}
                                </span>
                            ) : (
                                <span>Using backend .env default</span>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            {isDirty && (
                                <button
                                    type="button"
                                    onClick={handleReset}
                                    disabled={isSaving}
                                    className="btn-console-action inline-flex items-center gap-1.5"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Reset</span>
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={handleSave}
                                disabled={isSaving || !isDirty}
                                className="gold-button rounded-lg px-6 py-3 text-sm font-semibold inline-flex items-center gap-2"
                            >


                                <Save className="w-4 h-4" />
                                <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
                            </button>
                        </div>
                    </div>

                    {/* Feedback Banners */}
                    {status === 'success' && (
                        <div className="intake-alert intake-alert--success mt-3" role="status">
                            <CheckCircle2 className="lead-alert-icon" />
                            <span>{statusMsg}</span>
                        </div>
                    )}

                    {status === 'error' && (
                        <div className="intake-alert intake-alert--error mt-3" role="status">
                            <AlertCircle className="lead-alert-icon" />
                            <span>{statusMsg}</span>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

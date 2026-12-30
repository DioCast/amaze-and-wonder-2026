import React, { useState } from 'react';
import { UserPlus, CheckCircle2, AlertCircle } from 'lucide-react';
import {
    CLIENT_STATUS_OPTIONS,
    findClientByContact,
    createClientRecord,
} from '../../../services/clientService';

const LEAD_SOURCE_OPTIONS = [
    'Word of Mouth / Referral',
    'Website',
    'Google Search',
    'Social Media',
    'Event / Live Show',
    'Repeat Client',
    'Direct Outreach',
    'Other',
];

const INITIAL_FORM = {
    firstName: '',
    lastName: '',
    organization: '',
    email: '',
    phone: '',
    status: 'Active',
    leadSource: '',
    leadSourceDetails: '',
    notes: '',
};

/**
 * Manual Client Entry form for the right column of Client Management.
 * Enforces email/phone deduplication before creating a new CL-2026-XXXXX record.
 */
export default function ClientManualEntry({
    env = 'test',
    currentUserEmail = '',
    onClientCreated,
}) {
    const [form, setForm] = useState(INITIAL_FORM);
    const [status, setStatus] = useState('idle'); // idle | submitting | success | error
    const [feedback, setFeedback] = useState('');

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
        if (status !== 'idle') {
            setStatus('idle');
            setFeedback('');
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setStatus('idle');
        setFeedback('');

        const firstName = form.firstName.trim();
        const email = form.email.trim();
        const phone = form.phone.trim();

        if (!firstName) {
            setStatus('error');
            setFeedback('First name is required.');
            return;
        }

        if (!email && !phone) {
            setStatus('error');
            setFeedback('Please provide at least an email address or phone number.');
            return;
        }

        setStatus('submitting');

        try {
            const existing = await findClientByContact(env, { email, phone });
            if (existing) {
                const existingName = [existing.firstName, existing.lastName]
                    .filter(Boolean)
                    .join(' ') || 'Unnamed Client';
                setStatus('error');
                setFeedback(
                    `Duplicate detected: ${existingName} (${existing.clientId || existing.id}) already uses this email or phone.`,
                );
                return;
            }

            const created = await createClientRecord(
                env,
                form,
                currentUserEmail || 'admin',
            );

            setForm(INITIAL_FORM);
            setStatus('success');
            setFeedback(`Client ${created.clientId} added to directory.`);

            if (typeof onClientCreated === 'function') {
                onClientCreated(created);
            }
        } catch (error) {
            console.error('Failed to create client record:', error);
            setStatus('error');
            setFeedback(error.message || 'Failed to add client. Please try again.');
        }
    };

    const isSubmitting = status === 'submitting';

    return (
        <div className="lead-intake-card console-scroll">
            <div className="lead-intake-header">
                <h3 className="forum lead-intake-title">
                    Add <span className="section-heading-accent">Client</span>
                </h3>
                <p className="section-guide">
                    Pre-load corporate planners, venue contacts, or past clients directly into the directory.
                </p>
            </div>

            <form onSubmit={handleSubmit} className="lead-intake-form" noValidate>
                {/* Row 1: First & Last Name */}
                <div className="intake-row-2col">
                    <div>
                        <label htmlFor="client-firstName" className="intake-label">
                            First Name <span className="intake-label-required">*</span>
                        </label>
                        <input
                            id="client-firstName"
                            name="firstName"
                            type="text"
                            value={form.firstName}
                            onChange={handleChange}
                            placeholder="e.g., Elena"
                            disabled={isSubmitting}
                            className="intake-input"
                        />
                    </div>

                    <div>
                        <label htmlFor="client-lastName" className="intake-label">
                            Last Name <span className="intake-label-optional">(Optional)</span>
                        </label>
                        <input
                            id="client-lastName"
                            name="lastName"
                            type="text"
                            value={form.lastName}
                            onChange={handleChange}
                            placeholder="e.g., Morales"
                            disabled={isSubmitting}
                            className="intake-input"
                        />
                    </div>
                </div>

                {/* Row 2: Organization & Client Status */}
                <div className="intake-row-2col">
                    <div>
                        <label htmlFor="client-organization" className="intake-label">
                            Organization <span className="intake-label-optional">(Optional)</span>
                        </label>
                        <input
                            id="client-organization"
                            name="organization"
                            type="text"
                            value={form.organization}
                            onChange={handleChange}
                            placeholder="Company, school, or venue"
                            disabled={isSubmitting}
                            className="intake-input"
                        />
                    </div>

                    <div>
                        <label htmlFor="client-status" className="intake-label">
                            Client Status
                        </label>
                        <select
                            id="client-status"
                            name="status"
                            value={form.status}
                            onChange={handleChange}
                            disabled={isSubmitting}
                            className="intake-select"
                        >
                            {CLIENT_STATUS_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                    {opt}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* Row 3: Email & Phone */}
                <div className="intake-row-2col">
                    <div>
                        <label htmlFor="client-email" className="intake-label">
                            Email <span className="intake-label-optional">(Email or Phone req.)</span>
                        </label>
                        <input
                            id="client-email"
                            name="email"
                            type="email"
                            value={form.email}
                            onChange={handleChange}
                            placeholder="name@domain.com"
                            disabled={isSubmitting}
                            className="intake-input"
                        />
                    </div>

                    <div>
                        <label htmlFor="client-phone" className="intake-label">
                            Phone <span className="intake-label-optional">(Optional)</span>
                        </label>
                        <input
                            id="client-phone"
                            name="phone"
                            type="tel"
                            value={form.phone}
                            onChange={handleChange}
                            placeholder="(702) 555-0148"
                            disabled={isSubmitting}
                            className="intake-input"
                        />
                    </div>
                </div>

                {/* Row 4: Lead Source & Source Details */}
                <div className="intake-row-2col">
                    <div>
                        <label htmlFor="client-leadSource" className="intake-label">
                            Lead Source
                        </label>
                        <select
                            id="client-leadSource"
                            name="leadSource"
                            value={form.leadSource}
                            onChange={handleChange}
                            disabled={isSubmitting}
                            className="intake-select"
                        >
                            <option value="">Select source...</option>
                            {LEAD_SOURCE_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                    {opt}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label htmlFor="client-leadSourceDetails" className="intake-label">
                            Source Details <span className="intake-label-optional">(Optional)</span>
                        </label>
                        <input
                            id="client-leadSourceDetails"
                            name="leadSourceDetails"
                            type="text"
                            value={form.leadSourceDetails}
                            onChange={handleChange}
                            placeholder="e.g., Referred by committee"
                            disabled={isSubmitting}
                            className="intake-input"
                        />
                    </div>
                </div>

                {/* Row 5: Client Notes */}
                <div>
                    <label htmlFor="client-notes" className="intake-label">
                        Client Notes <span className="intake-label-optional">(Optional)</span>
                    </label>
                    <textarea
                        id="client-notes"
                        name="notes"
                        rows={2}
                        value={form.notes}
                        onChange={handleChange}
                        placeholder="Persistent preferences (e.g., Prefers SMS, needs W-9 before deposit)..."
                        disabled={isSubmitting}
                        className="intake-textarea intake-textarea--compact"
                    />
                </div>

                {/* Submit */}
                <button
                    type="submit"
                    disabled={isSubmitting}
                    className="gold-button lead-intake-submit"
                >
                    <UserPlus className="lead-btn-icon" />
                    <span>{isSubmitting ? 'Adding Client...' : 'Add Client to Directory'}</span>
                </button>

                {/* Feedback */}
                {status === 'success' && (
                    <div className="intake-alert intake-alert--success" role="status">
                        <CheckCircle2 className="lead-alert-icon" />
                        <span>{feedback}</span>
                    </div>
                )}

                {status === 'error' && (
                    <div className="intake-alert intake-alert--error" role="alert">
                        <AlertCircle className="lead-alert-icon" />
                        <span>{feedback}</span>
                    </div>
                )}
            </form>
        </div>
    );
}

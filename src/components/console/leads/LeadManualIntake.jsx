import React, { useState } from 'react';
import { Send, CheckCircle2, AlertCircle } from 'lucide-react';
import {
    LEAD_SOURCE_OPTIONS,
    SOCIAL_PLATFORM_OPTIONS,
    getLeadSourcePlaceholder,
} from '../../../constants/bookingOptions';
import { createManualLead } from '../../../services/leadService';

const INITIAL_FORM_STATE = {
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    leadSource: '',
    leadSourceDetails: '',
    inquiryMessage: '',
    notes: '',
};

/**
 * Manual Lead Entry card for logging offline or non-form inquiries
 * (phone calls, texts, DMs, walk-ups) into the environment-scoped leads collection.
 */
export default function LeadManualIntake({ env = 'test' }) {
    const [formData, setFormData] = useState(INITIAL_FORM_STATE);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [feedback, setFeedback] = useState(null);

    // Social Media switches Source Details from free-text to a curated platform selector
    const isSocialMedia = formData.leadSource === 'Social Media';

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: value,
            // Clear stale source details whenever the parent leadSource changes
            ...(name === 'leadSource' ? { leadSourceDetails: '' } : {}),
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFeedback(null);

        if (!formData.firstName.trim() && !formData.lastName.trim()) {
            setFeedback({
                type: 'error',
                message: 'Please enter at least a first or last name.',
            });
            return;
        }

        // Require at least one direct follow-up channel before creating a lead record
        if (!formData.email.trim() && !formData.phone.trim()) {
            setFeedback({
                type: 'error',
                message: 'Please provide an email address or phone number.',
            });
            return;
        }

        if (!formData.leadSource) {
            setFeedback({
                type: 'error',
                message: 'Please select a lead source for pipeline reporting.',
            });
            return;
        }

        if (!formData.inquiryMessage.trim()) {
            setFeedback({
                type: 'error',
                message: 'Please enter a brief summary of what the lead is asking about.',
            });
            return;
        }

        setIsSubmitting(true);
        try {
            const created = await createManualLead(env, formData);
            setFormData(INITIAL_FORM_STATE);
            setFeedback({
                type: 'success',
                message: `Lead ${created.leadId} added to the pipeline.`,
            });
        } catch (error) {
            console.error('Failed to create manual lead:', error);
            setFeedback({
                type: 'error',
                message: error.message || 'Could not save lead. Please try again.',
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="lead-intake-card console-scroll">
            <div className="lead-intake-header">
                <h3 className="forum lead-intake-title">
                    Manual <span className="section-heading-accent">Lead Entry</span>
                </h3>
                <p className="section-guide">
                    Log phone calls, texts, DMs, or walk-up inquiries into the Leads Pipeline.
                </p>
            </div>

            <form onSubmit={handleSubmit} className="lead-intake-form" noValidate>
                <div className="intake-row-2col">
                    <div>
                        <label htmlFor="lead-firstName" className="intake-label">
                            First Name <span className="intake-label-required">*</span>
                        </label>
                        <input
                            id="lead-firstName"
                            name="firstName"
                            type="text"
                            value={formData.firstName}
                            onChange={handleChange}
                            disabled={isSubmitting}
                            placeholder="First"
                            className="intake-input"
                        />
                    </div>

                    <div>
                        <label htmlFor="lead-lastName" className="intake-label">
                            Last Name <span className="intake-label-optional">(Optional)</span>
                        </label>
                        <input
                            id="lead-lastName"
                            name="lastName"
                            type="text"
                            value={formData.lastName}
                            onChange={handleChange}
                            disabled={isSubmitting}
                            placeholder="Last"
                            className="intake-input"
                        />
                    </div>
                </div>

                <div className="intake-row-2col">
                    <div>
                        <label htmlFor="lead-email" className="intake-label">
                            Email <span className="intake-label-optional">(Email or Phone req.)</span>
                        </label>
                        <input
                            id="lead-email"
                            name="email"
                            type="email"
                            value={formData.email}
                            onChange={handleChange}
                            disabled={isSubmitting}
                            placeholder="client@domain.com"
                            className="intake-input"
                        />
                    </div>

                    <div>
                        <label htmlFor="lead-phone" className="intake-label">
                            Phone <span className="intake-label-optional">(Optional)</span>
                        </label>
                        <input
                            id="lead-phone"
                            name="phone"
                            type="tel"
                            value={formData.phone}
                            onChange={handleChange}
                            disabled={isSubmitting}
                            placeholder="(702) 555-0199"
                            className="intake-input"
                        />
                    </div>
                </div>

                <div className="intake-row-2col">
                    <div>
                        <label htmlFor="lead-source" className="intake-label">
                            Lead Source <span className="intake-label-required">*</span>
                        </label>
                        <select
                            id="lead-source"
                            name="leadSource"
                            value={formData.leadSource}
                            onChange={handleChange}
                            disabled={isSubmitting}
                            className="intake-select"
                        >
                            <option value="">Select one...</option>
                            {LEAD_SOURCE_OPTIONS.map((source) => (
                                <option key={source} value={source}>
                                    {source}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label htmlFor="lead-sourceDetails" className="intake-label">
                            Source Details <span className="intake-label-optional">(Optional)</span>
                        </label>
                        {isSocialMedia ? (
                            <select
                                id="lead-sourceDetails"
                                name="leadSourceDetails"
                                value={formData.leadSourceDetails}
                                onChange={handleChange}
                                disabled={isSubmitting}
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
                                id="lead-sourceDetails"
                                name="leadSourceDetails"
                                type="text"
                                value={formData.leadSourceDetails}
                                onChange={handleChange}
                                disabled={isSubmitting}
                                placeholder={getLeadSourcePlaceholder(formData.leadSource)}
                                className="intake-input"
                            />
                        )}
                    </div>
                </div>

                <div>
                    <label htmlFor="lead-inquiryMessage" className="intake-label">
                        Inquiry Summary <span className="intake-label-required">*</span>
                    </label>
                    <textarea
                        id="lead-inquiryMessage"
                        name="inquiryMessage"
                        rows={2}
                        value={formData.inquiryMessage}
                        onChange={handleChange}
                        disabled={isSubmitting}
                        placeholder="What did they ask about? (e.g., Called about close-up magic)"
                        className="intake-textarea intake-textarea--compact"
                    />
                </div>

                <div>
                    <label htmlFor="lead-notes" className="intake-label">
                        Working Notes <span className="intake-label-optional">(Optional)</span>
                    </label>
                    <input
                        id="lead-notes"
                        name="notes"
                        type="text"
                        value={formData.notes}
                        onChange={handleChange}
                        disabled={isSubmitting}
                        placeholder="Follow-up reminder or initial context..."
                        className="intake-input"
                    />
                </div>

                <button
                    type="submit"
                    disabled={isSubmitting}
                    className="gold-button lead-intake-submit"
                >
                    <span>{isSubmitting ? 'Saving Lead...' : 'Add Lead to Pipeline'}</span>
                    <Send className="lead-btn-icon" />
                </button>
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
    );
}

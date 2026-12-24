import React from 'react';
import {
    CheckCircle2,
    Clock,
    Calendar,
    ArrowRight,
    AlertTriangle,
} from 'lucide-react';

export default function DashboardCardActionQueue({
    actionQueue = { totalCount: 0, items: [] },
    onNavigateToRecord,
    onSelectSection,
}) {
    const { totalCount = 0, items = [] } = actionQueue;

    return (
        <div className="dashboard-card">
            <div className="dashboard-card-header">
                <div>
                    <h3 className="dashboard-card-title forum">
                        Action <span className="section-heading-accent">Required</span>
                    </h3>
                    <p className="dashboard-card-subtitle">
                        Unanswered inquiries & booking requests, oldest first
                    </p>
                </div>
                <span className="dashboard-card-pill">
                    {totalCount} open
                </span>
            </div>

            {items.length === 0 ? (
                <div className="dashboard-empty-state dashboard-empty-state--success">
                    <CheckCircle2 className="dashboard-empty-icon" aria-hidden="true" />
                    <span>All caught up — no unreviewed inquiries right now.</span>
                </div>
            ) : (
                <>
                    <ul className="dashboard-queue-list">
                        {items.map((item) => (
                            <li key={`${item.recordType}-${item.id}`}>
                                <button
                                    type="button"
                                    className="dashboard-queue-item"
                                    onClick={() =>
                                        onNavigateToRecord?.(item.targetSection, item.id)
                                    }
                                >
                                    <div className="dashboard-queue-main">
                                        <div className="dashboard-queue-title-row">
                                            <span className="dashboard-queue-name">{item.name}</span>
                                            {item.isImminent && item.imminentLabel && (
                                                <span
                                                    className="dashboard-badge dashboard-badge--urgent"
                                                    title={item.eventDate ? `Event date: ${item.eventDate}` : undefined}
                                                >
                                                    <AlertTriangle size={12} aria-hidden="true" />
                                                    {item.imminentLabel}
                                                </span>
                                            )}
                                        </div>
                                        <div className="dashboard-queue-meta">
                                            <span>{item.subtitle}</span>
                                            {!item.isImminent && item.eventDate && (
                                                <span className="dashboard-queue-date">
                                                    <Calendar size={12} aria-hidden="true" />
                                                    {item.eventDate}
                                                </span>
                                            )}
                                        </div>
                                    </div>


                                    <div className="dashboard-queue-right">
                                        <span className="dashboard-badge dashboard-badge--status">
                                            {item.status}
                                        </span>
                                        <span className="dashboard-queue-wait">
                                            <Clock className="dashboard-meta-icon" aria-hidden="true" />
                                            {item.waitLabel}
                                        </span>
                                        <ArrowRight className="dashboard-queue-arrow" aria-hidden="true" />
                                    </div>
                                </button>
                            </li>
                        ))}
                    </ul>

                    {totalCount > items.length && (
                        <div className="dashboard-card-footer">
                            <button
                                type="button"
                                className="dashboard-footer-link"
                                onClick={() => onSelectSection?.('leads')}
                            >
                                View all {totalCount} open items
                                <ArrowRight className="dashboard-meta-icon" aria-hidden="true" />
                            </button>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

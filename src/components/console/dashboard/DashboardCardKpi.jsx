import React from 'react';

export default function DashboardCardKpi({
    label,
    value,
    sublabel,
    icon: Icon,
    accent = 'default', // 'default' | 'alert' | 'gold' | 'emerald'
    onClick,
}) {
    const accentClass = accent !== 'default' ? `dashboard-kpi-card--${accent}` : '';

    return (
        <button
            type="button"
            onClick={onClick}
            className={`dashboard-kpi-card ${accentClass}`.trim()}
        >
            <div className="dashboard-kpi-top">
                <span className="dashboard-kpi-label">{label}</span>
                {Icon && (
                    <span className="dashboard-kpi-icon-wrap" aria-hidden="true">
                        <Icon className="dashboard-kpi-icon" />
                    </span>
                )}
            </div>

            <div className="dashboard-kpi-value forum">{value}</div>
            <div className="dashboard-kpi-sublabel">{sublabel}</div>
        </button>
    );
}

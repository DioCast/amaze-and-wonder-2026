import React from 'react';
import DashboardCardAttribution from './DashboardCardAttribution';
import DashboardCardMonthlyTrend from './DashboardCardMonthlyTrend';

export default function DashboardRowAnalytics({
    attributionData = [],
    trendData = [],
}) {
    return (
        <section className="dashboard-analytics-grid" aria-label="Marketing and conversion analytics">
            <DashboardCardAttribution attributionData={attributionData} />
            <DashboardCardMonthlyTrend trendData={trendData} />
        </section>
    );
}

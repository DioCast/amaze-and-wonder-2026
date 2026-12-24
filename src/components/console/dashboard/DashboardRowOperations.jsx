import React from 'react';
import DashboardCardActionQueue from './DashboardCardActionQueue';
import DashboardCardCalendar from './DashboardCardCalendar';

export default function DashboardRowOperations({
    actionQueue,
    upcomingShows = [],
    onNavigateToRecord,
    onSelectSection,
}) {
    return (
        <section className="dashboard-operations-grid" aria-label="Operational queue and upcoming shows">
            <DashboardCardActionQueue
                actionQueue={actionQueue}
                onNavigateToRecord={onNavigateToRecord}
                onSelectSection={onSelectSection}
            />
            <DashboardCardCalendar
                upcomingShows={upcomingShows}
                onNavigateToRecord={onNavigateToRecord}
                onSelectSection={onSelectSection}
            />
        </section>
    );
}

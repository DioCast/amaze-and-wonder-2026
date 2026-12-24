import React, { useState, useEffect, useMemo } from 'react';
import { subscribeToEvents } from '../../../services/eventService';
import { subscribeToLeads } from '../../../services/leadService';
import { subscribeToClients } from '../../../services/clientService';
import {
    computeKpiMetrics,
    computeActionQueue,
    computeUpcomingShows,
    computePipelineSnapshot,
    computeLeadAttribution,
    computeMonthlyActivityTrend,
    computeSourcePerformance,
} from '../../../utils/dashboardMetrics';
import DashboardRowKpi from './DashboardRowKpi';
import DashboardRowOperations from './DashboardRowOperations';
import DashboardRowPipeline from './DashboardRowPipeline';
import DashboardRowAnalytics from './DashboardRowAnalytics';
import DashboardCardSourcePerformance from './DashboardCardSourcePerformance';



export default function DashboardOverview({
    env = 'test',
    onSelectSection,
    onNavigateToRecord,
}) {
    const [events, setEvents] = useState([]);
    const [leads, setLeads] = useState([]);
    const [clients, setClients] = useState([]);

    useEffect(() => {
        const unsubEvents = subscribeToEvents(
            (data) => setEvents(data),
            (err) => console.error('Dashboard events subscription error:', err),
            env
        );
        const unsubLeads = subscribeToLeads(
            env,
            (data) => setLeads(data),
            (err) => console.error('Dashboard leads subscription error:', err)
        );
        const unsubClients = subscribeToClients(
            env,
            (data) => setClients(data),
            (err) => console.error('Dashboard clients subscription error:', err)
        );

        return () => {
            unsubEvents?.();
            unsubLeads?.();
            unsubClients?.();
        };
    }, [env]);

    const kpis = useMemo(
        () => computeKpiMetrics(events, leads),
        [events, leads]
    );

    const actionQueue = useMemo(
        () => computeActionQueue(events, leads, 6),
        [events, leads]
    );

    const upcomingShows = useMemo(
        () => computeUpcomingShows(events),
        [events]
    );

    const pipelineData = useMemo(
        () => computePipelineSnapshot(events, leads),
        [events, leads]
    );

    const attributionData = useMemo(
        () => computeLeadAttribution(leads, clients),
        [leads, clients]
    );

    const trendData = useMemo(
        () => computeMonthlyActivityTrend(leads, events, 6),
        [leads, events]
    );

    const sourcePerformance = useMemo(
        () => computeSourcePerformance(leads, events),
        [leads, events]
    );


    return (
        <div className="dashboard-overview">
            <header className="section-header">
                <h2 className="intake-heading forum">
                    Greenroom <span className="section-heading-accent">Overview</span>
                </h2>
                <p className="section-guide">
                    Monitor live operational metrics, upcoming shows, and marketing performance.
                </p>
            </header>

            <DashboardRowKpi
                kpis={kpis}
                onSelectSection={onSelectSection}
            />

            <DashboardRowOperations
                actionQueue={actionQueue}
                upcomingShows={upcomingShows}
                onNavigateToRecord={onNavigateToRecord}
                onSelectSection={onSelectSection}
            />

            <DashboardRowPipeline
                pipelineData={pipelineData}
                onNavigate={onSelectSection}
            />

            <DashboardRowAnalytics
                attributionData={attributionData}
                trendData={trendData}
            />

            <DashboardCardSourcePerformance
                sourcePerformance={sourcePerformance}
            />
        </div>
    );
}

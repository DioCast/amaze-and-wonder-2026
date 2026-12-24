import React from 'react';
import {
    AlertCircle,
    Layers,
    CalendarCheck,
    TrendingUp,
} from 'lucide-react';
import DashboardCardKpi from './DashboardCardKpi';

export default function DashboardRowKpi({ kpis, onSelectSection }) {
    if (!kpis) return null;

    const {
        needsAttention,
        activePipeline,
        confirmedUpcoming,
        conversionRate,
    } = kpis;

    // Jump to Leads if unreviewed leads exist, otherwise Events
    const handleNeedsAttentionClick = () => {
        if (!onSelectSection) return;
        const target = needsAttention.newLeadsCount > 0 ? 'leads' : 'events';
        onSelectSection(target);
    };

    return (
        <section className="dashboard-kpi-grid" aria-label="Key performance indicators">
            <DashboardCardKpi
                label="Needs Attention"
                value={needsAttention.total}
                sublabel={needsAttention.sublabel}
                icon={AlertCircle}
                accent={needsAttention.total > 0 ? 'alert' : 'default'}
                onClick={handleNeedsAttentionClick}
            />

            <DashboardCardKpi
                label="Active Pipeline"
                value={activePipeline.total}
                sublabel={activePipeline.sublabel}
                icon={Layers}
                accent="gold"
                onClick={() => onSelectSection?.('events')}
            />

            <DashboardCardKpi
                label="Confirmed Upcoming"
                value={confirmedUpcoming.total}
                sublabel={confirmedUpcoming.sublabel}
                icon={CalendarCheck}
                accent="emerald"
                onClick={() => onSelectSection?.('events')}
            />

            <DashboardCardKpi
                label="Booking Conversion"
                value={`${conversionRate.percent}%`}
                sublabel={conversionRate.sublabel}
                icon={TrendingUp}
                accent="default"
                onClick={() => onSelectSection?.('events')}
            />
        </section>
    );
}

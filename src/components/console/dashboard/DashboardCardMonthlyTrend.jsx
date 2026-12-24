import React from 'react';
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    LabelList,
} from 'recharts';

function TrendTooltip({ active, payload, label }) {
    if (!active || !payload?.length) return null;
    return (
        <div className="dashboard-tooltip">
            <div className="dashboard-tooltip-title">{label}</div>
            {payload.map((entry) => (
                <div key={entry.dataKey} className="dashboard-tooltip-row">
                    <span
                        className="dashboard-tooltip-dot"
                        style={{ backgroundColor: entry.color }}
                    />
                    <span>{entry.name}:</span>
                    <strong>{entry.value}</strong>
                </div>
            ))}
        </div>
    );
}

export default function DashboardCardMonthlyTrend({ trendData = [] }) {
    return (
        <div className="dashboard-card">
            <div className="dashboard-card-header">
                <div>
                    <h3 className="dashboard-card-title forum">
                        Monthly <span className="section-heading-accent">Activity Trend</span>
                    </h3>
                    <p className="dashboard-card-subtitle">
                        Inquiries received vs. confirmed bookings (last 6 months)
                    </p>
                </div>
                <div className="dashboard-inline-legend">
                    <span className="dashboard-inline-legend-item">
                        <span className="dashboard-legend-dot" style={{ backgroundColor: '#64748B' }} />
                        Inquiries
                    </span>
                    <span className="dashboard-inline-legend-item">
                        <span className="dashboard-legend-dot" style={{ backgroundColor: '#EAB308' }} />
                        Confirmed
                    </span>
                </div>
            </div>

            <div className="dashboard-bar-wrap">
                <ResponsiveContainer width="100%" height={220}>
                    <BarChart
                        data={trendData}
                        margin={{ top: 20, right: 8, left: -16, bottom: 0 }}
                        barGap={4}
                    >
                        <CartesianGrid strokeDasharray="3 3" stroke="#2c2c2c" vertical={false} />
                        <XAxis
                            dataKey="month"
                            stroke="#9ca3af"
                            fontSize={12}
                            tickLine={false}
                            axisLine={{ stroke: '#333' }}
                        />
                        <YAxis
                            allowDecimals={false}
                            stroke="#9ca3af"
                            fontSize={12}
                            tickLine={false}
                            axisLine={false}
                        />
                        <Tooltip
                            content={<TrendTooltip />}
                            cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }}
                        />
                        <Bar
                            dataKey="inquiries"
                            name="Inquiries"
                            fill="#64748B"
                            radius={[4, 4, 0, 0]}
                            maxBarSize={24}
                        >
                            <LabelList
                                dataKey="inquiries"
                                position="top"
                                offset={6}
                                formatter={(val) => (val > 0 ? val : '')}
                                style={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                            />
                        </Bar>
                        <Bar
                            dataKey="confirmed"
                            name="Confirmed"
                            fill="#EAB308"
                            radius={[4, 4, 0, 0]}
                            maxBarSize={24}
                        >
                            <LabelList
                                dataKey="confirmed"
                                position="top"
                                offset={6}
                                formatter={(val) => (val > 0 ? val : '')}
                                style={{ fill: '#eab308', fontSize: 11, fontWeight: 600 }}
                            />
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}

import React from 'react';
import {
    ResponsiveContainer,
    PieChart,
    Pie,
    Cell,
    Tooltip,
} from 'recharts';

function AttributionTooltip({ active, payload }) {
    if (!active || !payload?.length) return null;
    const item = payload[0].payload;
    return (
        <div className="dashboard-tooltip">
            <div className="dashboard-tooltip-title">{item.name}</div>
            <div className="dashboard-tooltip-row">
                <span>Count:</span>
                <strong>{item.value} ({item.percent}%)</strong>
            </div>
        </div>
    );
}

export default function DashboardCardAttribution({ attributionData = [] }) {
    const totalAttributed = attributionData.reduce((sum, item) => sum + item.value, 0);

    return (
        <div className="dashboard-card">
            <div className="dashboard-card-header">
                <div>
                    <h3 className="dashboard-card-title forum">
                        Lead <span className="section-heading-accent">Attribution</span>
                    </h3>
                    <p className="dashboard-card-subtitle">
                        First-touch client sources & active inquiries
                    </p>
                </div>
                <span className="dashboard-card-pill">
                    {totalAttributed} total
                </span>
            </div>

            {attributionData.length === 0 ? (
                <div className="dashboard-empty-state">
                    No attribution data recorded yet.
                </div>
            ) : (
                <div className="dashboard-donut-layout">
                    <div className="dashboard-donut-wrap">
                        <ResponsiveContainer width="100%" height={220}>
                            <PieChart>
                                <Pie
                                    data={attributionData}
                                    dataKey="value"
                                    nameKey="name"
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={58}
                                    outerRadius={88}
                                    paddingAngle={2}
                                    stroke="#181818"
                                    strokeWidth={2}
                                >
                                    {attributionData.map((entry) => (
                                        <Cell key={entry.name} fill={entry.color} />
                                    ))}
                                </Pie>
                                <Tooltip content={<AttributionTooltip />} />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>

                    <ul className="dashboard-legend">
                        {attributionData.map((item) => (
                            <li key={item.name} className="dashboard-legend-item">
                                <span className="dashboard-legend-left">
                                    <span
                                        className="dashboard-legend-dot"
                                        style={{ backgroundColor: item.color }}
                                    />
                                    <span className="dashboard-legend-label">{item.name}</span>
                                </span>
                                <span className="dashboard-legend-metric">
                                    {item.value}
                                    <span className="dashboard-legend-pct">({item.percent}%)</span>
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}

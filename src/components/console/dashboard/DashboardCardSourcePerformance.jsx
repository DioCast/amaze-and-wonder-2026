import React, { useState } from 'react';
import { BarChart3, ChevronRight, ChevronDown } from 'lucide-react';

export default function DashboardCardSourcePerformance({
    sourcePerformance = {
        rows: [],
        totals: { inquiries: 0, responded: 0, confirmed: 0, conversionRate: 0 },
    },
}) {
    const {
        rows = [],
        totals = { inquiries: 0, responded: 0, confirmed: 0, conversionRate: 0 },
    } = sourcePerformance;

    const [expandedSources, setExpandedSources] = useState(() => new Set());

    const toggleSource = (sourceName) => {
        setExpandedSources((prev) => {
            const next = new Set(prev);
            if (next.has(sourceName)) {
                next.delete(sourceName);
            } else {
                next.add(sourceName);
            }
            return next;
        });
    };

    return (
        <div className="dashboard-card">
            <div className="dashboard-card-header">
                <div>
                    <h3 className="dashboard-card-title forum">
                        Source <span className="section-heading-accent">Performance</span>
                    </h3>
                    <p className="dashboard-card-subtitle">
                        Inquiry volume, response coverage, and confirmed gig conversion
                    </p>
                </div>
                <span className="dashboard-card-pill">
                    {totals.conversionRate}% overall
                </span>
            </div>

            {rows.length === 0 ? (
                <div className="dashboard-empty-state">
                    <BarChart3 className="dashboard-empty-icon" aria-hidden="true" />
                    <span>No eligible inquiries recorded yet.</span>
                </div>
            ) : (
                <div className="dashboard-table-wrap">
                    <table className="dashboard-perf-table">
                        <thead>
                            <tr>
                                <th scope="col">Lead Source</th>
                                <th scope="col" className="is-num">Inquiries</th>
                                <th scope="col" className="is-num">Responded</th>
                                <th scope="col" className="is-num">Confirmed</th>
                                <th scope="col" className="is-num">Conversion</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => {
                                const hasBreakdown =
                                    Array.isArray(row.breakdown) &&
                                    row.breakdown.length > 0;
                                const isExpanded =
                                    hasBreakdown && expandedSources.has(row.source);

                                return (
                                    <React.Fragment key={row.source}>
                                        <tr
                                            className={
                                                hasBreakdown
                                                    ? 'dashboard-perf-row--expandable'
                                                    : undefined
                                            }
                                        >
                                            <td>
                                                {hasBreakdown ? (
                                                    <button
                                                        type="button"
                                                        className="dashboard-source-toggle"
                                                        aria-expanded={isExpanded}
                                                        onClick={() =>
                                                            toggleSource(row.source)
                                                        }
                                                    >
                                                        {isExpanded ? (
                                                            <ChevronDown
                                                                className="dashboard-source-chevron"
                                                                aria-hidden="true"
                                                            />
                                                        ) : (
                                                            <ChevronRight
                                                                className="dashboard-source-chevron"
                                                                aria-hidden="true"
                                                            />
                                                        )}
                                                        <span
                                                            className="dashboard-source-dot"
                                                            style={{
                                                                backgroundColor:
                                                                    row.color,
                                                            }}
                                                            aria-hidden="true"
                                                        />
                                                        <span className="dashboard-source-name">
                                                            {row.source}
                                                        </span>
                                                    </button>
                                                ) : (
                                                    <span className="dashboard-source-cell">
                                                        <span
                                                            className="dashboard-source-chevron-spacer"
                                                            aria-hidden="true"
                                                        />
                                                        <span
                                                            className="dashboard-source-dot"
                                                            style={{
                                                                backgroundColor:
                                                                    row.color,
                                                            }}
                                                            aria-hidden="true"
                                                        />
                                                        <span className="dashboard-source-name">
                                                            {row.source}
                                                        </span>
                                                    </span>
                                                )}
                                            </td>
                                            <td className="is-num">{row.inquiries}</td>
                                            <td className="is-num">{row.responded}</td>
                                            <td className="is-num">{row.confirmed}</td>
                                            <td className="is-num">
                                                <span
                                                    className={`dashboard-conv-value ${row.conversionRate > 0
                                                            ? 'is-positive'
                                                            : ''
                                                        }`.trim()}
                                                >
                                                    {row.conversionRate}%
                                                </span>
                                            </td>
                                        </tr>

                                        {isExpanded &&
                                            row.breakdown.map((sub) => (
                                                <tr
                                                    key={`${row.source}-${sub.label}`}
                                                    className="dashboard-perf-subrow"
                                                >
                                                    <td>
                                                        <span className="dashboard-subsource-label">
                                                            {sub.label}
                                                        </span>
                                                    </td>
                                                    <td className="is-num">
                                                        {sub.inquiries}
                                                    </td>
                                                    <td className="is-num">
                                                        {sub.responded}
                                                    </td>
                                                    <td className="is-num">
                                                        {sub.confirmed}
                                                    </td>
                                                    <td className="is-num">
                                                        <span
                                                            className={`dashboard-conv-value ${sub.conversionRate > 0
                                                                    ? 'is-positive'
                                                                    : ''
                                                                }`.trim()}
                                                        >
                                                            {sub.conversionRate}%
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                    </React.Fragment>
                                );
                            })}
                        </tbody>
                        <tfoot>
                            <tr>
                                <th scope="row">Total</th>
                                <td className="is-num">{totals.inquiries}</td>
                                <td className="is-num">{totals.responded}</td>
                                <td className="is-num">{totals.confirmed}</td>
                                <td className="is-num">
                                    <span className="dashboard-conv-value is-positive">
                                        {totals.conversionRate}%
                                    </span>
                                </td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            )}
        </div>
    );
}

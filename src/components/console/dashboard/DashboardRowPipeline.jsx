import React from 'react';
import { ArrowRight, Layers } from 'lucide-react';

export default function DashboardRowPipeline({
    pipelineData = { totalActiveFunnel: 0, stages: [] },
    onNavigate,
}) {
    const { totalActiveFunnel = 0, stages = [] } = pipelineData;

    return (
        <section className="dashboard-card" aria-label="Pipeline Snapshot">
            <div className="dashboard-card-header">
                <div>
                    <h3 className="dashboard-card-title forum">
                        Pipeline <span className="section-heading-accent">Snapshot</span>
                    </h3>
                    <p className="dashboard-card-subtitle">
                        Active inquiries and bookings by stage, from first touch to confirmed show
                    </p>
                </div>
                <span className="dashboard-card-pill">
                    {totalActiveFunnel} in funnel
                </span>
            </div>

            {totalActiveFunnel === 0 ? (
                <div className="dashboard-empty-state">
                    <Layers className="dashboard-empty-icon" aria-hidden="true" />
                    <span>No active inquiries or upcoming bookings in the pipeline.</span>
                </div>
            ) : (
                <>
                    <div
                        className="dashboard-pipeline-bar"
                        role="img"
                        aria-label="Proportional distribution across pipeline stages"
                    >
                        {stages
                            .filter((stage) => stage.count > 0)
                            .map((stage) => (
                                <span
                                    key={stage.key}
                                    className="dashboard-pipeline-segment"
                                    style={{
                                        width: `${stage.percent}%`,
                                        backgroundColor: stage.color,
                                    }}
                                    title={`${stage.label}: ${stage.count} (${stage.percent}%)`}
                                />
                            ))}
                    </div>

                    <div className="dashboard-pipeline-grid">
                        {stages.map((stage) => (
                            <button
                                key={stage.key}
                                type="button"
                                className="dashboard-pipeline-stage"
                                onClick={() => onNavigate?.(stage.targetSection)}
                            >
                                <div className="dashboard-pipeline-stage-top">
                                    <span className="dashboard-pipeline-stage-label">
                                        <span
                                            className="dashboard-source-dot"
                                            style={{ backgroundColor: stage.color }}
                                            aria-hidden="true"
                                        />
                                        <span>{stage.label}</span>
                                    </span>
                                    <ArrowRight
                                        className="dashboard-pipeline-arrow"
                                        size={14}
                                        aria-hidden="true"
                                    />
                                </div>

                                <div className="dashboard-pipeline-stage-metric">
                                    <span className="dashboard-pipeline-count forum">
                                        {stage.count}
                                    </span>
                                    <span className="dashboard-pipeline-pct">
                                        {stage.percent}%
                                    </span>
                                </div>

                                <span className="dashboard-pipeline-sublabel">
                                    {stage.sublabel}
                                </span>
                            </button>
                        ))}
                    </div>
                </>
            )}
        </section>
    );
}

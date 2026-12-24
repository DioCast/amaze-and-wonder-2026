import React, { useState, useMemo } from 'react';
import {
    ChevronLeft,
    ChevronRight,
    Calendar as CalendarIcon,
    MapPin,
    Clock,
    Globe,
    Lock,
    ArrowRight,
} from 'lucide-react';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function getPacificTodayISO() {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Los_Angeles',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(new Date());

    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;

    return `${year}-${month}-${day}`;
}

function formatAgendaDate(isoDate) {
    if (!isoDate) return 'TBD';
    const [year, month, day] = isoDate.split('-').map(Number);
    const d = new Date(year, month - 1, day);
    return d.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
    });
}

export default function DashboardCardCalendar({
    upcomingShows = [],
    onNavigateToRecord,
    onSelectSection,
}) {
    const todayISO = useMemo(() => getPacificTodayISO(), []);
    const [initialYear, initialMonth] = todayISO.split('-').map(Number);

    const [viewYear, setViewYear] = useState(initialYear);
    const [viewMonth, setViewMonth] = useState(initialMonth - 1); // 0-indexed
    const [selectedDate, setSelectedDate] = useState(null);

    // Map "YYYY-MM-DD" -> count of confirmed shows on that day
    const showsByDate = useMemo(() => {
        const map = new Map();
        upcomingShows.forEach((show) => {
            if (!show.eventDate) return;
            map.set(show.eventDate, (map.get(show.eventDate) || 0) + 1);
        });
        return map;
    }, [upcomingShows]);

    const monthLabel = useMemo(() => {
        return new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
            month: 'long',
            year: 'numeric',
        });
    }, [viewYear, viewMonth]);

    const calendarCells = useMemo(() => {
        const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
        const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
        const cells = [];

        for (let i = 0; i < firstDayOfWeek; i += 1) {
            cells.push(null);
        }

        for (let day = 1; day <= daysInMonth; day += 1) {
            const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            cells.push({
                day,
                iso,
                isToday: iso === todayISO,
                showCount: showsByDate.get(iso) || 0,
            });
        }

        return cells;
    }, [viewYear, viewMonth, todayISO, showsByDate]);

    const handlePrevMonth = () => {
        if (viewMonth === 0) {
            setViewYear((y) => y - 1);
            setViewMonth(11);
        } else {
            setViewMonth((m) => m - 1);
        }
    };

    const handleNextMonth = () => {
        if (viewMonth === 11) {
            setViewYear((y) => y + 1);
            setViewMonth(0);
        } else {
            setViewMonth((m) => m + 1);
        }
    };

    const visibleShows = useMemo(() => {
        if (selectedDate) {
            return upcomingShows.filter((s) => s.eventDate === selectedDate);
        }
        return upcomingShows.slice(0, 2);
    }, [upcomingShows, selectedDate]);

    return (
        <div className="dashboard-card">
            <div className="dashboard-card-header">
                <div>
                    <h3 className="dashboard-card-title forum">
                        Upcoming <span className="section-heading-accent">Events</span>
                    </h3>
                    <p className="dashboard-card-subtitle">
                        Confirmed public & private engagements
                    </p>
                </div>
                <span className="dashboard-card-pill">
                    {upcomingShows.length} scheduled
                </span>
            </div>

            {/* Compact Month Grid */}
            <div className="dashboard-cal-box">
                <div className="dashboard-cal-nav">
                    <button
                        type="button"
                        className="dashboard-cal-nav-btn"
                        onClick={handlePrevMonth}
                        aria-label="Previous month"
                    >
                        <ChevronLeft className="dashboard-meta-icon" aria-hidden="true" />
                    </button>
                    <span className="dashboard-cal-month">{monthLabel}</span>
                    <button
                        type="button"
                        className="dashboard-cal-nav-btn"
                        onClick={handleNextMonth}
                        aria-label="Next month"
                    >
                        <ChevronRight className="dashboard-meta-icon" aria-hidden="true" />
                    </button>
                </div>

                <div className="dashboard-cal-weekdays">
                    {WEEKDAYS.map((day) => (
                        <span key={day} className="dashboard-cal-weekday">
                            {day}
                        </span>
                    ))}
                </div>

                <div className="dashboard-cal-grid">
                    {calendarCells.map((cell, idx) => {
                        if (!cell) {
                            return <span key={`empty-${idx}`} className="dashboard-cal-cell dashboard-cal-cell--empty" />;
                        }

                        const isSelected = selectedDate === cell.iso;
                        const hasShows = cell.showCount > 0;
                        const classes = [
                            'dashboard-cal-cell',
                            cell.isToday ? 'dashboard-cal-cell--today' : '',
                            hasShows ? 'dashboard-cal-cell--has-show' : '',
                            isSelected ? 'dashboard-cal-cell--selected' : '',
                        ]
                            .filter(Boolean)
                            .join(' ');

                        return (
                            <button
                                key={cell.iso}
                                type="button"
                                className={classes}
                                disabled={!hasShows}
                                onClick={() =>
                                    setSelectedDate((prev) =>
                                        prev === cell.iso ? null : cell.iso
                                    )
                                }
                                title={
                                    hasShows
                                        ? `${cell.showCount} confirmed ${cell.showCount === 1 ? 'show' : 'shows'}`
                                        : undefined
                                }
                            >
                                <span>{cell.day}</span>
                                {hasShows && <span className="dashboard-cal-dot" aria-hidden="true" />}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Chronological Agenda */}
            <div className="dashboard-agenda-header">
                <span className="dashboard-agenda-label">
                    {selectedDate
                        ? `Shows on ${formatAgendaDate(selectedDate)}`
                        : 'Next Up'}
                </span>
                {selectedDate && (
                    <button
                        type="button"
                        className="dashboard-agenda-reset"
                        onClick={() => setSelectedDate(null)}
                    >
                        Show all
                    </button>
                )}
            </div>

            {visibleShows.length === 0 ? (
                <div className="dashboard-empty-state">
                    <CalendarIcon className="dashboard-empty-icon" aria-hidden="true" />
                    <span>No confirmed upcoming shows scheduled.</span>
                </div>
            ) : (
                <>
                    <ul className="dashboard-agenda-list">
                        {visibleShows.map((show) => (
                            <li key={show.id}>
                                <button
                                    type="button"
                                    className="dashboard-agenda-item"
                                    onClick={() => onNavigateToRecord?.('events', show.id)}
                                >
                                    <div className="dashboard-agenda-main">
                                        <div className="dashboard-agenda-title-row">
                                            <span className="dashboard-agenda-title">
                                                {show.title}
                                            </span>
                                            <span
                                                className={`dashboard-badge ${show.isPublished
                                                    ? 'dashboard-badge--public'
                                                    : 'dashboard-badge--private'
                                                    }`}
                                            >
                                                {show.isPublished ? (
                                                    <Globe className="dashboard-badge-icon" aria-hidden="true" />
                                                ) : (
                                                    <Lock className="dashboard-badge-icon" aria-hidden="true" />
                                                )}
                                                {show.isPublished ? 'Public' : 'Private'}
                                            </span>
                                        </div>

                                        <div className="dashboard-agenda-meta">
                                            <span>
                                                <CalendarIcon className="dashboard-meta-icon" aria-hidden="true" />
                                                {formatAgendaDate(show.eventDate)}
                                            </span>
                                            {show.eventTime && (
                                                <span>
                                                    <Clock className="dashboard-meta-icon" aria-hidden="true" />
                                                    {show.eventTime}
                                                </span>
                                            )}
                                            <span className="dashboard-agenda-venue">
                                                <MapPin className="dashboard-meta-icon" aria-hidden="true" />
                                                {show.venue}
                                            </span>
                                        </div>
                                    </div>

                                    <ArrowRight className="dashboard-queue-arrow" aria-hidden="true" />
                                </button>
                            </li>
                        ))}
                    </ul>

                    {!selectedDate && upcomingShows.length > visibleShows.length && (
                        <div className="dashboard-card-footer">
                            <button
                                type="button"
                                className="dashboard-footer-link"
                                onClick={() => onSelectSection?.('events')}
                            >
                                View all {upcomingShows.length} upcoming shows
                                <ArrowRight className="dashboard-meta-icon" aria-hidden="true" />
                            </button>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
    ArrowUp,
    Home,
    CalendarDays,
    MessageSquare,
    Users,
    Eye,
    Settings,
    ChevronLeft,
    Menu,
    X,
} from 'lucide-react';
import DashboardOverview from './dashboard/DashboardOverview';
import { auth } from '../../firebaseClient';
import AdminLogin from './auth/AdminLogin';
import SitePreviews from './previews/SitePreviews';
import EventManagement from './events/EventManagement';
import LeadManagement from './leads/LeadManagement';
import ClientManagement from './clients/ClientManagement';
import SettingsManagement from './settings/SettingsManagement';


const WARNING_DELAY_MS = 9 * 60 * 1000; // 9 minutes of inactivity
const LOGOUT_DELAY_MS = 1 * 60 * 1000; // 60-second grace window after warning
const BACK_TO_TOP_THRESHOLD_PX = 300;
const RAIL_COLLAPSED_STORAGE_KEY = 'aw_console_rail_collapsed';
const NAV_ITEMS = [
    { id: 'dashboard', label: 'Overview', icon: Home },
    { id: 'events', label: 'Events', icon: CalendarDays },
    { id: 'leads', label: 'Leads', icon: MessageSquare },
    { id: 'clients', label: 'Clients', icon: Users },
    { id: 'previews', label: 'Site Previews', icon: Eye, dividerBefore: true },
    { id: 'settings', label: 'Settings', icon: Settings },
];

/**
 * Authenticated Event Management Console shell.
 * Owns Firebase Auth gating, inactivity timeout enforcement, top navigation,
 * unified card layout for operational modules, footer, and back-to-top control.
 */
export default function ManagementConsole({ env = 'test' }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [showIdleWarning, setShowIdleWarning] = useState(false);
    const [showBackToTop, setShowBackToTop] = useState(false);
    const [activeSection, setActiveSection] = useState('dashboard');
    // Cross-module deep-link handoff: { section: 'events' | 'leads' | 'clients', recordId: string } | null
    const [pendingTarget, setPendingTarget] = useState(null);
    const [mobileNavOpen, setMobileNavOpen] = useState(false);
    const [mobileNavRendered, setMobileNavRendered] = useState(false);
    const [mobileNavVisible, setMobileNavVisible] = useState(false);

    useEffect(() => {
        if (mobileNavOpen) {
            setMobileNavRendered(true);
            let frame2;
            const frame1 = requestAnimationFrame(() => {
                frame2 = requestAnimationFrame(() => setMobileNavVisible(true));
            });
            return () => {
                cancelAnimationFrame(frame1);
                cancelAnimationFrame(frame2);
            };
        }
        setMobileNavVisible(false);
        const timer = setTimeout(() => setMobileNavRendered(false), 560);
        return () => clearTimeout(timer);
    }, [mobileNavOpen]);


    const [railCollapsed, setRailCollapsed] = useState(() => {
        try {
            return window.localStorage.getItem(RAIL_COLLAPSED_STORAGE_KEY) === 'true';
        } catch {
            return false;
        }
    });

    useEffect(() => {
        try {
            window.localStorage.setItem(RAIL_COLLAPSED_STORAGE_KEY, String(railCollapsed));
        } catch {
            // Ignore storage quota / private mode errors
        }
    }, [railCollapsed]);

    const handleSelectSection = (sectionId) => {
        // Clear any unconsumed deep-link target when manually switching sections
        setPendingTarget(null);
        setActiveSection(sectionId);
        setMobileNavOpen(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    // Switches to the target module and queues a specific recordId to open automatically
    const handleNavigateToRecord = useCallback((sectionId, recordId) => {
        if (!sectionId || !recordId) return;
        setPendingTarget({ section: sectionId, recordId });
        setActiveSection(sectionId);
        setMobileNavOpen(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, []);

    // Called by the destination module once it has located and opened the target record
    const handleClearPendingTarget = useCallback(() => {
        setPendingTarget(null);
    }, []);


    // Store timer IDs in refs so "Stay Logged In" can cancel an active logout
    // countdown immediately without waiting for another DOM activity event.
    const warningTimerRef = useRef(null);
    const logoutTimerRef = useRef(null);
    const idleWarningVisibleRef = useRef(false);

    const clearIdleTimers = useCallback(() => {
        clearTimeout(warningTimerRef.current);
        clearTimeout(logoutTimerRef.current);
    }, []);

    // Signs the current user out and triggers onAuthStateChanged to render AdminLogin
    const handleSignOut = useCallback(async () => {
        try {
            clearIdleTimers();
            idleWarningVisibleRef.current = false;
            setShowIdleWarning(false);
            await signOut(auth);
        } catch (error) {
            console.error('Error signing out: ', error);
        }
    }, [clearIdleTimers]);

    const startIdleTimers = useCallback(() => {
        clearIdleTimers();
        warningTimerRef.current = setTimeout(() => {
            idleWarningVisibleRef.current = true;
            setShowIdleWarning(true);

            logoutTimerRef.current = setTimeout(() => {
                handleSignOut();
            }, LOGOUT_DELAY_MS);
        }, WARNING_DELAY_MS);
    }, [clearIdleTimers, handleSignOut]);

    const handleStayLoggedIn = () => {
        idleWarningVisibleRef.current = false;
        setShowIdleWarning(false);
        startIdleTimers();
    };

    const handleScrollToTop = () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
            setUser(currentUser);
            setLoading(false);
        });
        return () => unsubscribe();
    }, []);

    useEffect(() => {
        if (!user) {
            clearIdleTimers();
            idleWarningVisibleRef.current = false;
            setShowIdleWarning(false);
            return;
        }

        const handleActivity = () => {
            // Require an explicit button click once the warning modal is visible
            if (idleWarningVisibleRef.current) return;
            startIdleTimers();
        };

        const activityEvents = ['mousemove', 'keydown', 'scroll', 'click'];
        activityEvents.forEach((evt) => window.addEventListener(evt, handleActivity));
        startIdleTimers();

        return () => {
            clearIdleTimers();
            activityEvents.forEach((evt) => window.removeEventListener(evt, handleActivity));
        };
    }, [user, clearIdleTimers, startIdleTimers]);

    useEffect(() => {
        const handleScroll = () => {
            setShowBackToTop(window.scrollY > BACK_TO_TOP_THRESHOLD_PX);
        };

        // Passive listener ensures scroll tracking never blocks browser paint frames
        window.addEventListener('scroll', handleScroll, { passive: true });
        handleScroll();

        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    if (loading) {
        return <div className="min-h-screen bg-[#232121]" />;
    }

    return (
        <div className="min-h-screen bg-[#232121] text-white font-sans flex flex-col">
            {/* Idle Warning Modal */}
            {showIdleWarning && (
                <div
                    id="idle-warning-modal"
                    className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm"
                >
                    <div className="bg-[#262626] border border-[#444] rounded-xl p-8 max-w-md w-full text-center shadow-2xl">
                        <h3 className="text-2xl font-bold text-[#EAB308] mb-3">Session Expiring</h3>
                        <p className="text-gray-300 mb-6">
                            You have been idle for 9 minutes. For your security, you will be automatically signed out in 60 seconds.
                        </p>
                        <button
                            onClick={handleStayLoggedIn}
                            className="w-full py-3 bg-[#EAB308] text-black font-bold rounded-md hover:bg-yellow-400 transition-colors"
                        >
                            Stay Logged In
                        </button>
                    </div>
                </div>
            )}

            {/* Dynamic Header */}
            {/* Dynamic Header */}
            <nav className="fixed top-0 w-full z-50 bg-black/95 py-3 border-b border-[#333]">
                <div className="console-nav-inner">
                    <img
                        src="/images/logo.png"
                        alt="Amaze & Wonder"
                        className="console-nav-logo"
                    />

                    <div className="console-nav-content">
                        <span className="console-nav-title forum text-[#EAB308] font-bold">
                            {user ? 'Amaze & Wonder — Management Console' : 'Amaze & Wonder — Admin Login'}
                        </span>

                        {user && (
                            <div className="console-nav-actions">
                                {env === 'test' && (
                                    <span className="console-sandbox-badge">
                                        Sandbox (Test)
                                    </span>
                                )}

                                <button
                                    onClick={handleSignOut}
                                    className="console-signout-btn"
                                >
                                    Sign Out
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setMobileNavOpen((prev) => !prev)}
                                    className="console-mobile-menu-btn"
                                    aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
                                    aria-expanded={mobileNavOpen}
                                >
                                    {mobileNavOpen ? <X size={18} /> : <Menu size={18} />}
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </nav>


            {/* Authenticated Console Modules vs. Admin Login */}
            <main className="flex-1 pt-[110px]">
                {user ? (
                    <>
                        {mobileNavRendered && (
                            <>
                                <div
                                    className={`console-mobile-backdrop ${mobileNavVisible ? 'console-mobile-backdrop--open' : ''}`}
                                    onClick={() => setMobileNavOpen(false)}
                                    aria-hidden="true"
                                />
                                <nav
                                    className={`console-mobile-drawer ${mobileNavVisible ? 'console-mobile-drawer--open' : ''}`}
                                    aria-label="Mobile console navigation"
                                >

                                    {NAV_ITEMS.map((item) => {
                                        const Icon = item.icon;
                                        const isActive = activeSection === item.id;
                                        return (
                                            <React.Fragment key={item.id}>
                                                {item.dividerBefore && (
                                                    <div
                                                        className="console-mobile-drawer-divider"
                                                        aria-hidden="true"
                                                    />
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => handleSelectSection(item.id)}
                                                    aria-current={isActive ? 'page' : undefined}
                                                    className={`console-rail-item ${isActive ? 'console-rail-item--active' : ''}`}
                                                >
                                                    <Icon className="console-rail-icon" />
                                                    <span>{item.label}</span>
                                                </button>
                                            </React.Fragment>
                                        );
                                    })}
                                </nav>
                            </>
                        )}

                        <div
                            className={`console-shell ${railCollapsed ? 'console-shell--collapsed' : ''}`}
                        >
                            {/* Left Navigation Rail (Desktop Sticky Sidebar) */}
                            <aside className="console-rail" aria-label="Console navigation">
                                <nav className="console-rail-list">
                                    {NAV_ITEMS.map((item) => {
                                        const Icon = item.icon;
                                        const isActive = activeSection === item.id;
                                        return (
                                            <React.Fragment key={item.id}>
                                                {item.dividerBefore && (
                                                    <div className="console-rail-divider" aria-hidden="true" />
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => handleSelectSection(item.id)}
                                                    aria-current={isActive ? 'page' : undefined}
                                                    className={`console-rail-item ${isActive ? 'console-rail-item--active' : ''}`}
                                                >
                                                    <Icon className="console-rail-icon" />
                                                    <span className="console-rail-label">{item.label}</span>
                                                    <span className="console-rail-tooltip" role="tooltip">
                                                        {item.label}
                                                    </span>
                                                </button>
                                            </React.Fragment>
                                        );
                                    })}
                                </nav>

                                <button
                                    type="button"
                                    onClick={() => setRailCollapsed((prev) => !prev)}
                                    className="console-rail-toggle"
                                    aria-expanded={!railCollapsed}
                                    aria-label={railCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                                >
                                    <ChevronLeft className="console-rail-icon console-rail-toggle-icon" />
                                    <span className="console-rail-tooltip" role="tooltip">
                                        {railCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                                    </span>
                                </button>

                            </aside>

                            {/* Active Module Stage (div avoids public-site section button rules) */}
                            <div className="console-stage">
                                {activeSection === 'dashboard' && (
                                    <div className="console-section-card">
                                        <DashboardOverview
                                            env={env}
                                            onSelectSection={handleSelectSection}
                                            onNavigateToRecord={handleNavigateToRecord}
                                        />
                                    </div>
                                )}


                                {activeSection === 'events' && (
                                    <div className="console-section-card">
                                        <EventManagement
                                            env={env}
                                            pendingRecordId={
                                                pendingTarget?.section === 'events'
                                                    ? pendingTarget.recordId
                                                    : null
                                            }
                                            onClearPendingTarget={handleClearPendingTarget}
                                            onNavigateToRecord={handleNavigateToRecord}
                                        />
                                    </div>
                                )}

                                {activeSection === 'leads' && (
                                    <div className="console-section-card">
                                        <LeadManagement
                                            env={env}
                                            pendingRecordId={
                                                pendingTarget?.section === 'leads'
                                                    ? pendingTarget.recordId
                                                    : null
                                            }
                                            onClearPendingTarget={handleClearPendingTarget}
                                            onNavigateToRecord={handleNavigateToRecord}
                                        />
                                    </div>
                                )}

                                {activeSection === 'clients' && (
                                    <div className="console-section-card">
                                        <ClientManagement
                                            env={env}
                                            currentUserEmail={user?.email || ''}
                                            pendingRecordId={
                                                pendingTarget?.section === 'clients'
                                                    ? pendingTarget.recordId
                                                    : null
                                            }
                                            onClearPendingTarget={handleClearPendingTarget}
                                            onNavigateToRecord={handleNavigateToRecord}
                                        />
                                    </div>
                                )}


                                {activeSection === 'previews' && (
                                    <div className="console-section-card console-section-card--preview">
                                        <SitePreviews env={env} />
                                    </div>
                                )}

                                {activeSection === 'settings' && (
                                    <div className="console-section-card console-section-card--settings">
                                        <SettingsManagement
                                            env={env}
                                            currentUserEmail={user?.email || ''}
                                        />
                                    </div>
                                )}

                            </div>
                        </div>
                    </>
                ) : (
                    <AdminLogin />
                )}
            </main>

            {/* Console Footer */}
            <footer className="border-t border-[#333] bg-black/40 py-8 px-6 text-center">
                <div className="max-w-7xl mx-auto">
                    <p className="text-sm text-gray-400">
                        © {new Date().getFullYear()} Amaze & Wonder - Magic By Anjo. All rights reserved.
                    </p>
                    <p className="text-xs text-gray-500 mt-2">
                        Developed By DiMarC Digital Solutions
                    </p>
                </div>
            </footer>

            {/* Floating Back-to-Top Button (z-40 keeps it below the navbar, EventManager drawer, and idle modal) */}
            {showBackToTop && (
                <button
                    type="button"
                    onClick={handleScrollToTop}
                    aria-label="Back to top"
                    title="Back to top"
                    className="gold-button fixed bottom-6 right-6 z-40 w-12 h-12 rounded-full shadow-lg"
                >
                    <ArrowUp size={22} />
                </button>
            )}
        </div>
    );
}
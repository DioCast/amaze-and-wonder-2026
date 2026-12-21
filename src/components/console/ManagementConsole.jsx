import React, { useState, useEffect, useRef, useCallback } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { ArrowUp } from 'lucide-react';
import { auth } from '../../firebaseClient';
import AdminLogin from './AdminLogin';
import MainContactForm from '../main/MainContactForm';
import EventManagement from './EventManagement';
import EventsGrid from '../shared/EventsGrid';
import LeadManagement from './LeadManagement';
import ClientManagement from './ClientManagement';
import NotificationSettings from './NotificationSettings';


const WARNING_DELAY_MS = 9 * 60 * 1000; // 9 minutes of inactivity
const LOGOUT_DELAY_MS = 1 * 60 * 1000; // 60-second grace window after warning
const BACK_TO_TOP_THRESHOLD_PX = 300;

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
            <nav className="fixed top-0 w-full z-50 bg-black/95 py-3 border-b border-[#333]">
                <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <img
                            src="/images/logo.png"
                            alt="Amaze & Wonder"
                            className="h-11 sm:h-[60px] w-auto shrink-0"
                        />
                        <span className="forum text-[#EAB308] text-base sm:text-xl font-bold leading-tight">
                            {user ? 'Amaze & Wonder — Event Management Console' : 'Amaze & Wonder — Admin Login'}
                        </span>
                    </div>

                    {user && (
                        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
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

                        </div>
                    )}
                </div>
            </nav>


            {/* Authenticated Console Modules vs. Admin Login */}
            <main className="flex-1 pt-[110px]">
                {user ? (
                    <div className="max-w-7xl mx-auto px-6 pb-16 flex flex-col gap-8">
                        {/* Staged public Contact Form for side-by-side testing before swapping into MainSite */}
                        <div className="console-section-card">
                            <div className="mb-6 pb-3 border-b border-[#333] flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold uppercase tracking-wider text-[#EAB308]">
                                    Staging Preview — Public Website Contact Form
                                </span>
                                <span className="text-xs text-gray-400">
                                    Routes with env: test & intakeChannel: contact_form
                                </span>
                            </div>
                            <MainContactForm env={env} />
                        </div>

                        <div className="console-section-card">
                            <EventManagement env={env} />
                        </div>

                        <div className="console-section-card">
                            <LeadManagement env={env} />
                        </div>

                        <div className="console-section-card">
                            <ClientManagement
                                env={env}
                                currentUserEmail={user?.email || ''}
                            />
                        </div>


                        <div className="console-section-card">
                            <EventsGrid variant="upcoming" env={env} />
                        </div>

                        <div className="console-section-card">
                            <EventsGrid variant="past" env={env} />
                        </div>

                        <div className="console-section-card">
                            <NotificationSettings
                                env={env}
                                currentUserEmail={user?.email || ''}
                            />
                        </div>

                    </div>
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
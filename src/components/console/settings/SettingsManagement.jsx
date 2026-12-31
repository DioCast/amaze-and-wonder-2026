import React, { useState } from 'react';
import SettingsEmailNotifications from './SettingsEmailNotifications';
import SettingsPromoPopup from './SettingsPromoPopup';

const SETTINGS_TABS = [
    { id: 'notifications', label: 'Email Notifications' },
    { id: 'promo', label: 'Promo Popup' },
];

/**
 * Parent container for Management Console configuration modules.
 * Uses a tabbed header so future settings domains (e.g., General, Templates)
 * plug in cleanly without changing ManagementConsole.
 */
export default function SettingsManagement({
    env = 'test',
    currentUserEmail = '',
}) {
    const [activeTab, setActiveTab] = useState('notifications');

    return (
        <div className="settings-management-shell">

            {/* Parent Module Header & Tab Switcher */}
            <div className="section-header section-header--with-actions">
                <div className="section-header-text">
                    <h2 className="forum intake-heading">
                        Settings <span className="section-heading-accent">Management</span>
                    </h2>
                    <p className="section-guide">
                        Configure system-wide preferences, alert recipients, and operational defaults.
                    </p>
                </div>

                <div className="tab-bar" role="tablist" aria-label="Settings sections">
                    {SETTINGS_TABS.map((tab) => {
                        const isActive = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                role="tab"
                                aria-selected={isActive}
                                onClick={() => setActiveTab(tab.id)}
                                className={`tab-btn ${isActive ? 'tab-btn--active' : ''}`}
                            >
                                {tab.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Active Settings Tab */}
            <div className="settings-stage-card">
                {activeTab === 'notifications' && (
                    <SettingsEmailNotifications
                        env={env}
                        currentUserEmail={currentUserEmail}
                    />
                )}
                {activeTab === 'promo' && (
                    <SettingsPromoPopup
                        env={env}
                        currentUserEmail={currentUserEmail}
                    />
                )}
            </div>
        </div>
    );
}

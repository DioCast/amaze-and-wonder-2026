import React, { useState } from 'react';
import EventsGrid from '../../shared/EventsGrid';
import MainContactForm from '../../main/MainContactForm';
import PromoPopupPreview from './PromoPopupPreview';

const PREVIEW_TABS = [
    { id: 'shows', label: 'Shows Grid' },
    { id: 'contact', label: 'Contact Form' },
    { id: 'promo', label: 'Promo Popup' },
];

/**
 * Parent container for public-facing staging previews inside ManagementConsole.
 * Uses a low-profile eyebrow toolbar so public component headings stay dominant.
 */
export default function SitePreviews({ env = 'test' }) {
    const [activeTab, setActiveTab] = useState('shows');

    return (
        <div className="site-previews-shell">
            {/* Low-Profile Staging Toolbar */}
            <div className="preview-toolbar">
                <div className="preview-toolbar-meta">
                    <span className="preview-eyebrow">
                        Staging Preview — Public Website
                    </span>
                    <span className="preview-env-note">
                        Routes with <code>env: {env}</code>
                    </span>
                </div>

                <div className="tab-bar" role="tablist" aria-label="Public site preview modules">
                    {PREVIEW_TABS.map((tab) => {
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

            {/* Active Preview Module */}
            <div className="preview-stage-card">
                {activeTab === 'shows' && <EventsGrid enableTabs env={env} />}
                {activeTab === 'contact' && <MainContactForm env={env} />}
                {activeTab === 'promo' && <PromoPopupPreview env={env} />}
            </div>
        </div>
    );
}

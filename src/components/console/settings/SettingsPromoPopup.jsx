import React, { useEffect, useMemo, useState } from 'react';
import {
    Sparkles,
    Save,
    RotateCcw,
    Rocket,
    CheckCircle2,
    AlertCircle,
    ExternalLink,
    Globe,
    Eye,
    SlidersHorizontal,
} from 'lucide-react';
import PromoPopupPreview from '../previews/PromoPopupPreview';
import {
    DEFAULT_PROMO_CONFIG,
    PROMO_ANIMATIONS,
    PROMO_ANIMATION_SPEEDS,
    PROMO_ANIMATION_SPEED_META,
    isValidPromoImageUrl,
    isValidPromoLinkUrl,
    isPromoExpired,
    isPromoLiveActive,
    subscribeToSettingsPromoPopup,
    savePromoSlot,
    promoteDraftToLive,
} from '../../../services/settingsService';

const ANIMATION_LABELS = {
    fade: 'Fade In',
    'slide-up': 'Slide Up',
    zoom: 'Zoom In',
    spin: 'Spin In',
};

function formatUpdatedAt(timestamp) {
    if (!timestamp || typeof timestamp.toDate !== 'function') return '';
    return timestamp.toDate().toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}

function configsEqual(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
}

export default function SettingsPromoPopup({
    env = 'test',
    currentUserEmail = '',
}) {
    const isTestEnv = env === 'test';
    const activeSlot = isTestEnv ? 'test' : 'draft';

    const [savedSlot, setSavedSlot] = useState({ ...DEFAULT_PROMO_CONFIG });
    const [formState, setFormState] = useState({ ...DEFAULT_PROMO_CONFIG });
    const [liveConfig, setLiveConfig] = useState({ ...DEFAULT_PROMO_CONFIG });
    const [meta, setMeta] = useState({ updatedAt: null, updatedBy: '', exists: false });

    const [viewMode, setViewMode] = useState('edit'); // edit | preview
    const [loading, setLoading] = useState(true);
    const [status, setStatus] = useState('idle'); // idle | saving | promoting | publishing | success | error
    const [statusMsg, setStatusMsg] = useState('');
    const [showPromoteConfirm, setShowPromoteConfirm] = useState(false);

    useEffect(() => {
        const unsubscribe = subscribeToSettingsPromoPopup(
            (data) => {
                const slotData = isTestEnv ? data.test : data.draft;
                setSavedSlot(slotData);
                setFormState(slotData);
                setLiveConfig(data.live);
                setMeta({
                    updatedAt: data.updatedAt,
                    updatedBy: data.updatedBy,
                    exists: data.exists,
                });
                setLoading(false);
            },
            () => {
                setStatus('error');
                setStatusMsg('Unable to load promo popup settings. Check Firestore permissions.');
                setLoading(false);
            },
        );

        return () => unsubscribe();
    }, [isTestEnv]);

    const isDirty = useMemo(
        () => !configsEqual(formState, savedSlot),
        [formState, savedSlot],
    );

    const isBusy = status === 'saving' || status === 'promoting' || status === 'publishing';
    const lastUpdatedLabel = formatUpdatedAt(meta.updatedAt);

    const updateField = (field, value) => {
        setFormState((prev) => ({ ...prev, [field]: value }));
        if (status === 'success' || status === 'error') {
            setStatus('idle');
            setStatusMsg('');
        }
    };

    const handleReset = () => {
        setFormState(savedSlot);
        setStatus('idle');
        setStatusMsg('');
    };

    const handleSave = async (e) => {
        if (e) e.preventDefault();
        setStatus('saving');
        setStatusMsg('');

        if (!isValidPromoImageUrl(formState.imageUrl)) {
            setStatus('error');
            setStatusMsg('Image URL must start with / (local) or https:// (web).');
            return;
        }
        if (!isValidPromoLinkUrl(formState.linkUrl)) {
            setStatus('error');
            setStatusMsg('External Link URL must be a valid http(s) URL.');
            return;
        }

        try {
            const saved = await savePromoSlot(activeSlot, formState, currentUserEmail);
            setSavedSlot(saved);
            setFormState(saved);
            setStatus('success');
            setStatusMsg(
                isTestEnv
                    ? 'Sandbox promo settings saved.'
                    : 'Draft promo settings saved. Promote to Production when ready.',
            );
        } catch (error) {
            setStatus('error');
            setStatusMsg(error.message || 'Failed to save promo popup settings.');
        }
    };

    const handleConfirmPromote = async () => {
        if (isTestEnv) return;
        setShowPromoteConfirm(false);
        setStatus('promoting');
        setStatusMsg('');

        try {
            const promoted = await promoteDraftToLive(
                savedSlot,
                liveConfig.isPublished,
                currentUserEmail,
            );
            setLiveConfig(promoted);
            setStatus('success');
            setStatusMsg(
                promoted.isPublished
                    ? 'Draft promoted to Production and is currently live.'
                    : 'Draft promoted to Production. Toggle "Publish to Live Site" below when ready to go live.',
            );
        } catch (error) {
            setStatus('error');
            setStatusMsg(error.message || 'Failed to promote draft to production.');
        }
    };

    const handleToggleLivePublished = async (nextPublished) => {
        if (isTestEnv) return;
        setStatus('publishing');
        setStatusMsg('');

        try {
            const updated = await savePromoSlot(
                'live',
                { ...liveConfig, isPublished: nextPublished },
                currentUserEmail,
            );
            setLiveConfig(updated);
            setStatus('success');
            setStatusMsg(
                nextPublished
                    ? 'Live promo popup is now published.'
                    : 'Live promo popup has been unpublished.',
            );
        } catch (error) {
            setStatus('error');
            setStatusMsg(error.message || 'Failed to update live publish status.');
        }
    };

    const speedIndex = Math.max(
        0,
        PROMO_ANIMATION_SPEEDS.indexOf(formState.animationSpeed),
    );
    const activeSpeedKey =
        PROMO_ANIMATION_SPEEDS[speedIndex] || DEFAULT_PROMO_CONFIG.animationSpeed;
    const activeSpeedMeta = PROMO_ANIMATION_SPEED_META[activeSpeedKey];

    const liveSpeedLabel =
        PROMO_ANIMATION_SPEED_META[liveConfig.animationSpeed]?.label || 'Normal';
    const liveExpired = isPromoExpired(liveConfig.expiresAt);
    const liveActive = isPromoLiveActive(liveConfig);
    const isPreviewMode = viewMode === 'preview';

    return (
        <div className="promo-settings-stack">
            {/* Primary Editor / Instant Preview Card */}
            <div className="promo-settings-card">
                <div className="promo-card-header">
                    <div>
                        <h3 className="forum promo-card-title">
                            <Sparkles className="promo-card-title-icon" />
                            <span>
                                Promo Popup{' '}
                                <span className="section-heading-accent">
                                    {isTestEnv ? 'Sandbox' : 'Draft'}
                                </span>
                            </span>
                        </h3>
                        <p className="section-guide">
                            {isTestEnv
                                ? 'Configure and preview a flyer popup safely in Sandbox without affecting Production.'
                                : 'Stage a flyer popup in Draft, preview changes instantly, then promote to Production.'}
                        </p>
                    </div>

                    <div className="promo-card-header-meta">
                        <span className="promo-slot-badge">
                            Slot: <code>{activeSlot}</code>
                        </span>
                    </div>
                </div>

                {isTestEnv && (
                    <div className="promo-sandbox-banner">
                        <strong>Sandbox Mode:</strong> Changes save to{' '}
                        <code>promoPopup.test</code> only. Promoting to Production is disabled in
                        beta and available only in <strong>/greenroom</strong>.
                    </div>
                )}

                {loading ? (
                    <p className="promo-loading-text">Loading promo popup settings...</p>
                ) : isPreviewMode ? (
                    <div className="promo-preview-wrap">
                        <PromoPopupPreview
                            env={env}
                            overrideConfig={formState}
                            isUnsaved={isDirty}
                        />

                        {/* Quick Save Bar under Preview */}
                        <div className="promo-preview-footer">
                            <div className="promo-preview-footer-status">
                                {isDirty ? (
                                    <span className="promo-status-unsaved">
                                        Previewing unsaved changes
                                    </span>
                                ) : (
                                    <span>All changes saved</span>
                                )}
                            </div>

                            <div className="promo-action-buttons">
                                <button
                                    type="button"
                                    onClick={() => setViewMode('edit')}
                                    className="btn-console-action promo-action-btn"
                                >
                                    <SlidersHorizontal className="promo-icon-sm" />
                                    <span>Back to Edit</span>
                                </button>

                                {isDirty && (
                                    <button
                                        type="button"
                                        onClick={handleSave}
                                        disabled={isBusy}
                                        className="gold-button promo-save-btn"
                                    >
                                        <Save className="promo-icon-md" />
                                        <span>
                                            {status === 'saving'
                                                ? 'Saving...'
                                                : isTestEnv
                                                    ? 'Save Sandbox'
                                                    : 'Save Draft'}
                                        </span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                ) : (
                    <form onSubmit={handleSave} className="intake-form" noValidate>
                        {/* Flyer Image & External Link */}
                        <div className="intake-row-2col">
                            <div>
                                <label htmlFor="promo-image-url" className="intake-label">
                                    Flyer Image URL <span className="intake-label-required">*</span>
                                </label>
                                <input
                                    id="promo-image-url"
                                    type="text"
                                    value={formState.imageUrl}
                                    onChange={(e) => updateField('imageUrl', e.target.value)}
                                    placeholder="/images/magic101-flyer.png or https://..."
                                    disabled={isBusy}
                                    className="intake-input"
                                />
                            </div>

                            <div>
                                <label htmlFor="promo-link-url" className="intake-label">
                                    External Link URL
                                    <span className="intake-label-optional">(optional)</span>
                                </label>
                                <input
                                    id="promo-link-url"
                                    type="url"
                                    value={formState.linkUrl}
                                    onChange={(e) => updateField('linkUrl', e.target.value)}
                                    placeholder="https://docs.google.com/forms/..."
                                    disabled={isBusy}
                                    className="intake-input"
                                />
                            </div>
                        </div>

                        {/* Tooltip & Expiration */}
                        <div className="intake-row-2col">
                            <div>
                                <label htmlFor="promo-tooltip" className="intake-label">
                                    Hover Tooltip / Alt Text
                                    <span className="intake-label-optional">(optional)</span>
                                </label>
                                <input
                                    id="promo-tooltip"
                                    type="text"
                                    value={formState.tooltipText}
                                    onChange={(e) => updateField('tooltipText', e.target.value)}
                                    placeholder="Click to enroll in Magic 101"
                                    disabled={isBusy}
                                    className="intake-input"
                                />
                            </div>

                            <div>
                                <label htmlFor="promo-expires" className="intake-label">
                                    Expiration Date
                                    <span className="intake-label-optional">(optional, auto-hides after date)</span>
                                </label>
                                <input
                                    id="promo-expires"
                                    type="date"
                                    value={formState.expiresAt}
                                    onChange={(e) => updateField('expiresAt', e.target.value)}
                                    disabled={isBusy}
                                    className="intake-input"
                                />
                            </div>
                        </div>

                        {/* Sizing, Delay, Animation & Speed (4 Columns) */}
                        <div className="promo-row-4col">
                            <div>
                                <label htmlFor="promo-size" className="intake-label">
                                    Popup Size ({formState.sizePercent}%)
                                </label>
                                <div className="promo-slider-slot">
                                    <input
                                        id="promo-size"
                                        type="range"
                                        min="30"
                                        max="100"
                                        step="5"
                                        value={formState.sizePercent}
                                        onChange={(e) =>
                                            updateField('sizePercent', Number(e.target.value))
                                        }
                                        disabled={isBusy}
                                        className="promo-range-slider"
                                    />
                                </div>
                            </div>

                            <div>
                                <label htmlFor="promo-delay" className="intake-label">
                                    Open Delay (sec)
                                </label>
                                <input
                                    id="promo-delay"
                                    type="number"
                                    min="0"
                                    max="30"
                                    value={formState.delaySeconds}
                                    onChange={(e) =>
                                        updateField('delaySeconds', Number(e.target.value))
                                    }
                                    disabled={isBusy}
                                    className="intake-input"
                                />
                            </div>

                            <div>
                                <label htmlFor="promo-animation" className="intake-label">
                                    Entrance Animation
                                </label>
                                <select
                                    id="promo-animation"
                                    value={formState.animation}
                                    onChange={(e) => updateField('animation', e.target.value)}
                                    disabled={isBusy}
                                    className="intake-select"
                                >
                                    {PROMO_ANIMATIONS.map((anim) => (
                                        <option key={anim} value={anim}>
                                            {ANIMATION_LABELS[anim] || anim}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label htmlFor="promo-anim-speed" className="intake-label">
                                    Animation Speed ({activeSpeedMeta.duration})
                                </label>
                                <div className="promo-slider-slot">
                                    <input
                                        id="promo-anim-speed"
                                        type="range"
                                        min="0"
                                        max={PROMO_ANIMATION_SPEEDS.length - 1}
                                        step="1"
                                        value={speedIndex}
                                        aria-valuetext={`${activeSpeedMeta.label} (${activeSpeedMeta.duration})`}
                                        onChange={(e) =>
                                            updateField(
                                                'animationSpeed',
                                                PROMO_ANIMATION_SPEEDS[Number(e.target.value)],
                                            )
                                        }
                                        disabled={isBusy}
                                        className="promo-range-slider"
                                    />
                                    <div className="promo-speed-stops">
                                        {PROMO_ANIMATION_SPEEDS.map((speedKey) => {
                                            const isActive = speedKey === activeSpeedKey;
                                            return (
                                                <button
                                                    key={speedKey}
                                                    type="button"
                                                    disabled={isBusy}
                                                    onClick={() =>
                                                        updateField('animationSpeed', speedKey)
                                                    }
                                                    className={`promo-speed-stop ${isActive ? 'promo-speed-stop--active' : ''
                                                        }`}
                                                >
                                                    {PROMO_ANIMATION_SPEED_META[speedKey].label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Behavior Toggles & Auto-Close Duration (4 Columns) */}
                        <div className="promo-row-4col promo-row-4col--stretch">
                            <label className="intake-checkbox-row promo-checkbox-card">
                                <input
                                    type="checkbox"
                                    checked={formState.isPreview}
                                    onChange={(e) => updateField('isPreview', e.target.checked)}
                                    disabled={isBusy}
                                    className="intake-checkbox"
                                />
                                <div>
                                    <span className="promo-checkbox-title">
                                        Enable in Site Previews
                                    </span>
                                    <span className="promo-checkbox-desc">
                                        Test this flyer inside the Site Previews tab.
                                    </span>
                                </div>
                            </label>

                            <label className="intake-checkbox-row promo-checkbox-card">
                                <input
                                    type="checkbox"
                                    checked={formState.allowBackdropClose}
                                    onChange={(e) =>
                                        updateField('allowBackdropClose', e.target.checked)
                                    }
                                    disabled={isBusy}
                                    className="intake-checkbox"
                                />
                                <div>
                                    <span className="promo-checkbox-title">
                                        Click Outside to Close
                                    </span>
                                    <span className="promo-checkbox-desc">
                                        Dismiss by clicking the backdrop or pressing Esc.
                                    </span>
                                </div>
                            </label>

                            <label className="intake-checkbox-row promo-checkbox-card">
                                <input
                                    type="checkbox"
                                    checked={formState.autoClose}
                                    onChange={(e) => updateField('autoClose', e.target.checked)}
                                    disabled={isBusy}
                                    className="intake-checkbox"
                                />
                                <div>
                                    <span className="promo-checkbox-title">
                                        Auto-Close Timer
                                    </span>
                                    <span className="promo-checkbox-desc">
                                        Auto-dismiss when the countdown hits zero.
                                    </span>
                                </div>
                            </label>

                            <div
                                className={`promo-duration-field ${!formState.autoClose ? 'promo-duration-field--disabled' : ''
                                    }`}
                            >
                                <label htmlFor="promo-autoclose-sec" className="intake-label">
                                    Auto-Close Duration (sec)
                                </label>
                                <input
                                    id="promo-autoclose-sec"
                                    type="number"
                                    min="2"
                                    max="120"
                                    value={formState.autoCloseSeconds}
                                    onChange={(e) =>
                                        updateField('autoCloseSeconds', Number(e.target.value))
                                    }
                                    disabled={isBusy || !formState.autoClose}
                                    className="intake-input"
                                />
                            </div>
                        </div>


                        {/* Action Bar: Promote isolated on left; status stacked over buttons on right */}
                        <div className="promo-action-bar">
                            <div className="promo-action-left">
                                {!isTestEnv && (
                                    <button
                                        type="button"
                                        onClick={() => setShowPromoteConfirm(true)}
                                        disabled={isBusy || isDirty || !savedSlot.imageUrl}
                                        title={
                                            isDirty
                                                ? 'Save your Draft changes before promoting to Production.'
                                                : !savedSlot.imageUrl
                                                    ? 'Save a Draft with a flyer image before promoting.'
                                                    : 'Copy saved Draft into Production without changing the Publish toggle.'
                                        }
                                        className="btn-console-action promo-action-btn"
                                    >
                                        <Rocket className="promo-icon-sm" />
                                        <span>Promote Draft to Live</span>
                                    </button>
                                )}
                            </div>

                            <div className="promo-action-right">
                                <div className="promo-action-status">
                                    {isDirty ? (
                                        <span className="promo-status-unsaved">Unsaved changes</span>
                                    ) : lastUpdatedLabel ? (
                                        <span>
                                            Last saved {lastUpdatedLabel}
                                            {meta.updatedBy ? ` by ${meta.updatedBy}` : ''}
                                        </span>
                                    ) : (
                                        <span>Not yet saved to Firestore</span>
                                    )}
                                </div>

                                <div className="promo-action-buttons">
                                    {isDirty && (
                                        <button
                                            type="button"
                                            onClick={handleReset}
                                            disabled={isBusy}
                                            className="btn-console-action promo-action-btn"
                                        >
                                            <RotateCcw className="promo-icon-sm" />
                                            <span>Reset</span>
                                        </button>
                                    )}

                                    <button
                                        type="button"
                                        onClick={() => setViewMode('preview')}
                                        disabled={isBusy}
                                        className="btn-console-action promo-action-btn"
                                    >
                                        <Eye className="promo-icon-sm" />
                                        <span>Instant Preview</span>
                                    </button>

                                    <button
                                        type="submit"
                                        disabled={isBusy || !isDirty}
                                        className="gold-button promo-save-btn"
                                    >
                                        <Save className="promo-icon-md" />
                                        <span>
                                            {status === 'saving'
                                                ? 'Saving...'
                                                : isTestEnv
                                                    ? 'Save Sandbox'
                                                    : 'Save Draft'}
                                        </span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </form>
                )}

                {/* Feedback Banners */}
                {status === 'success' && (
                    <div className="intake-alert intake-alert--success" role="status">
                        <CheckCircle2 className="lead-alert-icon" />
                        <span>{statusMsg}</span>
                    </div>
                )}

                {status === 'error' && (
                    <div className="intake-alert intake-alert--error" role="status">
                        <AlertCircle className="lead-alert-icon" />
                        <span>{statusMsg}</span>
                    </div>
                )}
            </div>

            {/* Live Production Control Card (greenroom only) */}
            {!isTestEnv && !loading && (
                <div className="promo-settings-card">
                    <div className="promo-card-header">
                        <div>
                            <h3 className="forum promo-card-title">
                                <Globe className="promo-card-title-icon" />
                                <span>
                                    Production <span className="section-heading-accent">Status</span>
                                </span>
                            </h3>
                            <p className="section-guide">
                                Controls what public visitors currently see on the main website.
                            </p>
                        </div>

                        <span
                            className={`status-pill ${liveActive
                                ? 'status-pill--published'
                                : liveConfig.isPublished && liveExpired
                                    ? 'status-pill--ticket-sold-out'
                                    : 'status-pill--ticket-not-yet'
                                }`}
                        >
                            {liveActive
                                ? 'Live on Site'
                                : liveConfig.isPublished && liveExpired
                                    ? 'Expired (Hidden)'
                                    : 'Unpublished'}
                        </span>
                    </div>

                    <div className="promo-prod-grid">
                        <div className="promo-prod-summary">
                            <div>
                                <span className="promo-prod-label">Flyer: </span>
                                <span className="promo-prod-mono">
                                    {liveConfig.imageUrl || 'None promoted yet'}
                                </span>
                            </div>
                            {liveConfig.linkUrl && (
                                <div className="promo-prod-link-row">
                                    <span className="promo-prod-label">Link: </span>
                                    <a
                                        href={liveConfig.linkUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="promo-prod-link"
                                    >
                                        <span className="promo-prod-link-text">
                                            {liveConfig.linkUrl}
                                        </span>
                                        <ExternalLink className="promo-icon-xs" />
                                    </a>
                                </div>
                            )}
                            <div>
                                <span className="promo-prod-label">Behavior: </span>
                                <span>
                                    {liveConfig.sizePercent}% size ·{' '}
                                    {ANIMATION_LABELS[liveConfig.animation]} ({liveSpeedLabel}) ·{' '}
                                    {liveConfig.delaySeconds}s delay
                                    {liveConfig.autoClose
                                        ? ` · Auto-close ${liveConfig.autoCloseSeconds}s`
                                        : ''}
                                </span>
                            </div>
                            <div>
                                <span className="promo-prod-label">Expires: </span>
                                <span>{liveConfig.expiresAt || 'No expiration date'}</span>
                            </div>
                        </div>

                        <label className="intake-checkbox-row">
                            <input
                                type="checkbox"
                                checked={Boolean(liveConfig.isPublished)}
                                onChange={(e) => handleToggleLivePublished(e.target.checked)}
                                disabled={isBusy || !liveConfig.imageUrl}
                                className="intake-checkbox"
                            />
                            <div>
                                <span className="promo-checkbox-title">
                                    Publish to Live Site
                                </span>
                                <span className="promo-checkbox-desc">
                                    {liveConfig.imageUrl
                                        ? 'Uncheck at any time to immediately turn off the live popup.'
                                        : 'Promote a draft with a flyer image before publishing.'}
                                </span>
                            </div>
                        </label>
                    </div>
                </div>
            )}

            {/* Promote Confirmation Modal */}
            {showPromoteConfirm && (
                <div
                    className="console-modal-backdrop"
                    onClick={() => setShowPromoteConfirm(false)}
                >
                    <div
                        className="console-modal-card"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="promote-modal-title"
                    >
                        <h4 id="promote-modal-title" className="console-modal-title">
                            Promote Draft to Production?
                        </h4>
                        <p className="console-modal-body">
                            This will copy your saved Draft flyer, link, sizing, animation, and
                            expiration settings into Production. Your current{' '}
                            <strong>Publish to Live Site</strong> toggle will remain{' '}
                            <strong>{liveConfig.isPublished ? 'ON' : 'OFF'}</strong>.
                        </p>
                        <div className="console-modal-actions">
                            <button
                                type="button"
                                onClick={() => setShowPromoteConfirm(false)}
                                className="btn-console-action console-modal-btn"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmPromote}
                                className="gold-button console-modal-btn"
                            >
                                Confirm Promote
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

import React, { useEffect, useRef, useState } from 'react';
import { Play, Clock, EyeOff, ImageOff, RotateCcw } from 'lucide-react';
import PromoPopup from '../../shared/PromoPopup';
import {
    DEFAULT_PROMO_CONFIG,
    PROMO_ANIMATION_SPEED_META,
    isPromoExpired,
    subscribeToSettingsPromoPopup,
} from '../../../services/settingsService';

const ANIMATION_LABELS = {
    fade: 'Fade In',
    'slide-up': 'Slide Up',
    zoom: 'Zoom In',
    spin: 'Spin In',
};

export default function PromoPopupPreview({
    env = 'test',
    overrideConfig = null,
    isUnsaved = false,
}) {
    const isTestEnv = env === 'test';
    const activeSlot = isTestEnv ? 'test' : 'draft';
    const isOverrideMode = Boolean(overrideConfig);

    const [firestoreConfig, setFirestoreConfig] = useState({ ...DEFAULT_PROMO_CONFIG });
    const [loading, setLoading] = useState(!isOverrideMode);
    const [isOpen, setIsOpen] = useState(false);
    const [playKey, setPlayKey] = useState(0);
    const [waitingDelay, setWaitingDelay] = useState(false);

    const delayTimerRef = useRef(null);

    // Only subscribe to Firestore when not using an in-memory overrideConfig
    useEffect(() => {
        if (isOverrideMode) {
            setLoading(false);
            return undefined;
        }

        const unsubscribe = subscribeToSettingsPromoPopup(
            (data) => {
                const slotData = isTestEnv ? data.test : data.draft;
                setFirestoreConfig(slotData);
                setLoading(false);
            },
            () => {
                setLoading(false);
            },
        );

        return () => unsubscribe();
    }, [isTestEnv, isOverrideMode]);

    const config = isOverrideMode ? overrideConfig : firestoreConfig;
    const canAutoOpen = isOverrideMode
        ? Boolean((config.imageUrl || '').trim())
        : Boolean(config.isPreview && (config.imageUrl || '').trim());

    // Auto-open once when preview is ready and a flyer is configured
    useEffect(() => {
        if (!loading && canAutoOpen) {
            setPlayKey((k) => k + 1);
            setIsOpen(true);
        } else {
            setIsOpen(false);
        }
    }, [loading, canAutoOpen, config.imageUrl]);

    // Clean up any pending delay timer on unmount
    useEffect(() => {
        return () => {
            if (delayTimerRef.current) clearTimeout(delayTimerRef.current);
        };
    }, []);

    const clearPendingDelay = () => {
        if (delayTimerRef.current) {
            clearTimeout(delayTimerRef.current);
            delayTimerRef.current = null;
        }
        setWaitingDelay(false);
    };

    const handlePlayNow = () => {
        clearPendingDelay();
        setIsOpen(false);
        requestAnimationFrame(() => {
            setPlayKey((k) => k + 1);
            setIsOpen(true);
        });
    };

    const handlePlayWithDelay = () => {
        clearPendingDelay();
        setIsOpen(false);
        const ms = Math.max(0, Number(config.delaySeconds) || 0) * 1000;

        if (ms === 0) {
            handlePlayNow();
            return;
        }

        setWaitingDelay(true);
        delayTimerRef.current = setTimeout(() => {
            delayTimerRef.current = null;
            setWaitingDelay(false);
            setPlayKey((k) => k + 1);
            setIsOpen(true);
        }, ms);
    };

    const hasImage = Boolean((config.imageUrl || '').trim());
    const expired = isPromoExpired(config.expiresAt);
    const speedLabel =
        PROMO_ANIMATION_SPEED_META[config.animationSpeed]?.label || 'Normal';

    const headerBlock = !isOverrideMode && (
        <div className="promo-preview-header">
            <h2 className="forum promo-preview-title">
                Promo <span className="section-heading-accent">Popup</span>
            </h2>
            <p className="section-guide">
                Live preview of the promotional flyer popup inside the website stage.
            </p>
        </div>
    );

    if (loading) {
        return (
            <div className="promo-preview-shell">
                {headerBlock}
                <p className="promo-preview-loading">Loading promo preview...</p>
            </div>
        );
    }

    // Only enforce the "Enable in Site Previews" gate in the standalone SitePreviews tab
    if (!isOverrideMode && !config.isPreview) {
        return (
            <div className="promo-preview-shell">
                {headerBlock}
                <div className="promo-preview-empty">
                    <EyeOff className="promo-preview-empty-icon" />
                    <h3 className="forum promo-preview-empty-title">
                        Promo Preview Disabled
                    </h3>
                    <p className="promo-preview-empty-desc">
                        Enable <strong>Enable in Site Previews</strong> under{' '}
                        <strong>Settings Management → Promo Popup</strong> (slot:{' '}
                        <code className="promo-preview-empty-code--accent">{activeSlot}</code>) to
                        test the flyer here.
                    </p>
                </div>
            </div>
        );
    }

    if (!hasImage) {
        return (
            <div className="promo-preview-shell">
                {headerBlock}
                <div className="promo-preview-empty">
                    <ImageOff className="promo-preview-empty-icon" />
                    <h3 className="forum promo-preview-empty-title">
                        No Flyer Image Configured
                    </h3>
                    <p className="promo-preview-empty-desc">
                        Add a local path (e.g.,{' '}
                        <code className="promo-preview-empty-code">/images/flyer.png</code>) or
                        external image URL to preview the popup.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="promo-preview-shell">
            {headerBlock}

            {/* Preview Controls Bar: actions left, slot metadata right */}
            <div className="promo-preview-bar">
                <div className="promo-preview-actions">
                    <button
                        type="button"
                        onClick={handlePlayNow}
                        className="btn-console-action promo-preview-btn"
                    >
                        {isOpen ? (
                            <RotateCcw className="promo-icon-sm" />
                        ) : (
                            <Play className="promo-icon-sm" />
                        )}
                        <span>{isOpen ? 'Replay Animation' : 'Play Animation'}</span>
                    </button>

                    {config.delaySeconds > 0 && (
                        <button
                            type="button"
                            onClick={handlePlayWithDelay}
                            disabled={waitingDelay}
                            className="btn-console-action promo-preview-btn"
                        >
                            <Clock className="promo-icon-sm" />
                            <span>
                                {waitingDelay
                                    ? `Waiting ${config.delaySeconds}s...`
                                    : `Test ${config.delaySeconds}s Delay`}
                            </span>
                        </button>
                    )}
                </div>

                <div className="promo-preview-meta">
                    <span className="promo-slot-badge">
                        Slot: <code>{activeSlot}</code>
                    </span>
                    {isOverrideMode && isUnsaved && (
                        <span className="promo-unsaved-badge">Unsaved Preview</span>
                    )}
                    <span>
                        {config.sizePercent}% size ·{' '}
                        {ANIMATION_LABELS[config.animation] || config.animation} ({speedLabel})
                        {config.autoClose ? ` · Auto-close ${config.autoCloseSeconds}s` : ''}
                        {config.allowBackdropClose ? ' · Click-out ON' : ' · Click-out OFF'}
                    </span>
                    {expired && (
                        <span className="status-pill status-pill--ticket-sold-out">
                            Expired ({config.expiresAt})
                        </span>
                    )}
                </div>
            </div>

            {/* Contained Mock Site Stage */}
            <div className="promo-preview-stage">
                {!isOpen && (
                    <div className="promo-preview-hint-pill" aria-live="polite">
                        {waitingDelay
                            ? `Simulating ${config.delaySeconds}s entrance delay...`
                            : 'Click "Play Animation" above to trigger the promo popup.'}
                    </div>
                )}

                <PromoPopup
                    key={playKey}
                    config={config}
                    isOpen={isOpen}
                    onClose={() => setIsOpen(false)}
                    contained
                />
            </div>
        </div>
    );
}

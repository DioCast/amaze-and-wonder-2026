import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
    DEFAULT_PROMO_CONFIG,
    PROMO_ANIMATIONS,
    PROMO_ANIMATION_SPEEDS,
    PROMO_ANIMATION_SPEED_META,
} from '../../services/settingsService';

/**
 * Shared Promo Popup modal used by both MainSite (full-viewport) and
 * SitePreviews (contained inside a relative preview stage).
 */
export default function PromoPopup({
    config = DEFAULT_PROMO_CONFIG,
    isOpen = false,
    onClose,
    contained = false,
}) {
    const merged = { ...DEFAULT_PROMO_CONFIG, ...(config || {}) };
    const {
        imageUrl,
        linkUrl,
        tooltipText,
        sizePercent,
        animation,
        animationSpeed,
        autoClose,
        autoCloseSeconds,
        allowBackdropClose,
    } = merged;

    const [secondsLeft, setSecondsLeft] = useState(autoCloseSeconds);

    // Reset & run auto-close countdown whenever the popup opens
    useEffect(() => {
        if (!isOpen || !autoClose) return undefined;

        const totalSeconds = Math.max(1, Number(autoCloseSeconds) || 10);
        setSecondsLeft(totalSeconds);

        const interval = setInterval(() => {
            setSecondsLeft((prev) => {
                if (prev <= 1) {
                    clearInterval(interval);
                    if (typeof onClose === 'function') onClose();
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(interval);
    }, [isOpen, autoClose, autoCloseSeconds, onClose]);

    // Allow Escape key to close when backdrop close is enabled (full-page mode only)
    useEffect(() => {
        if (!isOpen || contained || !allowBackdropClose) return undefined;

        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && typeof onClose === 'function') {
                onClose();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, contained, allowBackdropClose, onClose]);

    if (!isOpen || !(imageUrl || '').trim()) return null;

    const safeAnim = PROMO_ANIMATIONS.includes(animation) ? animation : 'fade';
    const safeSpeed = PROMO_ANIMATION_SPEEDS.includes(animationSpeed)
        ? animationSpeed
        : DEFAULT_PROMO_CONFIG.animationSpeed;
    const animDuration = PROMO_ANIMATION_SPEED_META[safeSpeed].duration;

    const clampedSize = Math.min(100, Math.max(30, Number(sizePercent) || 80));
    const trimmedLink = (linkUrl || '').trim();
    const accessibleLabel = (tooltipText || '').trim() || 'Promotional announcement';

    const handleBackdropClick = () => {
        if (allowBackdropClose && typeof onClose === 'function') {
            onClose();
        }
    };

    const flyerImg = (
        <img
            src={imageUrl.trim()}
            alt={accessibleLabel}
            title={(tooltipText || '').trim() || undefined}
            className="promo-flyer-img"
        />
    );

    return (
        <div
            className={`promo-backdrop ${contained ? 'promo-backdrop--contained' : ''} ${allowBackdropClose ? 'promo-backdrop--clickable' : ''
                }`}
            onClick={handleBackdropClick}
            role="dialog"
            aria-modal={!contained}
            aria-label={accessibleLabel}
        >
            <div
                className={`promo-modal promo-anim--${safeAnim}`}
                style={{
                    '--promo-size': `${clampedSize}%`,
                    '--promo-anim-duration': animDuration,
                }}
                onClick={(e) => e.stopPropagation()}
            >
                {autoClose && (
                    <span className="promo-countdown-pill" aria-live="polite">
                        Closing in {secondsLeft}s
                    </span>
                )}

                <button
                    type="button"
                    onClick={onClose}
                    className="promo-close-btn"
                    aria-label="Close promotional popup"
                    title="Close"
                >
                    <X size={20} />
                </button>

                {trimmedLink ? (
                    <a
                        href={trimmedLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="promo-flyer-link"
                        title={(tooltipText || '').trim() || 'Open promotional link'}
                        aria-label={accessibleLabel}
                    >
                        {flyerImg}
                    </a>
                ) : (
                    flyerImg
                )}
            </div>
        </div>
    );
}

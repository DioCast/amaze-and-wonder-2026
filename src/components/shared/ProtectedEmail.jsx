import React, { useState, useRef, useEffect } from 'react';
import { Eye, Copy, Check } from 'lucide-react';

// Stored as reversed fragments without an "@" symbol so static bundle scrapers
// and headless DOM crawlers cannot harvest a plaintext address on page load.
const ENCODED_USER = 'ojnAyBcigaM';
const ENCODED_DOMAIN = 'moc.liamg';

const reverseString = (value) => value.split('').reverse().join('');

/**
 * Reusable click-to-reveal email component for Amaze & Wonder.
 * Assembles the email address only on deliberate user interaction, then
 * renders a clickable mailto link paired with a one-click copy button.
 *
 * @param {'md' | 'lg'} [size='md'] - Text scale ('lg' for Contact section, 'md' for Footer).
 * @param {string} [revealLabel='Reveal Email Address'] - Prompt text shown before clicking.
 */
export default function ProtectedEmail({
    size = 'md',
    revealLabel = 'Reveal Email Address',
}) {
    const [revealedEmail, setRevealedEmail] = useState('');
    const [copied, setCopied] = useState(false);

    // Track the feedback reset timer so it can be cleared cleanly on unmount
    const copyTimerRef = useRef(null);

    useEffect(() => {
        return () => clearTimeout(copyTimerRef.current);
    }, []);

    const handleReveal = () => {
        const assembled = `${reverseString(ENCODED_USER)}@${reverseString(ENCODED_DOMAIN)}`;
        setRevealedEmail(assembled);
    };

    const handleCopy = async () => {
        if (!revealedEmail || !navigator?.clipboard?.writeText) return;

        try {
            await navigator.clipboard.writeText(revealedEmail);
            setCopied(true);
            clearTimeout(copyTimerRef.current);
            copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
        } catch (error) {
            console.error('Failed to copy email address:', error);
        }
    };

    const textSizeClass = size === 'lg' ? 'text-lg' : 'text-base';

    if (!revealedEmail) {
        return (
            <button
                type="button"
                onClick={handleReveal}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#1a1a1a] border border-[#444] text-gray-200 hover:border-[#EAB308] hover:text-[#EAB308] transition-colors cursor-pointer ${size === 'lg' ? 'text-sm font-medium' : 'text-xs font-medium'
                    }`}
            >
                <Eye size={15} className="text-[#EAB308] shrink-0" />
                <span>{revealLabel}</span>
            </button>
        );
    }

    return (
        <div className="inline-flex flex-wrap items-center gap-2">
            <a
                href={`mailto:${revealedEmail.toLowerCase()}`}
                className={`${textSizeClass} text-white hover:text-[#EAB308] transition-colors no-underline`}
            >
                {revealedEmail}
            </a>

            <button
                type="button"
                onClick={handleCopy}
                aria-label={copied ? 'Email address copied' : 'Copy email address'}
                title={copied ? 'Copied!' : 'Copy email address'}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1a1a1a] border border-[#444] text-xs text-gray-300 hover:border-[#EAB308] hover:text-[#EAB308] transition-colors cursor-pointer"
            >
                {copied ? (
                    <>
                        <Check size={13} className="text-[#34d399]" />
                        <span className="text-[#34d399]">Copied</span>
                    </>
                ) : (
                    <>
                        <Copy size={13} />
                        <span>Copy</span>
                    </>
                )}
            </button>
        </div>
    );
}
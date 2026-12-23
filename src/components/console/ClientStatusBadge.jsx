import React from 'react';
import { CheckCircle2, AlertTriangle } from 'lucide-react';

/**
 * Minimal inline icon badge for VIP and Do Not Book client statuses.
 * Renders nothing for 'Active' or unrecognized statuses.
 */
export default function ClientStatusBadge({ status }) {
    if (status === 'VIP') {
        return (
            <span
                className="client-status-icon-badge client-status-icon-badge--vip"
                title="VIP Client"
                aria-label="VIP Client"
            >
                <CheckCircle2 className="client-status-icon-svg" aria-hidden="true" />
            </span>
        );
    }

    if (status === 'Do Not Book') {
        return (
            <span
                className="client-status-icon-badge client-status-icon-badge--dnb"
                title="Do Not Book"
                aria-label="Do Not Book"
            >
                <AlertTriangle className="client-status-icon-svg" aria-hidden="true" />
            </span>
        );
    }

    return null;
}

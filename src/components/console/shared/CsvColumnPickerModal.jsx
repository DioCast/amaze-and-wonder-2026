import React, { useEffect, useMemo, useState } from "react";

/**
 * Reusable export-time CSV column picker modal for Management Console pipelines.
 * Expects columnMeta items shaped like:
 *   { key: string, label: string, group?: string, defaultEnabled?: boolean }
 *
 * Uses global CSS classes (.console-modal-* and .csv-picker-*) from global.css.
 */
export default function CsvColumnPickerModal({
    isOpen,
    title = "Export CSV",
    subtitle = "Choose which columns to include in your download.",
    columnMeta = [],
    storageKey = "",
    defaultIncludeBom = true,
    onClose,
    onConfirm,
}) {
    // Build the canonical default selection once from columnMeta
    const defaultKeys = useMemo(() => {
        const enabled = columnMeta
            .filter((col) => col.defaultEnabled !== false)
            .map((col) => col.key);
        return enabled.length > 0 ? enabled : columnMeta.map((col) => col.key);
    }, [columnMeta]);

    const allKeys = useMemo(() => columnMeta.map((col) => col.key), [columnMeta]);

    const [selectedKeys, setSelectedKeys] = useState(defaultKeys);
    const [includeBom, setIncludeBom] = useState(defaultIncludeBom);
    const [error, setError] = useState("");

    // Hydrate saved column selection whenever the modal opens
    useEffect(() => {
        if (!isOpen) return;
        setError("");
        setIncludeBom(defaultIncludeBom);

        if (!storageKey) {
            setSelectedKeys(defaultKeys);
            return;
        }

        try {
            const raw = window.localStorage.getItem(storageKey);
            if (!raw) {
                setSelectedKeys(defaultKeys);
                return;
            }
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
                // Filter against current columnMeta so stale/renamed keys are ignored
                const allowed = new Set(allKeys);
                const valid = parsed.filter((key) => allowed.has(key));
                setSelectedKeys(valid.length > 0 ? valid : defaultKeys);
                return;
            }
        } catch {
            // Ignore malformed localStorage entries and fall back to defaults
        }

        setSelectedKeys(defaultKeys);
    }, [isOpen, storageKey, defaultKeys, allKeys, defaultIncludeBom]);

    // Group columns in their declared order for clean visual scanning
    const groupedColumns = useMemo(() => {
        const groups = new Map();
        columnMeta.forEach((col) => {
            const groupName = col.group || "Columns";
            if (!groups.has(groupName)) {
                groups.set(groupName, []);
            }
            groups.get(groupName).push(col);
        });
        return Array.from(groups.entries());
    }, [columnMeta]);

    if (!isOpen) return null;

    const selectedSet = new Set(selectedKeys);

    const handleToggle = (key) => {
        setError("");
        setSelectedKeys((prev) =>
            prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
        );
    };

    const handleSelectAll = () => {
        setError("");
        setSelectedKeys(allKeys);
    };

    const handleResetDefault = () => {
        setError("");
        setSelectedKeys(defaultKeys);
    };

    const handleClearAll = () => {
        setError("");
        setSelectedKeys([]);
    };

    const handleConfirm = () => {
        if (selectedKeys.length === 0) {
            setError("Please select at least one column to export.");
            return;
        }

        // Persist preference locally for the next export
        if (storageKey) {
            try {
                window.localStorage.setItem(storageKey, JSON.stringify(selectedKeys));
            } catch {
                // Non-blocking: storage may be unavailable in private browsing
            }
        }

        onConfirm({ selectedKeys, includeBom });
    };

    return (
        <div
            className="console-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="csv-picker-title"
            onClick={onClose}
        >
            <div
                className="console-modal-card csv-picker-card"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="csv-picker-header">
                    <div>
                        <h3 id="csv-picker-title" className="console-modal-title">
                            {title}
                        </h3>
                        {subtitle && <p className="csv-picker-subtitle">{subtitle}</p>}
                    </div>
                    <button
                        type="button"
                        className="console-modal-btn"
                        onClick={onClose}
                        aria-label="Close export modal"
                    >
                        ✕
                    </button>
                </div>

                {/* Selection Toolbar */}
                <div className="csv-picker-toolbar">
                    <span className="csv-picker-count">
                        {selectedKeys.length} of {allKeys.length} columns selected
                    </span>
                    <div className="csv-picker-toolbar-actions">
                        <button
                            type="button"
                            className="console-modal-btn"
                            onClick={handleSelectAll}
                        >
                            Select All
                        </button>
                        <button
                            type="button"
                            className="console-modal-btn"
                            onClick={handleResetDefault}
                        >
                            Reset Default
                        </button>
                        <button
                            type="button"
                            className="console-modal-btn"
                            onClick={handleClearAll}
                        >
                            Clear
                        </button>
                    </div>
                </div>

                {/* Scrollable Grouped Checkbox Grid */}
                <div className="csv-picker-body">
                    {groupedColumns.map(([groupName, cols]) => (
                        <section key={groupName}>
                            <h4 className="csv-picker-group-title">{groupName}</h4>
                            <div className="csv-picker-grid">
                                {cols.map((col) => {
                                    const isChecked = selectedSet.has(col.key);
                                    return (
                                        <label
                                            key={col.key}
                                            className={`csv-picker-option${isChecked ? " csv-picker-option--checked" : ""
                                                }`}
                                        >
                                            <input
                                                type="checkbox"
                                                className="csv-picker-checkbox"
                                                checked={isChecked}
                                                onChange={() => handleToggle(col.key)}
                                            />
                                            <span>{col.label}</span>
                                        </label>
                                    );
                                })}
                            </div>
                        </section>
                    ))}
                </div>

                {error && <p className="csv-picker-error">{error}</p>}

                {/* Footer */}
                <div className="csv-picker-footer">
                    <label className="csv-picker-bom-toggle">
                        <input
                            type="checkbox"
                            className="csv-picker-checkbox"
                            checked={includeBom}
                            onChange={(e) => setIncludeBom(e.target.checked)}
                        />
                        <span>Include UTF-8 BOM (recommended for Excel)</span>
                    </label>
                    <div className="csv-picker-footer-actions">
                        <button
                            type="button"
                            className="console-modal-btn"
                            onClick={onClose}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="console-modal-btn console-modal-btn--primary"
                            onClick={handleConfirm}
                            disabled={selectedKeys.length === 0}
                        >
                            Download CSV
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

import React from 'react';

export default function EventFinancialDetails({
  quotedPrice, setQuotedPrice,
  agreedPrice, setAgreedPrice,
  depositRequired, setDepositRequired,
  isDepositSatisfiedChecked, setIsDepositSatisfied,
  paidBalance, setPaidBalance
}) {
  const remainingBalance = (parseFloat(agreedPrice) || 0) - (parseFloat(paidBalance) || 0);

  return (
    <div className="event-section-card">
      <h3 className="event-section-heading">
        Financial Details
      </h3>

      <div className="event-section-grid event-section-grid--flush">
        {/* Quoted Price */}
        <div className="event-section-cell">
          <label className="drawer-label">Quoted Price</label>
          <div className="event-currency-wrap">
            <span className="event-currency-prefix">$</span>
            <input
              type="number"
              value={quotedPrice}
              onChange={(e) => setQuotedPrice(e.target.value)}
              className="drawer-input drawer-input--dark drawer-input--currency"
              placeholder="0.00"
            />
          </div>
        </div>

        {/* Agreed Price */}
        <div className="event-section-cell">
          <label className="drawer-label">Agreed Price</label>
          <div className="event-currency-wrap">
            <span className="event-currency-prefix">$</span>
            <input
              type="number"
              value={agreedPrice}
              onChange={(e) => setAgreedPrice(e.target.value)}
              className="drawer-input drawer-input--dark drawer-input--currency"
              placeholder="0.00"
            />
          </div>
        </div>

        {/* Deposit Required */}
        <div className="event-section-cell">
          <label className="drawer-label">Deposit Required</label>
          <div className="event-currency-wrap">
            <span className="event-currency-prefix">$</span>
            <input
              type="number"
              value={depositRequired}
              onChange={(e) => setDepositRequired(e.target.value)}
              className="drawer-input drawer-input--dark drawer-input--currency"
              placeholder="0.00"
            />
          </div>
        </div>

        {/* Deposit Cleared Toggle */}
        <div className="event-section-cell event-section-cell--center">
          <label className="event-section-checkbox-label">
            <input
              type="checkbox"
              checked={isDepositSatisfiedChecked}
              onChange={(e) => setIsDepositSatisfied(e.target.checked)}
              className="event-section-checkbox"
            />
            <span>Deposit Satisfied</span>
          </label>
        </div>

        {/* Paid Balance */}
        <div className="event-section-cell">
          <label className="drawer-label">Paid Balance</label>
          <div className="event-currency-wrap">
            <span className="event-currency-prefix">$</span>
            <input
              type="number"
              value={paidBalance}
              onChange={(e) => setPaidBalance(e.target.value)}
              className="drawer-input drawer-input--dark drawer-input--currency"
              placeholder="0.00"
            />
          </div>
        </div>

        {/* Remaining Balance */}
        <div className="event-section-cell">
          <label className="drawer-label">Remaining Balance</label>
          <div className="event-currency-wrap">
            <span className="event-currency-prefix event-currency-prefix--muted">$</span>
            <div className="drawer-input drawer-input--currency drawer-input--readonly">
              {remainingBalance.toFixed(2)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { date, money } from "../../utils/format.js";

export default function CostSummary({ cost, travellers }) {
    const { currency, total, budget, remaining, perTraveller } = cost;
    const over = remaining !== null && remaining < 0;
    return (
        <section className="panel costs" aria-labelledby="costs-title">
            <h2 id="costs-title">Costs</h2>
            <dl className="facts-row">
                <div>
                    <dt>Planned so far</dt>
                    <dd>{money(total, currency)}</dd>
                </div>
                {travellers > 1 && (
                    <div>
                        <dt>Per traveller</dt>
                        <dd>{money(perTraveller, currency)}</dd>
                    </div>
                )}
                {budget !== null && (
                    <>
                        <div>
                            <dt>Budget</dt>
                            <dd>{money(budget, currency)}</dd>
                        </div>
                        <div>
                            <dt>{over ? "Over budget by" : "Left to spend"}</dt>
                            <dd className={over ? "warn" : undefined}>{money(Math.abs(remaining), currency)}</dd>
                        </div>
                    </>
                )}
            </dl>
            {budget > 0 && (
                <div className="meter" role="meter" aria-label="Share of budget planned" aria-valuemin={0} aria-valuemax={budget} aria-valuenow={Math.min(total, budget)}>
                    <span className={over ? "over" : undefined} style={{ width: `${Math.min(100, (total / budget) * 100)}%` }} />
                </div>
            )}
            <p className="muted small">Adds up activity costs, converted to {currency}. {cost.ratesUpdatedAt ? `Exchange rates last updated ${date(cost.ratesUpdatedAt)}.` : "Exchange rates are approximate."}</p>
        </section>
    );
}

import { useCallback, useState } from "react";
import { Link, useParams } from "react-router";
import Button from "../components/ui/Button.jsx";
import Icon from "../components/ui/Icon.jsx";
import LoadError from "../components/ui/LoadError.jsx";
import Modal from "../components/ui/Modal.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import { useToast } from "../components/ui/toastContext.js";
import { PATHS, tripPath } from "../constants/paths.js";
import { ByCategory, Daily } from "../features/budget/Breakdown.jsx";
import BudgetPlan from "../features/budget/BudgetPlan.jsx";
import { CATEGORIES, exact, METHODS } from "../features/budget/budgetUtils.js";
import ExpenseForm from "../features/budget/ExpenseForm.jsx";
import Splitting from "../features/budget/Splitting.jsx";
import { useFetch } from "../hooks/useFetch.js";
import { useTripLive } from "../hooks/useTripLive.js";
import { api } from "../services/apiClient.js";
import { date, money } from "../utils/format.js";

export default function BudgetPage() {
    const { id } = useParams();
    const { data, error, reload } = useFetch(`/trips/${encodeURIComponent(id)}/budget`);

    if (error) {
        return (
            <div className="container page">
                <LoadError as="h1" error={error} onRetry={reload} />
                <p>
                    <Link to={PATHS.trips}>Back to your trips</Link>
                </p>
            </div>
        );
    }
    if (!data || data.trip.id !== id) {
        return (
            <div className="container page">
                <Skeleton variant="block" count={3} label="Loading budget" />
            </div>
        );
    }
    return <Budget key={id} initial={data} />;
}

function Budget({ initial }) {
    const [data, setData] = useState(initial);
    const [dialog, setDialog] = useState(null); // { kind, expense }
    const notify = useToast();
    const { trip, budget, expenses, people } = data;
    const base = `/trips/${trip.id}/expenses`;
    const close = () => setDialog(null);
    const nameOf = (id) => people.find((p) => p.id === id)?.name;

    function saved(next, warning) {
        setData(next);
        close();
        notify(warning || "Saved");
    }

    async function remove(expense) {
        close();
        try {
            setData(await api.delete(`${base}/${expense.id}`));
            notify("Expense deleted");
        } catch (err) {
            notify(err.message);
        }
    }

    const canEdit = data.role !== "viewer";
    const refresh = useCallback(async () => {
        try {
            setData(await api.get(`/trips/${initial.trip.id}/budget`));
        } catch {
            // removed from the trip or offline: the next action will say so
        }
    }, [initial.trip.id]);
    useTripLive(trip.id, people.length > 1, refresh);

    const over = data.remaining !== null && data.remaining < 0;
    const stats = [
        ["Total budget", budget.total === null ? "Not set" : money(budget.total, trip.currency)],
        ["Spent so far", money(data.spent, trip.currency)],
        [over ? "Over budget by" : "Remaining", data.remaining === null ? "Not set" : money(Math.abs(data.remaining), trip.currency)],
        ...(trip.travellers > 1 ? [["Spent per traveller", money(data.perTraveller.spent, trip.currency)]] : []),
    ];

    return (
        <div className="container page">
            <header className="budget-head">
                <p className="eyebrow">
                    <Link to={tripPath(trip.id)}>{trip.title}</Link>
                </p>
                <h1>Budget and expenses</h1>
                <div className="actions no-print">
                    {canEdit && (
                        <Button onClick={() => setDialog({ kind: "expense" })}>
                            <Icon name="plus" /> Add expense
                        </Button>
                    )}
                    <a className="btn btn-ghost" href={`/api/v1${base}.csv`} download>
                        Download CSV
                    </a>
                    <Button variant="ghost" onClick={() => window.print()} title="Choose “Save as PDF” in the print window">
                        Print or save PDF
                    </Button>
                </div>
            </header>

            <section className="panel" aria-labelledby="overview-title">
                <h2 id="overview-title">Overview</h2>
                <dl className="facts-row">
                    {stats.map(([label, value]) => (
                        <div key={label}>
                            <dt>{label}</dt>
                            <dd className={over && label === "Over budget by" ? "warn" : undefined}>{value}</dd>
                        </div>
                    ))}
                </dl>
                {budget.total > 0 && (
                    <>
                        <div className="meter" role="meter" aria-label="Budget used" aria-valuemin={0} aria-valuemax={budget.total} aria-valuenow={Math.min(data.spent, budget.total)} aria-valuetext={`${data.used}% used`}>
                            <span className={over ? "over" : undefined} style={{ width: `${Math.min(100, data.used)}%` }} />
                        </div>
                        <p className="muted small">{data.used}% of the budget used.</p>
                    </>
                )}
                {data.warnings.length > 0 && (
                    <ul className="warnings" aria-label="Spending warnings">
                        {data.warnings.map((w) => (
                            <li key={w.message} className={w.level}>
                                <strong>{w.level === "over" ? "Over:" : "Watch:"}</strong> {w.message}
                            </li>
                        ))}
                    </ul>
                )}
                <p className="muted small">
                    Your itinerary plans {money(data.planned, trip.currency)} of activity costs.
                    {data.ratesUpdatedAt && ` Exchange rates last updated ${date(data.ratesUpdatedAt)}.`}
                </p>
            </section>

            <section className="panel" aria-labelledby="category-title">
                <h2 id="category-title">By category</h2>
                <ByCategory data={data} />
            </section>

            <section className="panel" aria-labelledby="daily-title">
                <h2 id="daily-title">Daily spending</h2>
                <Daily data={data} />
            </section>

            <section className="panel" aria-labelledby="expenses-title">
                <h2 id="expenses-title">Expenses</h2>
                {expenses.length === 0 && <p className="muted">Nothing recorded yet.</p>}
                <ul className="expense-list">
                    {expenses.map((e) => (
                        <li key={e.id}>
                            <div className="what">
                                <h3>{e.title}</h3>
                                <p className="muted small">
                                    {[date(e.spentOn), CATEGORIES[e.category], METHODS[e.method], e.paidBy && `paid by ${nameOf(e.paidBy)}`].filter(Boolean).join(" · ")}
                                </p>
                                {e.notes && <p className="small notes">{e.notes}</p>}
                                {e.receipt && (
                                    <a className="small no-print" href={`/api/v1${base}/${e.id}/receipt`} target="_blank" rel="noopener noreferrer">
                                        View receipt<span className="sr-only"> for {e.title}</span>
                                    </a>
                                )}
                            </div>
                            <p className="amount">
                                <strong>{exact(e.value, trip.currency)}</strong>
                                {e.currency !== trip.currency && <span className="muted small">{exact(e.amount, e.currency)}</span>}
                            </p>
                            <div className="activity-actions no-print" hidden={!canEdit}>
                                <button type="button" className="icon-btn" aria-label={`Edit ${e.title}`} onClick={() => setDialog({ kind: "expense", expense: e })}>
                                    <Icon name="edit" />
                                </button>
                                <button type="button" className="icon-btn" aria-label={`Delete ${e.title}`} onClick={() => setDialog({ kind: "remove", expense: e })}>
                                    <Icon name="trash" />
                                </button>
                            </div>
                        </li>
                    ))}
                </ul>
            </section>

            <Splitting data={data} onSaved={setData} canEdit={canEdit} />
            {/* rebuilt when the saved budget changes, so the fields show what is stored */}
            {canEdit && <BudgetPlan key={JSON.stringify(budget)} data={data} onSaved={saved} />}

            <Modal open={dialog?.kind === "expense"} title={dialog?.expense ? "Edit expense" : "Add expense"} onClose={close}>
                {dialog?.kind === "expense" && <ExpenseForm data={data} expense={dialog.expense} onSaved={saved} />}
            </Modal>
            <Modal open={dialog?.kind === "remove"} title="Delete expense?" onClose={close}>
                {dialog?.kind === "remove" && (
                    <>
                        <p>{dialog.expense.title} and its receipt will be removed. This cannot be undone.</p>
                        <Button onClick={() => remove(dialog.expense)}>Yes, delete</Button>
                    </>
                )}
            </Modal>
        </div>
    );
}

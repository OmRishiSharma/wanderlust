import { useState } from "react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import TextField from "../../components/ui/TextField.jsx";
import { useSubmit } from "../../hooks/useSubmit.js";
import { api } from "../../services/apiClient.js";
import { exact } from "./budgetUtils.js";

// Who shares the costs, what each has paid and who should pay whom.
export default function Splitting({ data, onSaved, canEdit }) {
    const { trip, people, split } = data;
    const [name, setName] = useState("");
    const nameOf = (id) => people.find((p) => p.id === id)?.name;
    const save = async (list) => onSaved(await api.put(`/trips/${trip.id}/people`, { people: list }));
    const { busy, error, submit } = useSubmit(async () => {
        await save([...people, { name }]);
        setName("");
    });
    const [removeError, setRemoveError] = useState("");

    return (
        <section className="panel" aria-labelledby="split-title">
            <h2 id="split-title">Split with others</h2>
            <p className="muted small no-print" hidden={!canEdit}>Add everyone who shares costs, including yourself. Only names are needed.</p>
            {people.length > 0 && (
                <ul className="chips no-print" aria-label="People" hidden={!canEdit}>
                    {people.map((p) => (
                        <li key={p.id}>
                            <button
                                type="button"
                                className="chip"
                                aria-label={`Remove ${p.name}`}
                                onClick={() => {
                                    setRemoveError("");
                                    save(people.filter((x) => x.id !== p.id)).catch((err) => setRemoveError(err.message));
                                }}
                            >
                                {p.name} <span aria-hidden="true">×</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            <form className="inline-controls no-print" onSubmit={submit} hidden={!canEdit}>
                <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
                <Button type="submit" variant="ghost" busy={busy}>
                    Add person
                </Button>
            </form>
            <Alert>{error || removeError}</Alert>
            {split && (
                <>
                    {/* scrolls sideways on narrow screens; tabIndex lets the keyboard do it */}
                    <div className="table-scroll" role="group" aria-label="Balances" tabIndex={0}>
                        <table>
                            <thead>
                                <tr>
                                    <th scope="col">Person</th>
                                    <th scope="col">Paid</th>
                                    <th scope="col">Their share</th>
                                    <th scope="col">Balance</th>
                                </tr>
                            </thead>
                            <tbody>
                                {split.balances.map((b) => (
                                    <tr key={b.id}>
                                        <th scope="row">{b.name}</th>
                                        <td>{exact(b.paid, trip.currency)}</td>
                                        <td>{exact(b.share, trip.currency)}</td>
                                        <td>
                                            {b.balance > 0
                                                ? `gets back ${exact(b.balance, trip.currency)}`
                                                : b.balance < 0
                                                  ? `owes ${exact(-b.balance, trip.currency)}`
                                                  : "settled"}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {split.payments.length > 0 && (
                        <>
                            <h3>To settle up</h3>
                            <ul aria-label="Payments to settle up">
                                {split.payments.map((p) => (
                                    <li key={`${p.from}-${p.to}`}>
                                        {nameOf(p.from)} pays {nameOf(p.to)} <strong>{exact(p.amount, trip.currency)}</strong>
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                    {split.unassigned > 0 && (
                        <p className="warn small">
                            {split.unassigned} {split.unassigned === 1 ? "expense has" : "expenses have"} no “Paid by” and{" "}
                            {split.unassigned === 1 ? "is" : "are"} left out of the split. Edit to add it.
                        </p>
                    )}
                </>
            )}
        </section>
    );
}

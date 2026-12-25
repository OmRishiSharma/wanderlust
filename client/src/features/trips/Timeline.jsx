import Icon from "../../components/ui/Icon.jsx";
import VoteButton from "../collab/VoteButton.jsx";
import { money } from "../../utils/format.js";
import { clashes, dayLabel, duration, TYPES } from "./tripUtils.js";

// One day, in order. `actions` (absent on shared views) adds editing and drag-and-drop.
export default function Timeline({ day, total, currency, actions, votes, onVote }) {
    const clash = clashes(day.activities);
    const headingId = `day-${day.number}`;

    // dataTransfer carries only the activity id; the server works out where it came from
    const dropAt = (index) => (event) => {
        event.preventDefault();
        event.stopPropagation();
        const id = event.dataTransfer.getData("text/plain");
        if (id) actions.move(id, day.id, index);
    };
    const allowDrop = actions ? (event) => event.preventDefault() : undefined;

    return (
        <section className="panel day" aria-labelledby={headingId} onDragOver={allowDrop} onDrop={actions && dropAt(day.activities.length)}>
            <header className="day-head">
                <div>
                    <p className="eyebrow">{dayLabel(day.date)}</p>
                    <h2 id={headingId}>
                        Day {day.number}
                        {day.title && <span> · {day.title}</span>}
                    </h2>
                </div>
                {total > 0 && <strong>{money(total, currency)}</strong>}
                {actions && (
                    <button type="button" className="btn btn-ghost btn-small no-print" onClick={() => actions.rename(day)} aria-label={`Name day ${day.number}`}>
                        {day.title ? "Rename" : "Name this day"}
                    </button>
                )}
            </header>

            {day.activities.length === 0 && <p className="muted">Nothing planned yet.</p>}
            <ol className="timeline-day">
                {day.activities.map((a, i) => (
                    <li
                        key={a.id}
                        draggable={Boolean(actions)}
                        onDragStart={actions && ((e) => e.dataTransfer.setData("text/plain", a.id))}
                        onDragOver={allowDrop}
                        onDrop={actions && dropAt(i)}
                    >
                        <span className="time">{a.startTime || "Any time"}</span>
                        <div className="what">
                            <h3>{a.title}</h3>
                            <p className="muted small">
                                {[TYPES[a.type], duration(a.durationMinutes), a.placeName !== a.title && a.placeName, a.cost ? money(a.cost, a.currency) : null]
                                    .filter(Boolean)
                                    .join(" · ")}
                            </p>
                            {a.notes && <p className="small notes">{a.notes}</p>}
                            {clash[a.id] && <p className="small warn">Overlaps with {clash[a.id]}</p>}
                            {onVote && (
                                <p className="no-print">
                                    <VoteButton label={a.title} {...votes[a.id]} onToggle={(on) => onVote(a.id, on)} />
                                </p>
                            )}
                        </div>
                        {actions && (
                            <div className="activity-actions no-print">
                                <button type="button" className="icon-btn" disabled={i === 0} onClick={() => actions.move(a.id, day.id, i - 1)} aria-label={`Move ${a.title} up`}>
                                    <Icon name="up" />
                                </button>
                                <button type="button" className="icon-btn" disabled={i === day.activities.length - 1} onClick={() => actions.move(a.id, day.id, i + 1)} aria-label={`Move ${a.title} down`}>
                                    <Icon name="down" />
                                </button>
                                <button type="button" className="icon-btn" onClick={() => actions.edit(day, a)} aria-label={`Edit ${a.title}`}>
                                    <Icon name="edit" />
                                </button>
                                <button type="button" className="icon-btn" onClick={() => actions.remove(a)} aria-label={`Delete ${a.title}`}>
                                    <Icon name="trash" />
                                </button>
                            </div>
                        )}
                    </li>
                ))}
            </ol>
            {actions && (
                <button type="button" className="btn btn-ghost no-print" onClick={() => actions.add(day)} aria-label={`Add activity to day ${day.number}`}>
                    <Icon name="plus" /> Add activity
                </button>
            )}
        </section>
    );
}

export default function VoteButton({ label, count = 0, voted = false, onToggle }) {
    return (
        <button type="button" className="chip reaction" aria-pressed={voted} aria-label={`Vote for ${label}, ${count} ${count === 1 ? "vote" : "votes"}`} onClick={() => onToggle(!voted)}>
            <span aria-hidden="true">▲</span> {count}
        </button>
    );
}

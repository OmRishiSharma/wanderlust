import { useEffect, useId, useState } from "react";
import { useFetch } from "../../hooks/useFetch.js";

// Autocomplete following the ARIA combobox pattern: arrows move, Enter picks, Escape closes.
// Without a highlighted option, Enter submits the surrounding form as usual.
export default function SearchBox({ label, value, onChange, onPick, ...props }) {
    const id = useId();
    const [term, setTerm] = useState("");
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(-1);

    useEffect(() => {
        const timer = setTimeout(() => setTerm(value.trim()), 200);
        return () => clearTimeout(timer);
    }, [value]);

    const { data } = useFetch(open && term.length >= 2 ? `/destinations/suggest?q=${encodeURIComponent(term)}` : null);
    const options = (open && data?.suggestions) || [];
    const shown = options.length > 0;

    function pick(option) {
        setOpen(false);
        setActive(-1);
        onPick(option);
    }

    function onKeyDown(event) {
        if (event.key === "Escape") return setOpen(false);
        if (!shown) return undefined;
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActive((i) => (i < 0 && step < 0 ? options.length - 1 : (i + step + options.length) % options.length));
        } else if (event.key === "Enter" && options[active]) {
            event.preventDefault();
            pick(options[active]);
        }
        return undefined;
    }

    return (
        <div className="field combo">
            <label htmlFor={id}>{label}</label>
            <input
                id={id}
                type="search"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={shown}
                aria-controls={`${id}-list`}
                aria-activedescendant={shown && options[active] ? `${id}-${active}` : undefined}
                autoComplete="off"
                maxLength={60}
                value={value}
                onChange={(e) => {
                    onChange(e.target.value);
                    setOpen(true);
                    setActive(-1);
                }}
                onKeyDown={onKeyDown}
                onBlur={() => setOpen(false)}
                {...props}
            />
            <ul id={`${id}-list`} role="listbox" aria-label="Search suggestions" hidden={!shown}>
                {options.map((o, i) => (
                    <li
                        key={`${o.type}-${o.label}`}
                        id={`${id}-${i}`}
                        role="option"
                        aria-selected={i === active}
                        // keep focus in the input so blur doesn't close the list before the click lands
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => pick(o)}
                    >
                        <span>{o.label}</span> <span className="muted small">{o.detail}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

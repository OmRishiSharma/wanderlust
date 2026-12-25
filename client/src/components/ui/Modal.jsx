import { useEffect, useId, useRef } from "react";
import Icon from "./Icon.jsx";

// A native <dialog>: focus trapping, Escape and the backdrop come from the browser.
export default function Modal({ open, title, onClose, children }) {
    const ref = useRef(null);
    const titleId = useId();

    useEffect(() => {
        const dialog = ref.current;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
    }, [open]);

    return (
        <dialog ref={ref} className="modal" aria-labelledby={titleId} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
            {open && (
                <>
                    <div className="modal-head">
                        <h2 id={titleId}>{title}</h2>
                        <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
                            <Icon name="close" />
                        </button>
                    </div>
                    {children}
                </>
            )}
        </dialog>
    );
}

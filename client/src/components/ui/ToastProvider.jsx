import { useCallback, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import Icon from "./Icon.jsx";
import { ToastContext } from "./toastContext.js";

export default function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);
    const nextId = useRef(0);
    const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);
    const notify = useCallback(
        (message) => {
            const id = ++nextId.current;
            setToasts((list) => [...list.slice(-2), { id, message }]);
            setTimeout(() => dismiss(id), 5000);
        },
        [dismiss]
    );

    return (
        <ToastContext value={notify}>
            {children}
            <div className="toasts" role="status">
                <AnimatePresence>
                    {toasts.map((t) => (
                        <m.div key={t.id} className="toast" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}>
                            <span>{t.message}</span>
                            <button type="button" aria-label="Dismiss notification" onClick={() => dismiss(t.id)}>
                                <Icon name="close" />
                            </button>
                        </m.div>
                    ))}
                </AnimatePresence>
            </div>
        </ToastContext>
    );
}

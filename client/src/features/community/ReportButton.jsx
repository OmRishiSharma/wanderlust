import { useState } from "react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import Modal from "../../components/ui/Modal.jsx";
import { useToast } from "../../components/ui/toastContext.js";
import { useSubmit } from "../../hooks/useSubmit.js";
import { api } from "../../services/apiClient.js";

export default function ReportButton({ kind, id, what }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" className="link-btn" onClick={() => setOpen(true)} aria-label={`Report ${what}`}>
                Report
            </button>
            <Modal open={open} title={`Report ${what}`} onClose={() => setOpen(false)}>
                {open && <ReportForm kind={kind} id={id} onDone={() => setOpen(false)} />}
            </Modal>
        </>
    );
}

function ReportForm({ kind, id, onDone }) {
    const notify = useToast();
    const { busy, error, submit } = useSubmit(async ({ reason }) => {
        await api.post("/community/reports", { kind, id, reason });
        notify("Reported. An administrator will look at it.");
        onDone();
    });
    return (
        <form onSubmit={submit}>
            <Alert>{error}</Alert>
            <div className="field">
                <label htmlFor="report-reason">What is wrong with it?</label>
                <textarea id="report-reason" name="reason" className="input" rows={3} minLength={3} maxLength={300} required />
            </div>
            <Button type="submit" busy={busy}>
                Send report
            </Button>
        </form>
    );
}

import { useToast } from "../../components/ui/toastContext.js";

// Runs a change, reports the outcome and refreshes the list.
export function useAdminAction(reload) {
    const notify = useToast();
    return async (request, message) => {
        try {
            await request();
            notify(message);
            reload();
        } catch (err) {
            notify(err.message);
        }
    };
}

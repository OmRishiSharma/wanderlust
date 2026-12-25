import { useState } from "react";
import Button from "../../components/ui/Button.jsx";
import LoadError from "../../components/ui/LoadError.jsx";
import Modal from "../../components/ui/Modal.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import TextField from "../../components/ui/TextField.jsx";
import { useFetch } from "../../hooks/useFetch.js";
import { api } from "../../services/apiClient.js";
import { useAdminAction } from "./useAdminAction.js";

// Searchable, paged list with a delete confirmation. `row(item, run)` renders the details and extra actions.
export default function AdminList({ resource, searchable, nameOf, row, canDelete = () => true }) {
    const [query, setQuery] = useState("");
    const [page, setPage] = useState(1);
    const [doomed, setDoomed] = useState(null);
    const params = new URLSearchParams({ ...(query && { q: query }), page });
    const { data, error, reload } = useFetch(`/admin/${resource}?${params}`);
    const run = useAdminAction(reload);
    const items = data?.[resource] || [];

    return (
        <>
            {searchable && (
                <TextField
                    label="Search"
                    type="search"
                    value={query}
                    maxLength={60}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setPage(1);
                    }}
                />
            )}
            {error && <LoadError error={error} onRetry={reload} />}
            {!data && !error && <Skeleton variant="block" />}
            {data && (
                <>
                    <p className="muted" role="status">
                        {data.total} in total
                    </p>
                    <ul className="timeline">
                        {items.map((item) => (
                            <li key={item.id}>
                                {row(item, run)}
                                {canDelete(item) && (
                                    <Button variant="ghost" onClick={() => setDoomed(item)} aria-label={`Delete ${nameOf(item)}`}>
                                        Delete
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>
                    {data.pages > 1 && (
                        <div className="actions center">
                            <Button variant="ghost" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>
                                Previous
                            </Button>
                            <span>
                                Page {data.page} of {data.pages}
                            </span>
                            <Button variant="ghost" disabled={data.page >= data.pages} onClick={() => setPage(data.page + 1)}>
                                Next
                            </Button>
                        </div>
                    )}
                </>
            )}
            <Modal open={Boolean(doomed)} title="Delete permanently?" onClose={() => setDoomed(null)}>
                {doomed && (
                    <>
                        <p>{nameOf(doomed)} will be removed. This cannot be undone.</p>
                        <Button
                            onClick={() => {
                                run(() => api.delete(`/admin/${resource}/${doomed.id}`), "Deleted");
                                setDoomed(null);
                            }}
                        >
                            Yes, delete
                        </Button>
                    </>
                )}
            </Modal>
        </>
    );
}

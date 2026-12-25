import { useState } from "react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import SelectField from "../../components/ui/SelectField.jsx";
import TextField from "../../components/ui/TextField.jsx";
import { useFetch } from "../../hooks/useFetch.js";
import { useSubmit } from "../../hooks/useSubmit.js";
import { api } from "../../services/apiClient.js";
import PhotoInput, { formWith } from "./PhotoInput.jsx";

export default function PostForm({ post, onSaved }) {
    const places = useFetch("/destinations?limit=200&sort=name").data?.destinations || [];
    const [type, setType] = useState(post?.type || "post");
    const [destination, setDestination] = useState(post?.destination?.slug || "");
    const [files, setFiles] = useState([]);
    const [removed, setRemoved] = useState([]);

    const { busy, error, fields, submit } = useSubmit(async ({ title, body }) => {
        if (files.some((f) => f.size > 5 * 1024 * 1024)) throw new Error("Each photo must be 5 MB or smaller.");
        const form = formWith({ type, title, body, destination }, files, removed);
        const saved = post ? await api.patch(`/community/posts/${post.id}`, form) : await api.post("/community/posts", form);
        onSaved(saved);
    });

    return (
        <form onSubmit={submit}>
            <Alert>{error}</Alert>
            <SelectField label="Kind" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="post">Travel post</option>
                <option value="blog">Travel blog</option>
            </SelectField>
            <TextField label="Title" name="title" defaultValue={post?.title} required minLength={3} maxLength={160} error={fields.title} />
            <div className="field">
                <label htmlFor="post-body">{type === "blog" ? "Your story" : "What happened?"}</label>
                <textarea id="post-body" name="body" className="input" rows={type === "blog" ? 12 : 4} defaultValue={post?.body} required minLength={3} maxLength={40000} />
                {fields.body && <p className="field-error">{fields.body}</p>}
            </div>
            <SelectField label="Destination (optional)" value={destination} onChange={(e) => setDestination(e.target.value)}>
                <option value="">None</option>
                {places.map((p) => (
                    <option key={p.slug} value={p.slug}>
                        {p.name}, {p.country}
                    </option>
                ))}
            </SelectField>
            <PhotoInput id="post-photos" existing={post?.images} removed={removed} onRemoved={setRemoved} onFiles={setFiles} max={6} />
            <p className="muted small">Posts are public. Anyone can read them.</p>
            <Button type="submit" busy={busy}>
                {post ? "Save changes" : "Publish"}
            </Button>
        </form>
    );
}

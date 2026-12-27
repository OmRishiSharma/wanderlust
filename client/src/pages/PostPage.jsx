import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import Alert from "../components/ui/Alert.jsx";
import Button from "../components/ui/Button.jsx";
import LoadError from "../components/ui/LoadError.jsx";
import Modal from "../components/ui/Modal.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import { useToast } from "../components/ui/toastContext.js";
import { PATHS, travellerPath } from "../constants/paths.js";
import { useAuth } from "../features/auth/authContext.js";
import { Photos } from "../features/community/PhotoInput.jsx";
import { Byline, LikeButton } from "../features/community/PostCard.jsx";
import PostForm from "../features/community/PostForm.jsx";
import ReportButton from "../features/community/ReportButton.jsx";
import { useFetch } from "../hooks/useFetch.js";
import { useSubmit } from "../hooks/useSubmit.js";
import { api } from "../services/apiClient.js";
import { date } from "../utils/format.js";

export default function PostPage() {
    const { id } = useParams();
    const { data, error, reload } = useFetch(`/community/posts/${encodeURIComponent(id)}`);
    if (error) {
        return (
            <div className="container page">
                <LoadError as="h1" error={error} onRetry={reload} />
                <p>
                    <Link to={PATHS.community}>Back to the community</Link>
                </p>
            </div>
        );
    }
    if (!data || data.post.id !== id) {
        return (
            <div className="container page">
                <Skeleton variant="block" count={2} label="Loading post" />
            </div>
        );
    }
    return <Post key={id} initial={data} />;
}

function Post({ initial }) {
    const [data, setData] = useState(initial);
    const [dialog, setDialog] = useState(null);
    const { user } = useAuth();
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const notify = useToast();
    const { post, comments } = data;
    const [text, setText] = useState("");

    const reply = useSubmit(async () => {
        setData(await api.post(`/community/posts/${post.id}/comments`, { text }));
        setText("");
    });
    const run = async (request, then) => {
        try {
            then(await request());
        } catch (err) {
            notify(err.message);
        }
    };

    return (
        <div className="container page community">
            <p>
                <Link to={PATHS.community}>Community</Link>
            </p>
            <article className="panel post">
                <h1>{post.title}</h1>
                <Byline post={post} />
                <p className="post-body">{post.body}</p>
                <Photos images={post.images} alt={post.title} />
                <div className="post-actions">
                    <LikeButton post={post} />
                    {post.mine && (
                        <Button variant="ghost" onClick={() => setDialog("edit")}>
                            Edit
                        </Button>
                    )}
                    {(post.mine || user?.role === "admin") && (
                        <Button variant="ghost" onClick={() => setDialog("delete")}>
                            Delete
                        </Button>
                    )}
                    {user && !post.mine && <ReportButton kind="post" id={post.id} what="this post" />}
                </div>
            </article>

            <section className="panel" aria-labelledby="comments-title">
                <h2 id="comments-title">Comments ({post.comments})</h2>
                <ul className="members" aria-label="Comments">
                    {comments.map((c) => (
                        <li key={c.id}>
                            <span>
                                <span className="small muted">
                                    {c.author.username ? <Link to={travellerPath(c.author.username)}>{c.author.name}</Link> : c.author.name} · {date(c.createdAt)}
                                </span>
                                <span className="block post-body">{c.text}</span>
                            </span>
                            <span className="member-actions">
                                {c.canDelete && (
                                    <button type="button" className="link-btn" aria-label={`Delete the comment by ${c.author.name}`} onClick={() => run(() => api.delete(`/community/posts/${post.id}/comments/${c.id}`), setData)}>
                                        Delete
                                    </button>
                                )}
                                {user && !c.mine && <ReportButton kind="comment" id={c.id} what={`the comment by ${c.author.name}`} />}
                            </span>
                        </li>
                    ))}
                </ul>
                {user ? (
                    <form onSubmit={reply.submit}>
                        <Alert>{reply.error}</Alert>
                        <div className="field">
                            <label htmlFor="comment-text">Add a comment</label>
                            <textarea id="comment-text" className="input" rows={2} maxLength={1000} required value={text} onChange={(e) => setText(e.target.value)} />
                        </div>
                        <Button type="submit" busy={reply.busy}>
                            Comment
                        </Button>
                    </form>
                ) : (
                    <p>
                        <Link to={PATHS.login} state={{ from: pathname }}>
                            Sign in to comment
                        </Link>
                    </p>
                )}
            </section>

            <Modal open={dialog === "edit"} title="Edit post" onClose={() => setDialog(null)}>
                {dialog === "edit" && (
                    <PostForm
                        post={post}
                        onSaved={(next) => {
                            setData(next);
                            setDialog(null);
                        }}
                    />
                )}
            </Modal>
            <Modal open={dialog === "delete"} title="Delete this post?" onClose={() => setDialog(null)}>
                <p>The post, its photos and comments will be removed. This cannot be undone.</p>
                <Button onClick={() => run(() => api.delete(`/community/posts/${post.id}`), () => (notify("Post deleted"), navigate(PATHS.community)))}>Yes, delete</Button>
            </Modal>
        </div>
    );
}

import { Link, useLocation, useNavigate } from "react-router";
import { useState } from "react";
import { useToast } from "../../components/ui/toastContext.js";
import { destinationPath, PATHS, postPath, travellerPath } from "../../constants/paths.js";
import { api } from "../../services/apiClient.js";
import { date } from "../../utils/format.js";
import { useAuth } from "../auth/authContext.js";
import { Photos } from "./PhotoInput.jsx";

export function Byline({ post }) {
    return (
        <p className="muted small">
            {post.author.username ? <Link to={travellerPath(post.author.username)}>{post.author.name}</Link> : post.author.name} · {date(post.createdAt)}
            {post.edited && " (edited)"}
            {post.type === "blog" && " · Blog"}
            {post.destination && (
                <>
                    {" · "}
                    <Link to={destinationPath(post.destination.slug)}>{post.destination.name}</Link>
                </>
            )}
        </p>
    );
}

export function LikeButton({ post }) {
    const { user } = useAuth();
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const notify = useToast();
    const [state, setState] = useState({ liked: post.liked, likes: post.likes });

    async function toggle() {
        if (!user) return navigate(PATHS.login, { state: { from: pathname } });
        try {
            setState(await api.put(`/community/posts/${post.id}/like`, { on: !state.liked }));
        } catch (err) {
            notify(err.message);
        }
    }

    return (
        <button type="button" className="chip reaction" aria-pressed={state.liked} aria-label={`Like ${post.title}, ${state.likes} ${state.likes === 1 ? "like" : "likes"}`} onClick={toggle}>
            <span aria-hidden="true">{state.liked ? "♥" : "♡"}</span> {state.likes}
        </button>
    );
}

export default function PostCard({ post, level: Heading = "h2" }) {
    return (
        <article className="panel post">
            <Heading className="post-title">
                <Link to={postPath(post.id)}>{post.title}</Link>
            </Heading>
            <Byline post={post} />
            <p className="post-body">{post.body}</p>
            <Photos images={post.images.slice(0, 3)} alt={post.title} />
            <div className="post-actions">
                <LikeButton post={post} />
                <Link to={postPath(post.id)}>
                    {post.comments} {post.comments === 1 ? "comment" : "comments"}
                </Link>
            </div>
        </article>
    );
}

import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import Button from "../components/ui/Button.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import LoadError from "../components/ui/LoadError.jsx";
import Modal from "../components/ui/Modal.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import { PATHS, postPath } from "../constants/paths.js";
import { useAuth } from "../features/auth/authContext.js";
import PostCard from "../features/community/PostCard.jsx";
import PostForm from "../features/community/PostForm.jsx";
import { useFetch } from "../hooks/useFetch.js";

export default function CommunityPage() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const feed = params.get("feed") === "following" && user ? "following" : "latest";
    const page = Number(params.get("page")) || 1;
    const { data, error, loading, reload } = useFetch(`/community/posts?feed=${feed}&page=${page}`);
    const [writing, setWriting] = useState(false);
    const go = (next) => setParams({ ...(next.feed === "following" && { feed: "following" }), ...(next.page > 1 && { page: next.page }) });

    return (
        <div className="container page community">
            <header className="section-head">
                <div>
                    <p className="eyebrow">Community</p>
                    <h1>Traveller stories</h1>
                </div>
                {user ? (
                    <Button onClick={() => setWriting(true)}>Write a post</Button>
                ) : (
                    <Link className="btn btn-primary" to={PATHS.login} state={{ from: PATHS.community }}>
                        Sign in to post
                    </Link>
                )}
            </header>
            {user && (
                <ul className="chips" aria-label="Feed">
                    {[["latest", "Latest"], ["following", "Following"]].map(([value, label]) => (
                        <li key={value}>
                            <button type="button" className="chip" aria-pressed={feed === value} onClick={() => go({ feed: value })}>
                                {label}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            {error && <LoadError error={error} onRetry={reload} />}
            {loading && !data && <Skeleton variant="block" count={3} label="Loading posts" />}
            {data && data.posts.length === 0 && (
                <EmptyState title={feed === "following" ? "Nothing from people you follow" : "No posts yet"}>
                    <p>{feed === "following" ? "Follow travellers from their profile pages to see their posts here." : "Tell the first story."}</p>
                </EmptyState>
            )}
            {data?.posts.map((post) => (
                <PostCard key={`${post.id}:${post.likes}:${post.liked}`} post={post} />
            ))}
            {data && data.pages > 1 && (
                <nav className="actions center pager" aria-label="Pages">
                    <Button variant="ghost" disabled={page <= 1} onClick={() => go({ feed, page: page - 1 })}>
                        Previous
                    </Button>
                    <span>
                        Page {page} of {data.pages}
                    </span>
                    <Button variant="ghost" disabled={page >= data.pages} onClick={() => go({ feed, page: page + 1 })}>
                        Next
                    </Button>
                </nav>
            )}
            <Modal open={writing} title="Write a post" onClose={() => setWriting(false)}>
                {writing && <PostForm onSaved={({ post }) => navigate(postPath(post.id))} />}
            </Modal>
        </div>
    );
}

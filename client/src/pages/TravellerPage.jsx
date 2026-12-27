import { useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import Button from "../components/ui/Button.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import LoadError from "../components/ui/LoadError.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import { useToast } from "../components/ui/toastContext.js";
import { PATHS } from "../constants/paths.js";
import { useAuth } from "../features/auth/authContext.js";
import PostCard from "../features/community/PostCard.jsx";
import { useFetch } from "../hooks/useFetch.js";
import { api } from "../services/apiClient.js";
import { date } from "../utils/format.js";

export default function TravellerPage() {
    const { username } = useParams();
    const profile = useFetch(`/community/travellers/${encodeURIComponent(username)}`);
    const posts = useFetch(`/community/posts?author=${encodeURIComponent(username)}`);
    const [changed, setChanged] = useState(null); // the profile after following or unfollowing
    const { user } = useAuth();
    const { pathname } = useLocation();
    const notify = useToast();

    if (profile.error) {
        return (
            <div className="container page">
                <LoadError as="h1" error={profile.error} onRetry={profile.reload} />
            </div>
        );
    }
    if (!profile.data) {
        return (
            <div className="container page">
                <Skeleton variant="block" count={2} label="Loading profile" />
            </div>
        );
    }
    const t = changed?.username === profile.data.traveller.username ? changed : profile.data.traveller;

    async function follow() {
        try {
            setChanged((await api.put(`/community/travellers/${encodeURIComponent(t.username)}/follow`, { on: !t.followed })).traveller);
        } catch (err) {
            notify(err.message);
        }
    }

    return (
        <div className="container page community">
            <header className="panel traveller">
                {t.avatarUrl ? <img src={t.avatarUrl} alt="" className="traveller-photo" /> : <span className="traveller-photo initial" aria-hidden="true">{t.name[0].toUpperCase()}</span>}
                <div>
                    <h1>{t.name}</h1>
                    <p className="muted">
                        @{t.username} · joined {date(t.joined)}
                    </p>
                    {t.bio && <p>{t.bio}</p>}
                    <p>
                        <strong>{t.followers}</strong> {t.followers === 1 ? "follower" : "followers"} · <strong>{t.following}</strong> following · <strong>{t.posts}</strong>{" "}
                        {t.posts === 1 ? "post" : "posts"}
                    </p>
                    {t.me ? (
                        <Link className="btn btn-ghost" to={PATHS.profile}>
                            Edit your profile
                        </Link>
                    ) : user ? (
                        <Button variant={t.followed ? "ghost" : "primary"} onClick={follow} aria-pressed={t.followed}>
                            {t.followed ? "Following" : "Follow"}
                        </Button>
                    ) : (
                        <Link className="btn btn-primary" to={PATHS.login} state={{ from: pathname }}>
                            Sign in to follow
                        </Link>
                    )}
                </div>
            </header>
            {posts.data?.posts.length === 0 && (
                <EmptyState title="No posts yet">
                    <p>Nothing has been shared here.</p>
                </EmptyState>
            )}
            {posts.data?.posts.map((post) => (
                <PostCard key={post.id} post={post} />
            ))}
        </div>
    );
}

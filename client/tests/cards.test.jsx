import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import CollabPanel from "../src/features/collab/CollabPanel.jsx";
import PostCard from "../src/features/community/PostCard.jsx";
import DestinationCard from "../src/features/destinations/DestinationCard.jsx";
import Timeline from "../src/features/trips/Timeline.jsx";
import { server, show } from "./helpers/render.jsx";

const post = {
    id: "p1", type: "blog", title: "Hill days", body: "We walked.", images: [], destination: null,
    author: { username: "asha", name: "Asha" }, likes: 0, comments: 1, liked: false, createdAt: "2027-05-10",
};

test("a post card likes and shows the new count", async () => {
    server({ "PUT /community/posts/p1/like": { liked: true, likes: 1 } });
    show(<PostCard post={post} />);
    expect(screen.getByRole("link", { name: "1 comment" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Like Hill days, 0 likes" }));
    expect(await screen.findByRole("button", { name: "Like Hill days, 1 like", pressed: true })).toBeTruthy();
});

test("a signed-out like sends nothing", () => {
    const sent = server();
    show(<PostCard post={post} />, { user: null });
    fireEvent.click(screen.getByRole("button", { name: "Like Hill days, 0 likes" }));
    expect(sent).toEqual([]);
});

test("a destination card names its link and its save button", async () => {
    server({ "POST /destinations/kyoto/save": { saved: true } });
    show(<DestinationCard destination={{ slug: "kyoto", name: "Kyoto", country: "Japan", image: "", avgDailyCost: 11000, currency: "INR", saved: false }} />);
    expect(screen.getByRole("link", { name: "Kyoto" }).getAttribute("href")).toBe("/destinations/kyoto");
    fireEvent.click(screen.getByRole("button", { name: "Save Kyoto" }));
    expect(await screen.findByText("Kyoto saved to your dashboard")).toBeTruthy();
});

const day = { id: "d1", number: 1, date: "2027-05-10", title: "", activities: [{ id: "a1", title: "River walk", type: "activity" }, { id: "a2", title: "Lunch", type: "food" }] };

test("a shared or view-only day has no editing controls", () => {
    show(<Timeline day={day} currency="INR" />);
    expect(screen.queryByRole("button")).toBeNull();
});

test("an editable day moves activities with buttons, for keyboard users", () => {
    const actions = { move: vi.fn(), add: vi.fn(), edit: vi.fn(), remove: vi.fn(), rename: vi.fn() };
    show(<Timeline day={day} currency="INR" actions={actions} />);
    expect(screen.getByRole("button", { name: "Move River walk up" }).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Move River walk down" }));
    expect(actions.move).toHaveBeenCalledWith("a1", "d1", 1);
});

const collab = {
    role: "owner", me: "u1", invitations: [], suggestions: [], votes: {},
    members: [{ id: "u1", username: "maya", name: "Maya", role: "owner" }, { id: "u2", username: "ben", name: "Ben", role: "editor" }],
};
const panel = (data, props = {}) => <CollabPanel tripId="t1" data={data} onData={() => {}} onVote={() => {}} onLeft={() => {}} onError={() => {}} {...props} />;

test("only the owner can invite and change roles, and removing asks first", async () => {
    const sent = server({ "DELETE /trips/t1/members/u2": collab });
    show(panel(collab));
    expect(screen.getByLabelText("Invite by username")).toBeTruthy();
    expect(screen.getByLabelText("Role of Ben").value).toBe("editor");
    fireEvent.click(screen.getByRole("button", { name: "Remove Ben" }));
    expect(sent).toEqual([]);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Yes, remove" }));
    await waitFor(() => expect(sent.map((s) => s.key)).toEqual(["DELETE /trips/t1/members/u2"]));
});

test("a viewer can leave and suggest, but not manage people or remove others' ideas", () => {
    show(panel({ ...collab, role: "viewer", me: "u2", suggestions: [{ id: "s1", text: "Old town", by: "Maya", mine: false, count: 2, voted: false }] }));
    expect(screen.queryByLabelText("Invite by username")).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove the suggestion Old town" })).toBeNull();
    expect(screen.getByRole("button", { name: "Leave this trip" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Vote for Old town, 2 votes" })).toBeTruthy();
});

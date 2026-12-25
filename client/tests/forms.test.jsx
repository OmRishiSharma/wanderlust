import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import ExpenseForm from "../src/features/budget/ExpenseForm.jsx";
import PostForm from "../src/features/community/PostForm.jsx";
import ReportButton from "../src/features/community/ReportButton.jsx";
import ActivityForm from "../src/features/trips/ActivityForm.jsx";
import TripForm from "../src/features/trips/TripForm.jsx";
import { server, show } from "./helpers/render.jsx";

const fill = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = (name) => fireEvent.submit(screen.getByRole("button", { name }).closest("form"));

test("the trip form sends numbers and chosen interests, and asks before deleting days", async () => {
    const save = vi.fn().mockRejectedValueOnce(Object.assign(new Error("That would delete planned activities."), { status: 409 })).mockResolvedValue();
    show(<TripForm initial={{ title: "Hills", destination: "Manali", startDate: "2027-05-10", endDate: "2027-05-11" }} places={[]} save={save} submitLabel="Save" />);
    fireEvent.click(screen.getByRole("button", { name: "Food" }));
    fill("Travellers", "3");
    submit("Save");

    fireEvent.click(await screen.findByRole("button", { name: "Shorten and delete those activities" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save.mock.calls[0][0]).toMatchObject({ travellers: 3, budget: null, preferences: { interests: ["food"] } });
    expect(save.mock.calls[1][0].removeExtraDays).toBe(true);
});

const trip = { id: "t1", cost: { currency: "INR" }, days: [], guide: null };

test("an activity needs both coordinates or neither", async () => {
    const sent = server();
    show(<ActivityForm trip={trip} day={{ id: "d1" }} onSaved={() => {}} />);
    fill("Activity", "River walk");
    fill("Latitude", "32.2");
    submit("Add to day");
    expect(await screen.findByText("Give both latitude and longitude, or neither.")).toBeTruthy();
    expect(sent).toEqual([]);
});

test("a new activity is sent with empty values as null", async () => {
    const sent = server({ "POST /trips/t1/days/d1/activities": { trip: { id: "t1" } } });
    const saved = vi.fn();
    show(<ActivityForm trip={trip} day={{ id: "d1" }} onSaved={saved} />);
    fill("Activity", "River walk");
    submit("Add to day");
    await waitFor(() => expect(saved).toHaveBeenCalledWith({ id: "t1" }));
    expect(sent[0].body).toMatchObject({ title: "River walk", cost: null, lat: null, lng: null, durationMinutes: null });
});

const budget = { trip: { id: "t1", currency: "INR" }, people: [{ id: "p1", name: "Asha" }, { id: "p2", name: "Ben" }] };

test("an expense has to be shared by somebody", async () => {
    const sent = server({ "GET /tools/currencies": { currencies: ["INR"] } });
    show(<ExpenseForm data={budget} onSaved={() => {}} />);
    fill("What was it?", "Lunch");
    fill("Amount", "500");
    fireEvent.click(screen.getByLabelText("Asha"));
    fireEvent.click(screen.getByLabelText("Ben"));
    submit("Add expense");
    expect(await screen.findByText("Choose who shares this expense.")).toBeTruthy();
    expect(sent).toEqual([]);
});

test("a receipt that fails does not record the expense twice", async () => {
    const sent = server({
        "GET /tools/currencies": { currencies: ["INR"] },
        "POST /trips/t1/expenses": { savedId: "e1" },
        "PUT /trips/t1/expenses/e1/receipt": [409, { error: { message: "Your receipt storage is full." } }],
    });
    const saved = vi.fn();
    show(<ExpenseForm data={budget} onSaved={saved} />);
    fill("What was it?", "Lunch");
    fill("Amount", "500");
    fireEvent.change(screen.getByLabelText(/Receipt/), { target: { files: [new File(["x"], "bill.png", { type: "image/png" })] } });
    submit("Add expense");
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(saved.mock.calls[0][1]).toContain("but not its receipt");
    expect(sent.filter((s) => s.key === "POST /trips/t1/expenses")).toHaveLength(1);
});

test("the post form shows the server's message beside the field", async () => {
    server({
        "GET /destinations?limit=200&sort=name": { destinations: [] },
        "POST /community/posts": [400, { error: { message: "Check the form.", details: [{ field: "title", message: "Give it a title." }] } }],
    });
    show(<PostForm onSaved={() => {}} />);
    fill("Title", "abc");
    fill("What happened?", "A long walk");
    submit("Publish");
    expect(await screen.findByText("Give it a title.")).toBeTruthy();
    expect(screen.getByLabelText("Title").getAttribute("aria-invalid")).toBe("true");
});

test("reporting opens a dialog, sends the reason and closes", async () => {
    const sent = server({ "POST /community/reports": [201, { ok: true }] });
    show(<ReportButton kind="post" id="p9" what="this post" />);
    fireEvent.click(screen.getByRole("button", { name: "Report this post" }));
    expect(screen.getByRole("dialog", { name: "Report this post" })).toBeTruthy();
    fill("What is wrong with it?", "Spam links");
    submit("Send report");
    expect(await screen.findByText("Reported. An administrator will look at it.")).toBeTruthy();
    expect(sent[0].body).toEqual({ kind: "post", id: "p9", reason: "Spam links" });
    expect(screen.queryByRole("dialog")).toBeNull();
});

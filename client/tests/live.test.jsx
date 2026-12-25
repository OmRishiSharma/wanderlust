import { render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useTripLive } from "../src/hooks/useTripLive.js";

const socket = vi.hoisted(() => ({ handlers: {}, connected: false, on: (e, f) => (socket.handlers[e] = f), emit: vi.fn(), close: vi.fn() }));
vi.mock("socket.io-client", () => ({ io: () => socket }));

afterEach(() => vi.useRealTimers());

function Probe({ shared, onChange }) {
    useTripLive("t1", shared, onChange);
    return null;
}

test("several quick changes to this trip are fetched once; other trips are ignored", () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const { unmount } = render(<Probe shared onChange={onChange} />);
    socket.connected = true;
    socket.handlers["trip:changed"]({ tripId: "other" });
    socket.handlers["trip:changed"]({ tripId: "t1" });
    socket.handlers["trip:changed"]({ tripId: "t1" });
    vi.advanceTimersByTime(60000);
    expect(onChange).toHaveBeenCalledTimes(1);
    unmount();
    expect(socket.close).toHaveBeenCalled();
});

test("without a connection a shared trip is checked every 20 seconds", () => {
    vi.useFakeTimers();
    socket.connected = false;
    const onChange = vi.fn();
    const shared = render(<Probe shared onChange={onChange} />);
    vi.advanceTimersByTime(40000);
    expect(onChange).toHaveBeenCalledTimes(2);
    shared.unmount();
    render(<Probe shared={false} onChange={onChange} />);
    vi.advanceTimersByTime(40000);
    expect(onChange).toHaveBeenCalledTimes(2);
});

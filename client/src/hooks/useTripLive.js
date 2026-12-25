import { useEffect, useRef } from "react";
import { io } from "socket.io-client";

const POLL_MS = 20000;

// Calls `onChange` when someone changes the trip. Where a live connection is not available
// (serverless hosting, strict networks) a shared trip is checked every 20 seconds instead.
export function useTripLive(tripId, shared, onChange) {
    const latest = useRef(onChange);
    useEffect(() => {
        latest.current = onChange;
    }, [onChange]);

    useEffect(() => {
        if (import.meta.env.MODE === "test") return undefined;
        const socket = io({ reconnectionDelayMax: 10000 });
        let timer;
        const changed = (m) => {
            if (m.tripId !== tripId) return;
            clearTimeout(timer); // several quick edits, one fetch
            timer = setTimeout(() => latest.current(), 150);
        };
        let joined = false;
        socket.on("connect", () => {
            const again = joined;
            socket.emit("join", tripId, (ok) => {
                joined = ok;
                if (ok && again) latest.current(); // catch up on what was missed while away
            });
        });
        socket.on("trip:changed", changed);
        const poll = shared ? setInterval(() => !socket.connected && !document.hidden && latest.current(), POLL_MS) : null;
        return () => {
            clearTimeout(timer);
            clearInterval(poll);
            socket.close();
        };
    }, [tripId, shared]);
}

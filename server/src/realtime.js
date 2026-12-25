// Tells the people looking at a trip that it changed. The message carries only the trip's id:
// each browser then fetches through the API, which checks access as usual.
const { Server } = require("socket.io");
const passport = require("passport");
const { findFor } = require("./modules/trips/access");
const { baseUrl } = require("./utils/url");

let io = null;
const room = (tripId) => `trip:${tripId}`;
// Socket.IO runs handlers outside any try, so anything a browser sends is checked before use.
const isId = (value) => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

// Only pages from this site may open a connection.
function sameOrigin(req) {
    const { origin, host } = req.headers;
    if (!origin) return true; // not a browser page
    try {
        return new URL(origin).host === host || origin === baseUrl({ protocol: "https", get: () => host });
    } catch {
        return false;
    }
}

function attach(server, sessionMiddleware) {
    io = new Server(server, {
        serveClient: false,
        maxHttpBufferSize: 1e4,
        allowRequest: (req, done) => done(null, sameOrigin(req)),
    });
    io.engine.use(sessionMiddleware);
    io.engine.use(passport.session());

    io.on("connection", (socket) => {
        const user = socket.request.user;
        if (!user) return socket.disconnect(true);
        socket.join([`user:${user._id}`, `session:${socket.request.sessionID}`]);
        socket.on("join", async (tripId, done) => {
            const answer = typeof done === "function" ? done : () => {};
            try {
                if (!isId(tripId) || socket.rooms.size > 10) return answer(false);
                await findFor(tripId, user._id, "viewer");
                await socket.join(room(tripId));
                answer(true);
            } catch {
                answer(false);
            }
        });
        socket.on("leave", (tripId) => isId(tripId) && socket.leave(room(tripId)));
    });
    return io;
}

const notify = (tripId) => io?.to(room(tripId)).emit("trip:changed", { tripId: String(tripId) });

// Someone removed from a trip hears nothing more about it.
const kick = (tripId, userId) => io?.in(`user:${userId}`).socketsLeave(room(tripId));

// A connection is only checked when it opens, so it is closed when the sign-in behind it ends.
const endSession = (sessionId) => io?.in(`session:${sessionId}`).disconnectSockets(true);
const endUser = (userId) => io?.in(`user:${userId}`).disconnectSockets(true);

const close = () => new Promise((resolve) => (io ? io.close(() => resolve()) : resolve()));

module.exports = { attach, notify, kick, endSession, endUser, close };

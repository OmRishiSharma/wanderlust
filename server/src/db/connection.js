// One cached Mongoose connection per process. On Vercel (serverless) module
// state survives between warm invocations, so we cache the connect() promise on
// `global` and reuse it, avoiding a new TCP/TLS handshake on every request.
const mongoose = require("mongoose");
const config = require("../config");

const cache = global.__wanderlustMongo || (global.__wanderlustMongo = { promise: null });

function connect() {
    if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose);
    if (!cache.promise) {
        cache.promise = mongoose
            .connect(config.mongoUrl, {
                serverSelectionTimeoutMS: 8000,
                maxPoolSize: config.isVercel ? 5 : 10,
                // fail fast instead of buffering commands for 10s when the DB is down
                bufferCommands: false,
            })
            .catch((err) => {
                cache.promise = null; // allow a retry on the next request
                throw err;
            });
    }
    return cache.promise;
}

module.exports = { connect, mongoose };

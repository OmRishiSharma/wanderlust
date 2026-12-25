// Daily limits and usage figures. A request is reserved before the provider is called, so
// parallel messages cannot slip past the limit.
const AiUsage = require("./aiUsage.model");
const config = require("../../config");

const today = () => new Date().toISOString().slice(0, 10);

async function spentToday() {
    const [all] = await AiUsage.aggregate([{ $match: { day: today() } }, { $group: { _id: null, requests: { $sum: "$requests" } } }]);
    return all ? all.requests : 0;
}

async function reserve(userId) {
    const { dailyRequests, dailyTokens, globalDailyRequests } = config.ai;
    if ((await spentToday()) >= globalDailyRequests) return false;
    const key = { user: userId, day: today() };
    await AiUsage.updateOne(key, { $setOnInsert: key }, { upsert: true }).catch((e) => {
        if (e.code !== 11000) throw e;
    });
    const row = await AiUsage.findOneAndUpdate(
        { ...key, requests: { $lt: dailyRequests }, $expr: { $lt: [{ $add: ["$inputTokens", "$outputTokens"] }, dailyTokens] } },
        { $inc: { requests: 1 } }
    );
    return Boolean(row);
}

const record = (userId, { inputTokens = 0, outputTokens = 0, failed = false }) =>
    AiUsage.updateOne({ user: userId, day: today() }, { $inc: { inputTokens, outputTokens, failures: failed ? 1 : 0 } });

async function remaining(userId) {
    const row = await AiUsage.findOne({ user: userId, day: today() }).lean();
    return Math.max(0, config.ai.dailyRequests - (row?.requests || 0));
}

// For administrators: totals for each of the last `days` days, newest first.
async function report(days = 14) {
    const from = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);
    const rows = await AiUsage.aggregate([
        { $match: { day: { $gte: from } } },
        {
            $group: {
                _id: "$day",
                travellers: { $sum: 1 },
                requests: { $sum: "$requests" },
                inputTokens: { $sum: "$inputTokens" },
                outputTokens: { $sum: "$outputTokens" },
                failures: { $sum: "$failures" },
            },
        },
        { $sort: { _id: -1 } },
    ]);
    return rows.map(({ _id, ...r }) => ({ day: _id, ...r }));
}

module.exports = { reserve, record, remaining, report };

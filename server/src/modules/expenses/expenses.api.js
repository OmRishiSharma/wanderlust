// /api/v1/trips/:tripId/... — budget, expenses, receipts and the report of one trip.
const express = require("express");
const multer = require("multer");
const router = express.Router({ mergeParams: true });
const wrapAsync = require("../../utils/wrapAsync");
const ExpressError = require("../../utils/ExpressError");
const { requireAuth } = require("../../middleware/auth");
const { objectId } = require("../../middleware/params");
const { apiLimiter } = require("../../middleware/rateLimit");
const expenses = require("./expenses.service");
const v = require("./expenses.validation");

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: expenses.MAX_RECEIPT_BYTES, files: 1, fields: 0 } }).single("receipt");
const parseReceipt = (req, res, next) =>
    upload(req, res, (err) => next(err && (err.code === "LIMIT_FILE_SIZE" ? new ExpressError(413, "A receipt can be at most 3 MB.") : new ExpressError(400, "Attach one file."))));

router.param("expenseId", objectId);
const own = [requireAuth, (req, res, next) => objectId(req, res, next, req.params.tripId)];
const writes = apiLimiter(200, 10 * 60 * 1000);
const uploads = apiLimiter(30, 60 * 60 * 1000);
const advising = apiLimiter(12, 60 * 1000);

const run = (action, status = 200) => wrapAsync(async (req, res) => res.status(status).json(await action(req, req.params.tripId, req.user._id)));

router.get("/budget", own, run((req, trip, me) => expenses.find(trip, me)));
router.put("/budget", own, writes, v.validateBudget, run((req, trip, me) => expenses.setBudget(trip, me, req.body)));
router.put("/people", own, writes, v.validatePeople, run((req, trip, me) => expenses.setPeople(trip, me, req.body)));
router.post("/budget/recommend", own, advising, run((req, trip, me) => expenses.recommend(trip, me)));

router.post("/expenses", own, writes, v.validateExpense, run((req, trip, me) => expenses.add(trip, me, req.body), 201));
router.patch("/expenses/:expenseId", own, writes, v.validateExpenseUpdate, run((req, trip, me) => expenses.update(trip, me, req.params.expenseId, req.body)));
router.delete("/expenses/:expenseId", own, writes, run((req, trip, me) => expenses.remove(trip, me, req.params.expenseId)));

router.put("/expenses/:expenseId/receipt", own, uploads, parseReceipt, run((req, trip, me) => expenses.attach(trip, me, req.params.expenseId, req.file)));
router.delete("/expenses/:expenseId/receipt", own, writes, run((req, trip, me) => expenses.detach(trip, me, req.params.expenseId)));
router.get("/expenses/:expenseId/receipt", own, wrapAsync(async (req, res) => {
    const file = await expenses.receipt(req.params.tripId, req.user._id, req.params.expenseId);
    res.set({
        "Content-Type": file.type,
        // shown in the browser for pictures; a PDF is downloaded
        "Content-Disposition": `${file.type.startsWith("image/") ? "inline" : "attachment"}; filename="receipt.${file.type.split("/")[1]}"`,
        "Cache-Control": "private, no-store",
    });
    res.send(file.data);
}));

router.get("/expenses.csv", own, wrapAsync(async (req, res) => {
    const { filename, csv } = await expenses.report(req.params.tripId, req.user._id);
    res.set({ "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"` });
    res.send(csv);
}));

module.exports = router;

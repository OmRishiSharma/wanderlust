const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Destination = require("../src/modules/destinations/destination.model");
const Trip = require("../src/modules/trips/trip.model");
const ItineraryDay = require("../src/modules/itinerary/itineraryDay.model");
const Expense = require("../src/modules/expenses/expense.model");
const Post = require("../src/modules/community/post.model");

const id = () => new mongoose.Types.ObjectId();
const errorsOf = (doc) => Object.keys((doc.validateSync() || { errors: {} }).errors).sort();

test("destination requires a name, a URL-safe slug, a country and a description", () => {
    assert.deepEqual(errorsOf(new Destination({ slug: "Not a slug!" })), ["country", "description", "name", "slug"]);
    assert.deepEqual(errorsOf(new Destination({ name: "Goa", slug: "goa", country: "India", description: "Beaches." })), []);
});

test("trip rejects an end date before the start date and defaults to a private plan", () => {
    const bad = new Trip({ owner: id(), title: "Goa", startDate: "2030-05-10", endDate: "2030-05-01" });
    assert.deepEqual(errorsOf(bad), ["endDate"]);
    const good = new Trip({ owner: id(), title: "Goa", startDate: "2030-05-01", endDate: "2030-05-01" });
    assert.deepEqual(errorsOf(good), []);
    assert.equal(good.status, "planning");
    assert.equal(good.visibility, "private");
});

test("itinerary activities need a title and 24-hour times", () => {
    const day = new ItineraryDay({ trip: id(), date: "2030-05-01", activities: [{ startTime: "25:00" }] });
    assert.deepEqual(errorsOf(day), ["activities.0.startTime", "activities.0.title"]);
});

test("expense amount must be positive and its currency a three-letter code", () => {
    const e = new Expense({ trip: id(), title: "Taxi", amount: 0, currency: "rupees", baseAmount: 0, baseCurrency: "INR", spentOn: "2030-05-01" });
    assert.deepEqual(errorsOf(e), ["amount", "currency"]);
});

test("post starts as a draft", () => {
    const post = new Post({ author: id(), title: "Hi", slug: "hi", body: "Text" });
    assert.deepEqual(errorsOf(post), []);
    assert.equal(post.status, "draft");
});

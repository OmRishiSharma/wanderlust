// The choices a traveller can make. The API validates against these and sends them to the client.
module.exports = {
    travelStyle: ["solo", "couple", "family", "friends", "business"],
    interests: ["beach", "mountain", "city", "culture", "food", "nature", "adventure", "romantic", "luxury"],
    pace: ["relaxed", "balanced", "full"],
    budgetLevel: ["backpacker", "comfort", "luxury"],
    currency: ["INR", "USD", "EUR"],
};

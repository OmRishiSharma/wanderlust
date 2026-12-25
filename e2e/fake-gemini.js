// Stands in for the AI provider during browser tests: fixed, schema-shaped replies.
const http = require("node:http");

const act = (title, startTime, cost) => ({ title, type: "sight", startTime, durationMinutes: 120, cost, notes: "" });
const plan = {
    kind: "plan",
    reply: "Here is a relaxed two day plan for Manali. Costs are estimates.",
    plan: {
        title: "Manali weekend",
        destination: "Manali",
        days: [
            { number: 1, title: "Old Manali", activities: [act("Hadimba Temple", "09:00", 200), act("Old Manali", "14:00", 800)] },
            { number: 2, title: "Valley", activities: [act("Solang Valley", "10:00", 1500)] },
        ],
    },
};

function replyTo(message, context) {
    if (message.includes('"TOTAL_BUDGET"')) {
        const item = (category, amount) => ({ category, amount, note: "estimate" });
        return { items: [item("transport", 3000), item("stay", 9000), item("food", 4000), item("activity", 2000), item("shopping", 1000), item("other", 500)], advice: ["Book the stay early."] };
    }
    if (/adventure/i.test(message)) {
        return { kind: "changes", reply: "I made day 2 more adventurous.", changes: { days: [{ number: 2, title: "Adventure", activities: [act("Paragliding", "09:00", 3000), act("River rafting", "14:00", 1200)] }] } };
    }
    if (/compare/i.test(message)) {
        return { kind: "comparison", reply: "Side by side.", comparison: { places: ["Kyoto", "Jaipur"], rows: [{ aspect: "Best for", values: ["Temples", "Forts"] }], verdict: "Both reward slow days." } };
    }
    if (/pack/i.test(message)) return { kind: "packing", reply: "Pack for the hills.", packing: [{ category: "Warm layers", items: ["Fleece", "Rain jacket"] }] };
    if (context.includes("TRIP:")) return { kind: "answer", reply: "Happy to help with that trip." };
    return plan;
}

http.createServer((req, res) => {
    if (req.method !== "POST") return res.end("ok");
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
        const body = JSON.parse(raw);
        const message = body.contents.at(-1).parts[0].text;
        if (/offline/i.test(message)) return res.writeHead(503).end("{}");
        const text = JSON.stringify(replyTo(message, body.systemInstruction.parts[0].text));
        setTimeout(() => {
            res.writeHead(200, { "content-type": "application/json" });
            res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 300 } }));
        }, 400); // long enough to see the typing indicator
    });
}).listen(Number(process.env.PORT) || 8302);

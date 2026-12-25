// Transactional email without extra dependencies.
//  - RESEND_API_KEY set  -> sends through Resend's REST API (https://resend.com, free tier).
//  - otherwise           -> in development the message is printed to the console (so the
//                           reset/verify links are clickable locally); in tests it is captured.
const config = require("../config");

const outbox = []; // captured messages when running tests

async function sendMail({ to, subject, text, html }) {
    if (config.isTest) {
        outbox.push({ to, subject, text, html });
        return { captured: true };
    }
    if (!config.mail.resendApiKey) {
        console.log(`\n[mail:dev] To: ${to}\n[mail:dev] Subject: ${subject}\n${text}\n`);
        return { logged: true };
    }
    const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${config.mail.resendApiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: config.mail.from, to: [to], subject, text, html }),
        signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Mail provider responded ${res.status}`);
    return { sent: true };
}

module.exports = { sendMail, outbox };

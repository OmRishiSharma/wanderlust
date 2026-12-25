const Joi = require("joi");
const validate = require("../../middleware/validate");
const Expense = require("./expense.model");

const amount = Joi.number().min(0).max(1000000000).allow(null, "");
const id = Joi.string().hex().length(24);

const fields = {
    title: Joi.string().trim().min(1).max(120),
    amount: Joi.number().min(0.01).max(1000000000),
    currency: Joi.string().uppercase().pattern(/^[A-Z]{3}$/),
    category: Joi.string().valid(...Expense.CATEGORIES),
    spentOn: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).messages({ "string.pattern.base": "The payment date must be a date." }),
    method: Joi.string().valid(...Expense.METHODS),
    notes: Joi.string().trim().max(1000).allow(""),
    paidBy: id.allow(""),
    splitBetween: Joi.array().items(id).max(20).unique(),
};

module.exports = {
    validateExpense: validate(Joi.object({ ...fields, title: fields.title.required(), amount: fields.amount.required(), spentOn: fields.spentOn.required() })),
    validateExpenseUpdate: validate(Joi.object(fields).min(1)),
    validateBudget: validate(Joi.object({ total: amount.required(), categories: Joi.object(Object.fromEntries(Expense.CATEGORIES.map((c) => [c, amount]))).required() })),
    validatePeople: validate(Joi.object({ people: Joi.array().items(Joi.object({ id: id.allow(""), name: Joi.string().trim().min(1).max(40).required() })).max(20).unique((a, b) => Boolean(a.id) && a.id === b.id).required() })),
};

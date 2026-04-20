import { Request, Response, NextFunction } from "express";
import Expense from "../models/expense.schema";
import { AppError } from "../middleware/error.handler";
import { validationResult } from "express-validator";
import { getPagination, paginatedResponse } from "../utils/pagination";

// GET /api/expenses
export const getExpenses = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const { category, from, to } = req.query;
  const { page, limit, skip } = getPagination(req);
  const filter: any = {};

  if (category) filter.category = category;
  if (from || to) {
    filter.date = {};
    if (from) filter.date.$gte = new Date(from as string);
    if (to) filter.date.$lte = new Date(to as string);
  }

  const [expenses, total] = await Promise.all([
    Expense.find(filter).sort({ date: -1 }).skip(skip).limit(limit),
    Expense.countDocuments(filter),
  ]);

  // total amount for filtered results
  const totalAmount = await Expense.aggregate([
    { $match: filter },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);

  res.json({
    ...paginatedResponse(expenses, total, page, limit),
    totalAmount: totalAmount[0]?.total || 0,
  });
};

// GET /api/expenses/:id
export const getExpenseById = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const expense = await Expense.findById(req.params.id);
  if (!expense) throw new AppError("Expense not found", 404);
  res.json({ success: true, data: expense });
};

// POST /api/expenses
export const createExpense = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, errors: errors.array() });
    return;
  }
  const expense = await Expense.create(req.body);
  res.status(201).json({ success: true, data: expense });
};

// PUT /api/expenses/:id
export const updateExpense = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, errors: errors.array() });
    return;
  }
  const expense = await Expense.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });
  if (!expense) throw new AppError("Expense not found", 404);
  res.json({ success: true, data: expense });
};

// DELETE /api/expenses/:id
export const deleteExpense = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const expense = await Expense.findById(req.params.id);
  if (!expense) throw new AppError("Expense not found", 404);
  await expense.deleteOne();
  res.json({ success: true, message: "Expense deleted" });
};

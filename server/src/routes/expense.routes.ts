import { Router } from "express";
import {
  getExpenses,
  getExpenseById,
  createExpense,
  updateExpense,
  deleteExpense,
} from "../controller/expense.controller";
import { protect } from "../middleware/auth.middleware";
import asyncCatch from "../utils/asyncHandler";
import { body } from "express-validator";

const validateExpense = [
  body("title").trim().notEmpty().withMessage("Title is required"),
  body("category")
    .isIn(["rent", "electricity", "salary", "transport", "misc"])
    .withMessage("Invalid category"),
  body("amount").isFloat({ min: 0 }).withMessage("Amount must be positive"),
  body("date").optional().isISO8601().withMessage("Invalid date format"),
];

const router = Router();

router.use(protect);

router.get("/", asyncCatch(getExpenses));
router.get("/:id", asyncCatch(getExpenseById));
router.post("/", validateExpense, asyncCatch(createExpense));
router.put("/:id", validateExpense, asyncCatch(updateExpense));
router.delete("/:id", asyncCatch(deleteExpense));

export default router;

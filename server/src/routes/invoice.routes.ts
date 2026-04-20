import { Router } from "express";
import {
  getInvoices,
  getInvoiceById,
  createInvoice,
  deleteInvoice,
  payInvoiceCredit,
} from "../controller/invoice.controller";
import { protect } from "../middleware/auth.middleware";
import asyncCatch from "../utils/asyncHandler";
import { body } from "express-validator";

const validateInvoice = [
  body("customerName")
    .trim()
    .notEmpty()
    .withMessage("Customer name is required"),
  body("items")
    .isArray({ min: 1 })
    .withMessage("At least one item is required"),
  body("items.*.product")
    .notEmpty()
    .withMessage("Product ID is required for each item"),
  body("items.*.qty")
    .isInt({ min: 1 })
    .withMessage("Quantity must be at least 1"),
  body("items.*.unitPrice")
    .isFloat({ min: 0 })
    .withMessage("Unit price must be positive"),
  body("paymentType")
    .isIn(["cash", "credit", "partial", "online"])
    .withMessage("Invalid payment type"),
  body("amountPaid")
    .isFloat({ min: 0 })
    .withMessage("Amount paid must be positive"),
  body("discount")
    .optional()
    .isFloat({ min: 0 })
    .withMessage("Discount must be positive"),
];

const validatePayCredit = [
  body("amount")
    .isFloat({ min: 0.01 })
    .withMessage("Amount must be greater than 0"),
];

const router = Router();

router.use(protect);

router.get("/", asyncCatch(getInvoices));
router.get("/:id", asyncCatch(getInvoiceById));
router.post("/", validateInvoice, asyncCatch(createInvoice));
router.delete("/:id", asyncCatch(deleteInvoice));
router.patch(
  "/:id/pay-credit",
  validatePayCredit,
  asyncCatch(payInvoiceCredit),
);

export default router;

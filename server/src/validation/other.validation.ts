import { body } from "express-validator";

export const validateProduct = [
  body("name").trim().notEmpty().withMessage("Product name is required"),
  body("category").trim().notEmpty().withMessage("Category is required"),
  body("unit").trim().notEmpty().withMessage("Unit is required"),
  body("buyingPrice")
    .isFloat({ min: 0 })
    .withMessage("Buying price must be a positive number"),
  body("sellingPrice")
    .isFloat({ min: 0 })
    .withMessage("Selling price must be a positive number"),
  body("stock")
    .optional()
    .isInt({ min: 0 })
    .withMessage("Stock must be a positive number"),
];

export const validateCustomer = [
  body("name").trim().notEmpty().withMessage("Customer name is required"),
  body("phone").trim().notEmpty().withMessage("Phone number is required"),
];

export const validateSupplier = [
  body("name").trim().notEmpty().withMessage("Supplier name is required"),
  body("phone").trim().notEmpty().withMessage("Phone number is required"),
  body("email")
    .optional({ checkFalsy: true })
    .isEmail()
    .withMessage("Invalid email format"),
];

export const validateInvoice = [
  body("customerName")
    .trim()
    .notEmpty()
    .withMessage("Customer name is required"),
  body("items")
    .isArray({ min: 1 })
    .withMessage("At least one item is required"),
  body("items.*.product").notEmpty().withMessage("Product ID is required"),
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
];

export const validatePurchase = [
  body("supplier").notEmpty().withMessage("Supplier ID is required"),
  body("items")
    .isArray({ min: 1 })
    .withMessage("At least one item is required"),
  body("items.*.product").notEmpty().withMessage("Product ID is required"),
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
];

export const validateExpense = [
  body("title").trim().notEmpty().withMessage("Title is required"),
  body("category")
    .isIn(["rent", "electricity", "salary", "transport", "misc"])
    .withMessage("Invalid category"),
  body("amount").isFloat({ min: 0 }).withMessage("Amount must be positive"),
];

export const validateStockAdjust = [
  body("qty").isInt({ min: 1 }).withMessage("Quantity must be at least 1"),
  body("type").isIn(["in", "out"]).withMessage("Type must be in or out"),
];

export const validatePayCredit = [
  body("amount")
    .isFloat({ min: 0.01 })
    .withMessage("Amount must be greater than 0"),
];

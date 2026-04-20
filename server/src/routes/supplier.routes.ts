import { Router } from "express";
import {
  getSuppliers,
  getSupplierById,
  getSupplierPurchases,
  createSupplier,
  updateSupplier,
  deleteSupplier,
  paySupplierCredit,
} from "../controller/supplier.controller";
import { protect } from "../middleware/auth.middleware";
import asyncCatch from "../utils/asyncHandler";
import { body } from "express-validator";

const validateSupplier = [
  body("name").trim().notEmpty().withMessage("Supplier name is required"),
  body("phone").trim().notEmpty().withMessage("Phone number is required"),
  body("email")
    .optional({ checkFalsy: true })
    .isEmail()
    .withMessage("Invalid email format"),
];

const validatePayCredit = [
  body("amount")
    .isFloat({ min: 0.01 })
    .withMessage("Amount must be greater than 0"),
];

const router = Router();

router.use(protect);

router.get("/", asyncCatch(getSuppliers));
router.get("/:id", asyncCatch(getSupplierById));
router.get("/:id/purchases", asyncCatch(getSupplierPurchases));
router.post("/", validateSupplier, asyncCatch(createSupplier));
router.put("/:id", validateSupplier, asyncCatch(updateSupplier));
router.delete("/:id", asyncCatch(deleteSupplier));
router.patch(
  "/:id/pay-credit",
  validatePayCredit,
  asyncCatch(paySupplierCredit),
);

export default router;

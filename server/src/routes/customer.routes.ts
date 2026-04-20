import { Router } from "express";
import {
  getCustomers,
  getCustomerById,
  getCustomerPurchases,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  payCredit,
} from "../controller/customer.controller";
import { protect } from "../middleware/auth.middleware";
import {
  validateCustomer,
  validatePayCredit,
} from "../validation/other.validation";
import asyncCatch from "../utils/asyncHandler";

const router = Router();

router.use(protect);

router.get("/", asyncCatch(getCustomers));
router.get("/:id", asyncCatch(getCustomerById));
router.get("/:id/purchases", asyncCatch(getCustomerPurchases));
router.post("/", validateCustomer, asyncCatch(createCustomer));
router.put("/:id", validateCustomer, asyncCatch(updateCustomer));
router.delete("/:id", asyncCatch(deleteCustomer));
router.post("/:id/pay-credit", validatePayCredit, asyncCatch(payCredit));

export default router;

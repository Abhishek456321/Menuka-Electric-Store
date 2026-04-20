import { Router } from "express";
import {
  getDashboard,
  getSalesReport,
  getProfitReport,
  getTopProducts,
  getInventoryReport,
  getCustomerReport,
} from "../controller/report.controller";
import { protect } from "../middleware/auth.middleware";
import asyncCatch from "../utils/asyncHandler";

const router = Router();

router.use(protect);

router.get("/dashboard", asyncCatch(getDashboard));
router.get("/sales", asyncCatch(getSalesReport));
router.get("/profit", asyncCatch(getProfitReport));
router.get("/top-products", asyncCatch(getTopProducts));
router.get("/inventory", asyncCatch(getInventoryReport));
router.get("/customers", asyncCatch(getCustomerReport));

export default router;

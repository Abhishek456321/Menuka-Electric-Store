import { Router } from "express";
import {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  adjustStock,
  getStockHistory,
} from "../controller/product.controller";
import { protect } from "../middleware/auth.middleware";
import {
  validateProduct,
  validateStockAdjust,
} from "../validation/other.validation";
import asyncCatch from "../utils/asyncHandler";

const router = Router();

router.use(protect);

router.get("/", asyncCatch(getProducts));
router.get("/:id", asyncCatch(getProductById));
router.post("/", validateProduct, asyncCatch(createProduct));
router.put("/:id", validateProduct, asyncCatch(updateProduct));
router.delete("/:id", asyncCatch(deleteProduct));
router.post("/:id/adjust-stock", validateStockAdjust, asyncCatch(adjustStock));
router.get("/:id/stock-history", asyncCatch(getStockHistory));

export default router;

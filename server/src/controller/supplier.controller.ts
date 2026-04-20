import { Request, Response, NextFunction } from "express";
import Supplier from "../models/supplier.schema";
import Purchase from "../models/purchase.schema";
import { AppError } from "../middleware/error.handler";
import { validationResult } from "express-validator";
import { getPagination, paginatedResponse } from "../utils/pagination";

// GET /api/suppliers
export const getSuppliers = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const { search, hasCredit } = req.query;
  const { page, limit, skip } = getPagination(req);
  const filter: any = {};

  if (search) filter.$text = { $search: search as string };
  if (hasCredit === "true") filter.totalCredit = { $gt: 0 };

  const [suppliers, total] = await Promise.all([
    Supplier.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Supplier.countDocuments(filter),
  ]);

  res.json(paginatedResponse(suppliers, total, page, limit));
};

// GET /api/suppliers/:id
export const getSupplierById = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const supplier = await Supplier.findById(req.params.id);
  if (!supplier) throw new AppError("Supplier not found", 404);
  res.json({ success: true, data: supplier });
};

// GET /api/suppliers/:id/purchases
export const getSupplierPurchases = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const { page, limit, skip } = getPagination(req);

  const [purchases, total] = await Promise.all([
    Purchase.find({ supplier: req.params.id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Purchase.countDocuments({ supplier: req.params.id }),
  ]);

  res.json(paginatedResponse(purchases, total, page, limit));
};

// POST /api/suppliers
export const createSupplier = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, errors: errors.array() });
    return;
  }
  const supplier = await Supplier.create(req.body);
  res.status(201).json({ success: true, data: supplier });
};

// PUT /api/suppliers/:id
export const updateSupplier = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, errors: errors.array() });
    return;
  }

  // prevent totalCredit from being updated directly
  const { totalCredit, ...updateData } = req.body;

  const supplier = await Supplier.findByIdAndUpdate(req.params.id, updateData, {
    new: true,
    runValidators: true,
  });
  if (!supplier) throw new AppError("Supplier not found", 404);
  res.json({ success: true, data: supplier });
};

// DELETE /api/suppliers/:id
export const deleteSupplier = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const supplier = await Supplier.findById(req.params.id);
  if (!supplier) throw new AppError("Supplier not found", 404);

  if (supplier.totalCredit > 0) {
    throw new AppError(
      "Cannot delete supplier with outstanding credit balance",
      400,
    );
  }

  // check if supplier has purchases
  const purchaseCount = await Purchase.countDocuments({
    supplier: req.params.id,
  });
  if (purchaseCount > 0) {
    throw new AppError(
      "Cannot delete supplier with existing purchase history",
      400,
    );
  }

  await supplier.deleteOne();
  res.json({ success: true, message: "Supplier deleted" });
};

// POST /api/suppliers/:id/pay-credit
export const paySupplierCredit = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, errors: errors.array() });
    return;
  }

  const { amount } = req.body;
  const supplier = await Supplier.findById(req.params.id);
  if (!supplier) throw new AppError("Supplier not found", 404);

  if (amount > supplier.totalCredit) {
    throw new AppError(
      `Amount exceeds total credit balance of Rs. ${supplier.totalCredit}`,
      400,
    );
  }

  supplier.totalCredit = parseFloat((supplier.totalCredit - amount).toFixed(2));
  await supplier.save();

  res.json({
    success: true,
    data: supplier,
    message: `Rs. ${amount} paid to supplier. Remaining: Rs. ${supplier.totalCredit}`,
  });
};

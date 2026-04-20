import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import Purchase from "../models/purchase.schema";
import Supplier from "../models/supplier.schema";
import Product from "../models/product.scheme";
import StockMovement from "../models/stockMovement.schema";
import { AppError } from "../middleware/error.handler";
import { validationResult } from "express-validator";
import { getPagination, paginatedResponse } from "../utils/pagination";

// GET /api/purchases
export const getPurchases = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const { supplier, paymentType, from, to } = req.query;
  const { page, limit, skip } = getPagination(req);
  const filter: any = {};

  if (supplier) filter.supplier = supplier;
  if (paymentType) filter.paymentType = paymentType;
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from as string);
    if (to) filter.createdAt.$lte = new Date(to as string);
  }

  const [purchases, total] = await Promise.all([
    Purchase.find(filter)
      .populate("supplier", "name phone")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Purchase.countDocuments(filter),
  ]);

  res.json(paginatedResponse(purchases, total, page, limit));
};

// GET /api/purchases/:id
export const getPurchaseById = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const purchase = await Purchase.findById(req.params.id).populate(
    "supplier",
    "name phone email address",
  );
  if (!purchase) throw new AppError("Purchase not found", 404);
  res.json({ success: true, data: purchase });
};

// POST /api/purchases — most important: auto increases stock
export const createPurchase = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, errors: errors.array() });
    return;
  }

  const { supplier, items, paymentType, amountPaid, note, deliveredAt } =
    req.body;

  // start a session for transaction — if anything fails, everything rolls back
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // verify supplier exists
    const supplierDoc = await Supplier.findById(supplier).session(session);
    if (!supplierDoc) throw new AppError("Supplier not found", 404);

    // verify all products exist and calculate totals
    let totalAmount = 0;
    const purchaseItems = [];

    for (const item of items) {
      const product = await Product.findById(item.product).session(session);
      if (!product)
        throw new AppError(`Product not found: ${item.product}`, 404);

      const itemTotal = parseFloat((item.qty * item.unitPrice).toFixed(2));
      totalAmount += itemTotal;

      purchaseItems.push({
        product: product._id,
        productName: product.name,
        qty: item.qty,
        unitPrice: item.unitPrice,
        total: itemTotal,
      });
    }

    totalAmount = parseFloat(totalAmount.toFixed(2));
    const balanceDue = parseFloat((totalAmount - (amountPaid || 0)).toFixed(2));

    if (balanceDue < 0) {
      throw new AppError("Amount paid cannot exceed total amount", 400);
    }

    // create purchase record
    const [purchase] = await Purchase.create(
      [
        {
          supplier: supplierDoc._id,
          supplierName: supplierDoc.name,
          items: purchaseItems,
          totalAmount,
          paymentType,
          amountPaid: amountPaid || 0,
          balanceDue,
          note: note || "",
          deliveredAt: deliveredAt || new Date(),
        },
      ],
      { session },
    );

    // update stock for each product + log stock movement
    for (const item of purchaseItems) {
      await Product.findByIdAndUpdate(
        item.product,
        { $inc: { stock: item.qty } },
        { session },
      );

      await StockMovement.create(
        [
          {
            product: item.product,
            productName: item.productName,
            type: "in",
            qty: item.qty,
            reason: "purchase",
            referenceId: purchase._id,
            referenceModel: "Purchase",
            note: `Purchase from ${supplierDoc.name}`,
          },
        ],
        { session },
      );
    }

    // update supplier credit if balance due
    if (balanceDue > 0) {
      await Supplier.findByIdAndUpdate(
        supplier,
        { $inc: { totalCredit: balanceDue } },
        { session },
      );
    }

    // commit transaction — everything succeeded
    await session.commitTransaction();

    const populatedPurchase = await Purchase.findById(purchase._id).populate(
      "supplier",
      "name phone",
    );

    res.status(201).json({ success: true, data: populatedPurchase });
  } catch (error) {
    // rollback everything if anything failed
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

// DELETE /api/purchases/:id — only allow if recent (within 24 hours)
export const deletePurchase = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const purchase = await Purchase.findById(req.params.id);
  if (!purchase) throw new AppError("Purchase not found", 404);

  const hoursSinceCreation =
    (Date.now() - purchase.createdAt.getTime()) / (1000 * 60 * 60);

  if (hoursSinceCreation > 24) {
    throw new AppError(
      "Cannot delete purchase older than 24 hours. Contact admin.",
      400,
    );
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // reverse stock for each item
    for (const item of purchase.items) {
      const product = await Product.findById(item.product).session(session);
      if (!product)
        throw new AppError(`Product not found: ${item.product}`, 404);

      if (product.stock < item.qty) {
        throw new AppError(
          `Cannot reverse purchase. Insufficient stock for ${item.productName}. Some items may already be sold.`,
          400,
        );
      }

      await Product.findByIdAndUpdate(
        item.product,
        { $inc: { stock: -item.qty } },
        { session },
      );

      await StockMovement.create(
        [
          {
            product: item.product,
            productName: item.productName,
            type: "out",
            qty: item.qty,
            reason: "return",
            referenceId: purchase._id,
            referenceModel: "Purchase",
            note: "Purchase deleted — stock reversed",
          },
        ],
        { session },
      );
    }

    // reverse supplier credit if there was balance due
    if (purchase.balanceDue > 0) {
      await Supplier.findByIdAndUpdate(
        purchase.supplier,
        { $inc: { totalCredit: -purchase.balanceDue } },
        { session },
      );
    }

    await purchase.deleteOne({ session });
    await session.commitTransaction();

    res.json({ success: true, message: "Purchase deleted and stock reversed" });
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

// PATCH /api/purchases/:id/pay-credit
export const payPurchaseCredit = async (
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
  const purchase = await Purchase.findById(req.params.id);
  if (!purchase) throw new AppError("Purchase not found", 404);

  if (amount > purchase.balanceDue) {
    throw new AppError(
      `Amount exceeds balance due of Rs. ${purchase.balanceDue}`,
      400,
    );
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    purchase.amountPaid = parseFloat((purchase.amountPaid + amount).toFixed(2));
    purchase.balanceDue = parseFloat((purchase.balanceDue - amount).toFixed(2));

    if (purchase.balanceDue === 0) purchase.paymentType = "cash";
    else if (purchase.amountPaid > 0) purchase.paymentType = "partial";

    await purchase.save({ session });

    // reduce supplier credit
    await Supplier.findByIdAndUpdate(
      purchase.supplier,
      { $inc: { totalCredit: -amount } },
      { session },
    );

    await session.commitTransaction();

    res.json({
      success: true,
      data: purchase,
      message: `Rs. ${amount} paid. Remaining balance: Rs. ${purchase.balanceDue}`,
    });
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

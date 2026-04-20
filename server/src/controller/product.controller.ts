import { Request, Response, NextFunction } from "express";
import Product from "../models/product.scheme";
import StockMovement from "../models/stockMovement.schema";
import { AppError } from "../middleware/error.handler";
import { validationResult } from "express-validator";
import { getPagination, paginatedResponse } from "../utils/pagination";

export const getProducts = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const { category, search, lowStock } = req.query;
  const { page, limit, skip } = getPagination(req);
  const filter: any = {};

  if (category) filter.category = category;
  if (search) filter.$text = { $search: search as string };
  if (lowStock === "true")
    filter.$expr = { $lte: ["$stock", "$lowStockThreshold"] };

  const [products, total] = await Promise.all([
    Product.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Product.countDocuments(filter),
  ]);

  res.json(paginatedResponse(products, total, page, limit));
};

export const getProductById = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const product = await Product.findById(req.params.id);
  if (!product) throw new AppError("Product not found", 404);
  res.json({ success: true, data: product });
};

export const createProduct = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, errors: errors.array() });
    return;
  }
  const product = await Product.create(req.body);
  res.status(201).json({ success: true, data: product });
};

export const updateProduct = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, errors: errors.array() });
    return;
  }

  const { stock, ...updateData } = req.body;

  const product = await Product.findByIdAndUpdate(req.params.id, updateData, {
    new: true,
    runValidators: true,
  });
  if (!product) throw new AppError("Product not found", 404);
  res.json({ success: true, data: product });
};

export const deleteProduct = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const product = await Product.findById(req.params.id);
  if (!product) throw new AppError("Product not found", 404);

  if (product.stock > 0) {
    throw new AppError(
      "Cannot delete product with existing stock. Adjust stock to 0 first.",
      400,
    );
  }

  await product.deleteOne();
  res.json({ success: true, message: "Product deleted" });
};

export const adjustStock = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, errors: errors.array() });
    return;
  }

  const { qty, type, note } = req.body;
  const product = await Product.findById(req.params.id);
  if (!product) throw new AppError("Product not found", 404);

  if (type === "out" && product.stock < qty) {
    throw new AppError("Insufficient stock", 400);
  }

  product.stock = type === "in" ? product.stock + qty : product.stock - qty;
  await product.save();

  await StockMovement.create({
    product: product._id,
    productName: product.name,
    type,
    qty,
    reason: "adjustment",
    note: note || "Manual stock adjustment",
  });

  res.json({
    success: true,
    data: product,
    message: "Stock adjusted successfully",
  });
};

export const getStockHistory = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const { page, limit, skip } = getPagination(req);

  const [movements, total] = await Promise.all([
    StockMovement.find({ product: req.params.id })
      .populate("referenceId")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    StockMovement.countDocuments({ product: req.params.id }),
  ]);

  res.json(paginatedResponse(movements, total, page, limit));
};

import { Request, Response, NextFunction } from "express";
import Customer from "../models/customer.schema";
import Invoice from "../models/invoice.schema";
import { AppError } from "../middleware/error.handler";
import { validationResult } from "express-validator";
import { getPagination, paginatedResponse } from "../utils/pagination";

export const getCustomers = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const { search, hasCredit } = req.query;
  const { page, limit, skip } = getPagination(req);
  const filter: any = {};

  if (search) filter.$text = { $search: search as string };
  if (hasCredit === "true") filter.totalCredit = { $gt: 0 };

  const [customers, total] = await Promise.all([
    Customer.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Customer.countDocuments(filter),
  ]);

  res.json(paginatedResponse(customers, total, page, limit));
};

export const getCustomerById = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const customer = await Customer.findById(req.params.id);
  if (!customer) throw new AppError("Customer not found", 404);
  res.json({ success: true, data: customer });
};

export const getCustomerPurchases = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const { page, limit, skip } = getPagination(req);

  const [invoices, total] = await Promise.all([
    Invoice.find({ customer: req.params.id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Invoice.countDocuments({ customer: req.params.id }),
  ]);

  res.json(paginatedResponse(invoices, total, page, limit));
};

export const createCustomer = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, errors: errors.array() });
    return;
  }
  const customer = await Customer.create(req.body);
  res.status(201).json({ success: true, data: customer });
};

export const updateCustomer = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, errors: errors.array() });
    return;
  }

  const { totalCredit, ...updateData } = req.body;

  const customer = await Customer.findByIdAndUpdate(req.params.id, updateData, {
    new: true,
    runValidators: true,
  });
  if (!customer) throw new AppError("Customer not found", 404);
  res.json({ success: true, data: customer });
};

export const deleteCustomer = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const customer = await Customer.findById(req.params.id);
  if (!customer) throw new AppError("Customer not found", 404);

  if (customer.totalCredit > 0) {
    throw new AppError(
      "Cannot delete customer with outstanding credit balance",
      400,
    );
  }

  await customer.deleteOne();
  res.json({ success: true, message: "Customer deleted" });
};

export const payCredit = async (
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
  const customer = await Customer.findById(req.params.id);
  if (!customer) throw new AppError("Customer not found", 404);

  if (amount > customer.totalCredit) {
    throw new AppError(
      `Amount exceeds total credit balance of Rs. ${customer.totalCredit}`,
      400,
    );
  }

  customer.totalCredit = parseFloat((customer.totalCredit - amount).toFixed(2));
  await customer.save();

  res.json({
    success: true,
    data: customer,
    message: `Rs. ${amount} credit paid. Remaining: Rs. ${customer.totalCredit}`,
  });
};

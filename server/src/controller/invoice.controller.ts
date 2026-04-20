import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import Invoice from "../models/invoice.schema";
import Customer from "../models/customer.schema";
import Product from "../models/product.scheme";
import StockMovement from "../models/stockMovement.schema";
import { AppError } from "../middleware/error.handler";
import { validationResult } from "express-validator";
import { getPagination, paginatedResponse } from "../utils/pagination";

// GET /api/invoices
export const getInvoices = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const { customer, paymentType, from, to, search } = req.query;
  const { page, limit, skip } = getPagination(req);
  const filter: any = {};

  if (customer) filter.customer = customer;
  if (paymentType) filter.paymentType = paymentType;
  if (search) filter.invoiceNumber = { $regex: search, $options: "i" };
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from as string);
    if (to) filter.createdAt.$lte = new Date(to as string);
  }

  const [invoices, total] = await Promise.all([
    Invoice.find(filter)
      .populate("customer", "name phone")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Invoice.countDocuments(filter),
  ]);

  res.json(paginatedResponse(invoices, total, page, limit));
};

// GET /api/invoices/:id
export const getInvoiceById = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const invoice = await Invoice.findById(req.params.id).populate(
    "customer",
    "name phone address",
  );
  if (!invoice) throw new AppError("Invoice not found", 404);
  res.json({ success: true, data: invoice });
};

// POST /api/invoices
export const createInvoice = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, errors: errors.array() });
    return;
  }

  const {
    customer,
    customerName,
    items,
    discount,
    paymentType,
    amountPaid,
    note,
  } = req.body;

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // verify customer if provided
    let customerDoc = null;
    let resolvedCustomerName = customerName || "Walk-in Customer";

    if (customer) {
      customerDoc = await Customer.findById(customer).session(session);
      if (!customerDoc) throw new AppError("Customer not found", 404);
      resolvedCustomerName = customerDoc.name;
    }

    // verify all products and calculate totals
    let subtotal = 0;
    const invoiceItems = [];

    for (const item of items) {
      const product = await Product.findById(item.product).session(session);
      if (!product)
        throw new AppError(`Product not found: ${item.product}`, 404);

      if (product.stock < item.qty) {
        throw new AppError(
          `Insufficient stock for ${product.name}. Available: ${product.stock}`,
          400,
        );
      }

      const itemTotal = parseFloat((item.qty * item.unitPrice).toFixed(2));
      subtotal += itemTotal;

      invoiceItems.push({
        product: product._id,
        productName: product.name,
        qty: item.qty,
        unitPrice: item.unitPrice,
        total: itemTotal,
      });
    }

    subtotal = parseFloat(subtotal.toFixed(2));
    const discountAmount = parseFloat((discount || 0).toFixed(2));
    const grandTotal = parseFloat((subtotal - discountAmount).toFixed(2));

    if (grandTotal < 0)
      throw new AppError("Discount cannot exceed subtotal", 400);

    const paid = parseFloat((amountPaid || 0).toFixed(2));
    if (paid > grandTotal)
      throw new AppError("Amount paid cannot exceed grand total", 400);

    const balanceDue = parseFloat((grandTotal - paid).toFixed(2));

    // auto generate invoice number
    const invoiceCount = await Invoice.countDocuments().session(session);
    const invoiceNumber = `INV-${String(invoiceCount + 1).padStart(5, "0")}`;

    // create invoice
    const [invoice] = await Invoice.create(
      [
        {
          invoiceNumber,
          customer: customerDoc?._id,
          customerName: resolvedCustomerName,
          items: invoiceItems,
          subtotal,
          discount: discountAmount,
          grandTotal,
          paymentType,
          amountPaid: paid,
          balanceDue,
          note: note || "",
        },
      ],
      { session },
    );

    // decrease stock + log movement for each item
    for (const item of invoiceItems) {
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
            reason: "sale",
            referenceId: invoice._id,
            referenceModel: "Invoice",
            note: `Sale — ${invoiceNumber}`,
          },
        ],
        { session },
      );
    }

    // update customer credit if balance due
    if (customerDoc && balanceDue > 0) {
      await Customer.findByIdAndUpdate(
        customerDoc._id,
        { $inc: { totalCredit: balanceDue } },
        { session },
      );
    }

    await session.commitTransaction();

    const populatedInvoice = await Invoice.findById(invoice._id).populate(
      "customer",
      "name phone",
    );

    res.status(201).json({ success: true, data: populatedInvoice });
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

// DELETE /api/invoices/:id — only within 24 hours
export const deleteInvoice = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const invoice = await Invoice.findById(req.params.id);
  if (!invoice) throw new AppError("Invoice not found", 404);

  const hoursSinceCreation =
    (Date.now() - invoice.createdAt.getTime()) / (1000 * 60 * 60);

  if (hoursSinceCreation > 24) {
    throw new AppError(
      "Cannot delete invoice older than 24 hours. Contact admin.",
      400,
    );
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // reverse stock for each item
    for (const item of invoice.items) {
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
            reason: "return",
            referenceId: invoice._id,
            referenceModel: "Invoice",
            note: `Invoice ${invoice.invoiceNumber} deleted — stock reversed`,
          },
        ],
        { session },
      );
    }

    // reverse customer credit if there was balance due
    if (invoice.customer && invoice.balanceDue > 0) {
      await Customer.findByIdAndUpdate(
        invoice.customer,
        { $inc: { totalCredit: -invoice.balanceDue } },
        { session },
      );
    }

    await invoice.deleteOne({ session });
    await session.commitTransaction();

    res.json({
      success: true,
      message: "Invoice deleted and stock reversed",
    });
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

// PATCH /api/invoices/:id/pay-credit
export const payInvoiceCredit = async (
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
  const invoice = await Invoice.findById(req.params.id);
  if (!invoice) throw new AppError("Invoice not found", 404);

  if (invoice.balanceDue === 0) {
    throw new AppError("Invoice is already fully paid", 400);
  }

  if (amount > invoice.balanceDue) {
    throw new AppError(
      `Amount exceeds balance due of Rs. ${invoice.balanceDue}`,
      400,
    );
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    invoice.amountPaid = parseFloat((invoice.amountPaid + amount).toFixed(2));
    invoice.balanceDue = parseFloat((invoice.balanceDue - amount).toFixed(2));

    if (invoice.balanceDue === 0) invoice.paymentType = "cash";
    else if (invoice.amountPaid > 0) invoice.paymentType = "partial";

    await invoice.save({ session });

    // reduce customer credit
    if (invoice.customer) {
      await Customer.findByIdAndUpdate(
        invoice.customer,
        { $inc: { totalCredit: -amount } },
        { session },
      );
    }

    await session.commitTransaction();

    res.json({
      success: true,
      data: invoice,
      message: `Rs. ${amount} paid. Remaining balance: Rs. ${invoice.balanceDue}`,
    });
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

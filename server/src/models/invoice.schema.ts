import mongoose, { Document, Schema } from "mongoose";

export interface IInvoiceItem {
  product: mongoose.Types.ObjectId;
  productName: string;
  qty: number;
  unitPrice: number;
  total: number;
}

export interface IInvoice extends Document {
  invoiceNumber: string;
  customer?: mongoose.Types.ObjectId;
  customerName: string;
  items: IInvoiceItem[];
  subtotal: number;
  discount: number;
  grandTotal: number;
  paymentType: "cash" | "credit" | "partial" | "online";
  amountPaid: number;
  balanceDue: number;
  note?: string;
  createdAt: Date;
  updatedAt: Date;
}

const InvoiceItemSchema = new Schema<IInvoiceItem>({
  product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  productName: { type: String, required: true },
  qty: { type: Number, required: true, min: 1 },
  unitPrice: { type: Number, required: true, min: 0 },
  total: { type: Number, required: true, min: 0 },
});

const InvoiceSchema = new Schema<IInvoice>(
  {
    invoiceNumber: { type: String, required: true, unique: true, trim: true },
    customer: { type: Schema.Types.ObjectId, ref: "Customer" },
    customerName: {
      type: String,
      required: true,
      default: "Walk-in Customer",
      trim: true,
    },
    items: { type: [InvoiceItemSchema], required: true },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    grandTotal: { type: Number, required: true, min: 0 },
    paymentType: {
      type: String,
      enum: ["cash", "credit", "partial", "online"],
      required: true,
    },
    amountPaid: { type: Number, default: 0, min: 0 },
    balanceDue: { type: Number, default: 0, min: 0 },
    note: { type: String, default: "", trim: true },
  },
  { timestamps: true },
);

InvoiceSchema.index({ createdAt: -1 });
InvoiceSchema.index({ customer: 1 });
InvoiceSchema.index({ paymentType: 1 });

export default mongoose.model<IInvoice>("Invoice", InvoiceSchema);

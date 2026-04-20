import mongoose, { Document, Schema } from "mongoose";

export interface IPurchaseItem {
  product: mongoose.Types.ObjectId;
  productName: string;
  qty: number;
  unitPrice: number;
  total: number;
}

export interface IPurchase extends Document {
  supplier: mongoose.Types.ObjectId;
  supplierName: string;
  items: IPurchaseItem[];
  totalAmount: number;
  paymentType: "cash" | "credit" | "partial" | "online";
  amountPaid: number;
  balanceDue: number;
  note?: string;
  deliveredAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PurchaseItemSchema = new Schema<IPurchaseItem>({
  product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  productName: { type: String, required: true },
  qty: { type: Number, required: true, min: 1 },
  unitPrice: { type: Number, required: true, min: 0 },
  total: { type: Number, required: true, min: 0 },
});

const PurchaseSchema = new Schema<IPurchase>(
  {
    supplier: { type: Schema.Types.ObjectId, ref: "Supplier", required: true },
    supplierName: { type: String, required: true, trim: true },
    items: { type: [PurchaseItemSchema], required: true },
    totalAmount: { type: Number, required: true, min: 0 },
    paymentType: {
      type: String,
      enum: ["cash", "credit", "partial", "online"],
      required: true,
    },
    amountPaid: { type: Number, default: 0, min: 0 },
    balanceDue: { type: Number, default: 0, min: 0 },
    note: { type: String, default: "", trim: true },
    deliveredAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

PurchaseSchema.index({ supplier: 1 });
PurchaseSchema.index({ createdAt: -1 });
PurchaseSchema.index({ paymentType: 1 });

export default mongoose.model<IPurchase>("Purchase", PurchaseSchema);

import mongoose, { Document, Schema } from "mongoose";

export interface IStockMovement extends Document {
  product: mongoose.Types.ObjectId;
  productName: string;
  type: "in" | "out";
  qty: number;
  reason: "sale" | "purchase" | "adjustment" | "return";
  referenceId?: mongoose.Types.ObjectId;
  referenceModel?: "Invoice" | "Purchase";
  note?: string;
  createdAt: Date;
}

const StockMovementSchema = new Schema<IStockMovement>(
  {
    product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    productName: { type: String, required: true },
    type: { type: String, enum: ["in", "out"], required: true },
    qty: { type: Number, required: true, min: 1 },
    reason: {
      type: String,
      enum: ["sale", "purchase", "adjustment", "return"],
      required: true,
    },
    referenceId: { type: Schema.Types.ObjectId, refPath: "referenceModel" },
    referenceModel: {
      type: String,
      enum: ["Invoice", "Purchase"],
    },
    note: { type: String, default: "", trim: true },
  },
  { timestamps: true },
);

StockMovementSchema.index({ product: 1, createdAt: -1 });
StockMovementSchema.index({ reason: 1 });
StockMovementSchema.index({ referenceId: 1 });
StockMovementSchema.index({ type: 1 });

export default mongoose.model<IStockMovement>(
  "StockMovement",
  StockMovementSchema,
);

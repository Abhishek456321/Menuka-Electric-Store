import mongoose, { Document, Schema } from "mongoose";

export interface ISupplier extends Document {
  name: string;
  phone: string;
  address?: string;
  email?: string;
  totalCredit: number;
  createdAt: Date;
  updatedAt: Date;
}

const SupplierSchema = new Schema<ISupplier>(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, unique: true, trim: true },
    address: { type: String, default: "", trim: true },
    email: {
      type: String,
      default: "",
      trim: true,
      lowercase: true,
      match: [
        /^$|^\S+@\S+\.\S+$/, // allows empty string OR valid email
        "Invalid email format",
      ],
    },
    totalCredit: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

SupplierSchema.index({ name: "text" });

export default mongoose.model<ISupplier>("Supplier", SupplierSchema);

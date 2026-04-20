import mongoose, { Document, Schema } from "mongoose";

export interface ICustomer extends Document {
  name: string;
  phone: string;
  address?: string;
  totalCredit: number;
  createdAt: Date;
  updatedAt: Date;
}

const CustomerSchema = new Schema<ICustomer>(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, unique: true, trim: true },
    address: { type: String, default: "", trim: true },
    totalCredit: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

CustomerSchema.index({ name: "text" });

export default mongoose.model<ICustomer>("Customer", CustomerSchema);

import mongoose, { Document, Schema } from "mongoose";

export interface IProduct extends Document {
  name: string;
  category: string;
  brand: string;
  unit: string;
  buyingPrice: number;
  sellingPrice: number;
  stock: number;
  lowStockThreshold: number;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ProductSchema = new Schema<IProduct>(
  {
    name: { type: String, required: true, unique: true, trim: true },
    category: { type: String, required: true, trim: true },
    brand: { type: String, default: "", trim: true },
    unit: { type: String, required: true, default: "pcs" },
    buyingPrice: { type: Number, required: true, min: 0 },
    sellingPrice: { type: Number, required: true, min: 0 },
    stock: { type: Number, required: true, default: 0, min: 0 },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
    description: { type: String, default: "", trim: true },
  },
  { timestamps: true },
);

ProductSchema.index({ category: 1 });
ProductSchema.index({ name: "text" });
ProductSchema.index({ stock: 1 });

export default mongoose.model<IProduct>("Product", ProductSchema);

// name: { type: String, required: true, unique: true, trim: true },
// category: { type: String, required: true, trim: true },
// brand: { type: String, default: "", trim: true },
// unit: { type: String, required: true, default: "pcs" },
// buyingPrice: { type: Number, required: true, min: 0 },
// sellingPrice: { type: Number, required: true, min: 0 },
// stock: { type: Number, required: true, default: 0, min: 0 },
// lowStockThreshold: { type: Number, default: 5, min: 0 },
// description: { type: String, default: "", trim: true },

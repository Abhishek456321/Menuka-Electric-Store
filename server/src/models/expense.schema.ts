import mongoose, { Document, Schema } from "mongoose";

export interface IExpense extends Document {
  title: string;
  category: "rent" | "electricity" | "salary" | "transport" | "misc";
  amount: number;
  note?: string;
  date: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ExpenseSchema = new Schema<IExpense>(
  {
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      required: true,
      enum: ["rent", "electricity", "salary", "transport", "misc"],
    },
    amount: { type: Number, required: true, min: 0 },
    note: { type: String, default: "", trim: true },
    date: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

ExpenseSchema.index({ category: 1 });
ExpenseSchema.index({ date: -1 });

export default mongoose.model<IExpense>("Expense", ExpenseSchema);

import express, { Request, Response } from "express";
import cors from "cors";
import dotenv from "dotenv";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import mongoose from "mongoose";
import connectDB from "./config/database.connection";
import { errorHandler } from "./middleware/error.handler";

// routes
import authRoutes from "./routes/auth.routes";
import productRoutes from "./routes/product.routes";
import customerRoutes from "./routes/customer.routes";
import supplierRoutes from "./routes/supplier.routes";
import purchaseRoutes from "./routes/purchase.routes";
import invoiceRoutes from "./routes/invoice.routes";
import expenseRoutes from "./routes/expense.routes";
import reportRoutes from "./routes/report.routes";
import AdminSeeder from "./utils/seeder";

dotenv.config();

const app = express();
const PORT = process.env.SERVER_PORT || 5000;

// security middleware
app.use(helmet());

// cors
const allowedOrigins = (
  process.env.CLIENT_URL || "http://localhost:3000"
).split(",");

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
  }),
);

// logging
if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

// body parsing
app.use(express.json({ limit: "10kb" })); // limit body size
app.use(express.urlencoded({ extended: true }));

// rate limiting
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // max 10 login attempts
  message: { success: false, message: "Too many attempts, try again later" },
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { success: false, message: "Too many requests, please slow down" },
});

app.use("/api/auth", authLimiter);
app.use("/api", apiLimiter);

// health check
app.get("/api/health", (req: Request, res: Response) => {
  res.json({
    success: true,
    message: "Electric store API is running",
    environment: process.env.NODE_ENV,
    uptime: Math.floor(process.uptime()),
    dbStatus:
      mongoose.connection.readyState === 1 ? "connected" : "disconnected",
  });
});

// routes
app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/suppliers", supplierRoutes);
app.use("/api/purchases", purchaseRoutes);
app.use("/api/invoices", invoiceRoutes);
app.use("/api/expenses", expenseRoutes);
app.use("/api/reports", reportRoutes);
// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

// central error handler
app.use(errorHandler);

// start server
const startServer = async (): Promise<void> => {
  await connectDB();
  await AdminSeeder();
  const server = app.listen(PORT, () => {
    console.log(
      ` ✅ Server running in ${process.env.NODE_ENV} mode on port ${PORT} 🚀`,
    );
  });

  // handle unhandled promise rejections
  process.on("unhandledRejection", (err: Error) => {
    console.error("Unhandled Rejection:", err.message);
    server.close(() => process.exit(1));
  });

  // handle uncaught exceptions
  process.on("uncaughtException", (err: Error) => {
    console.error("Uncaught Exception:", err.message);
    process.exit(1);
  });

  // graceful shutdown — AWS/Docker sends SIGTERM before stopping
  process.on("SIGTERM", () => {
    console.log("SIGTERM received. Shutting down gracefully...");
    server.close(async () => {
      await mongoose.connection.close();
      console.log("MongoDB connection closed.");
      process.exit(0);
    });
  });
};

startServer();

export default app;

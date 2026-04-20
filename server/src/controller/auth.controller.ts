import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import Admin from "../models/admin.schema";
import { AppError } from "../middleware/error.handler";
import { validationResult } from "express-validator";

const generateToken = (id: string, email: string): string => {
  return jwt.sign({ id, email }, process.env.JWT_SECRET as string, {
    expiresIn: "7d",
  });
};

export const register = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, errors: errors.array() });
    return;
  }

  const { name, email, password } = req.body;

  const existingAdmin = await Admin.findOne({ email });
  if (existingAdmin) throw new AppError("Email already registered", 400);

  const hashedPassword = await bcrypt.hash(password, 12);
  const admin = await Admin.create({ name, email, password: hashedPassword });
  const token = generateToken(admin._id.toString(), admin.email);

  res.status(201).json({
    success: true,
    token,
    data: { id: admin._id, name: admin.name, email: admin.email },
  });
};

export const login = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, errors: errors.array() });
    return;
  }

  const { email, password } = req.body;

  const admin = await Admin.findOne({ email });
  if (!admin) throw new AppError("Invalid email or password", 401);

  const isMatch = await bcrypt.compare(password, admin.password);
  if (!isMatch) throw new AppError("Invalid email or password", 401);

  const token = generateToken(admin._id.toString(), admin.email);

  res.json({
    success: true,
    token,
    data: { id: admin._id, name: admin.name, email: admin.email },
  });
};

export const getMe = async (
  req: any,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const admin = await Admin.findById(req.admin.id).select("-password");
  if (!admin) throw new AppError("Admin not found", 404);
  res.json({ success: true, data: admin });
};

import { Router } from "express";
import { register, login, getMe } from "../controller/auth.controller";
import { protect } from "../middleware/auth.middleware";
import asyncCatch from "../utils/asyncHandler";
import { validateLogin, validateRegister } from "../validation/auth.validation";

const router = Router();

router.post("/register", validateRegister, asyncCatch(register));
router.post("/login", validateLogin, asyncCatch(login));
router.get("/me", protect, asyncCatch(getMe));

export default router;

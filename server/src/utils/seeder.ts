import bcrypt from "bcryptjs";
import Admin from "../models/admin.schema";

const AdminSeeder = async () => {
  const adminExists = await Admin.findOne({ email: "admin@gmail.com" });
  if (adminExists) return;

  const hashedPassword = await bcrypt.hash("Password@123", 12);

  await Admin.create({
    name: "admin",
    email: "admin@gmail.com",
    password: hashedPassword,
  });
  console.log("Admin created");
};

export default AdminSeeder;

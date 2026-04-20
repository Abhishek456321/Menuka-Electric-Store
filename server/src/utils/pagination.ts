import { Request } from "express";

export const getPagination = (req: Request) => {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(100, parseInt(req.query.limit as string) || 20);
  const skip = (page - 1) * limit;
  return { page, limit, skip };
};

export const paginatedResponse = (
  data: any[],
  total: number,
  page: number,
  limit: number,
) => ({
  success: true,
  data,
  pagination: {
    total,
    page,
    pages: Math.ceil(total / limit),
    limit,
  },
});

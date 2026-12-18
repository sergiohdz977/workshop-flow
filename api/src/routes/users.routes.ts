import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { Role } from "../generated/prisma/enums";
import { prisma } from "../lib/prisma";
import { requireRole } from "../middlewares/auth";

export const usersRouter = Router();

const createUserSchema = z.object({
  username: z.string().trim().min(3).max(50),
  password: z.string().min(8),
  role: z.nativeEnum(Role),
});

const activeSchema = z.object({
  isActive: z.boolean(),
});

const resetPasswordSchema = z.object({
  password: z.string().min(8),
});

const userSelect = {
  id: true,
  username: true,
  role: true,
  isActive: true,
  mustChangePassword: true,
  createdAt: true,
  updatedAt: true,
} as const;

usersRouter.post("/", requireRole(Role.ADMIN), async (req, res) => {
  const parsed = createUserSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: "INVALID_BODY",
      message: "Datos invÃ¡lidos para crear usuario.",
    });
    return;
  }

  const existing = await prisma.user.findUnique({
    where: { username: parsed.data.username },
  });

  if (existing) {
    res.status(409).json({
      error: "USERNAME_TAKEN",
      message: "El nombre de usuario ya existe.",
    });
    return;
  }

  const user = await prisma.user.create({
    data: {
      username: parsed.data.username,
      passwordHash: await bcrypt.hash(parsed.data.password, 10),
      role: parsed.data.role,
      isActive: true,
      mustChangePassword: true,
    },
    select: userSelect,
  });

  res.status(201).json({ user });
});

usersRouter.get("/", requireRole(Role.ADMIN), async (_req, res) => {
  const users = await prisma.user.findMany({
    select: userSelect,
    orderBy: { createdAt: "asc" },
  });

  res.json({ users });
});

usersRouter.patch("/:id/active", requireRole(Role.ADMIN), async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ error: "INVALID_ID", message: "ID invÃ¡lido." });
    return;
  }

  const parsed = activeSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: "INVALID_BODY",
      message: "Datos invÃ¡lidos para actualizar estado.",
    });
    return;
  }

  const existing = await prisma.user.findUnique({ where: { id } });

  if (!existing) {
    res.status(404).json({ error: "USER_NOT_FOUND", message: "Usuario no encontrado." });
    return;
  }

  const user = await prisma.user.update({
    where: { id },
    data: { isActive: parsed.data.isActive },
    select: userSelect,
  });

  res.json({ user });
});

usersRouter.post("/:id/reset-password", requireRole(Role.ADMIN), async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ error: "INVALID_ID", message: "ID invÃ¡lido." });
    return;
  }

  const parsed = resetPasswordSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: "INVALID_BODY",
      message: "La contraseÃ±a temporal debe tener al menos 8 caracteres.",
    });
    return;
  }

  const existing = await prisma.user.findUnique({ where: { id } });

  if (!existing) {
    res.status(404).json({ error: "USER_NOT_FOUND", message: "Usuario no encontrado." });
    return;
  }

  const user = await prisma.user.update({
    where: { id },
    data: {
      passwordHash: await bcrypt.hash(parsed.data.password, 10),
      mustChangePassword: true,
    },
    select: userSelect,
  });

  res.json({ user });
});


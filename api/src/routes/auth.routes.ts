import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { signAuthToken } from "../lib/auth";
import { prisma } from "../lib/prisma";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth";

export const authRouter = Router();

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

authRouter.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: "INVALID_BODY",
      message: "Usuario y contraseña son obligatorios.",
    });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { username: parsed.data.username },
  });

  if (!user || !user.isActive || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    res.status(401).json({
      error: "INVALID_CREDENTIALS",
      message: "Usuario o contraseña incorrectos.",
    });
    return;
  }

  const authUser = { id: user.id, username: user.username, role: user.role };

  res.json({
    token: signAuthToken(authUser),
    user: { ...authUser, mustChangePassword: user.mustChangePassword },
  });
});

authRouter.post("/change-password", requireAuth, async (req, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: "INVALID_BODY",
      message: "La contraseña nueva debe tener al menos 8 caracteres.",
    });
    return;
  }

  const authUser = (req as AuthenticatedRequest).authUser;
  const user = await prisma.user.findUnique({ where: { id: authUser.id } });

  if (!user || !user.isActive) {
    res.status(401).json({ error: "UNAUTHORIZED", message: "Debes iniciar sesión." });
    return;
  }

  const isCurrentPasswordValid = await bcrypt.compare(
    parsed.data.currentPassword,
    user.passwordHash,
  );

  if (!isCurrentPasswordValid) {
    res.status(401).json({
      error: "INVALID_CREDENTIALS",
      message: "Contraseña actual incorrecta.",
    });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash, mustChangePassword: false },
    select: { id: true, username: true, role: true, mustChangePassword: true },
  });

  const nextAuthUser = {
    id: updatedUser.id,
    username: updatedUser.username,
    role: updatedUser.role,
  };

  res.json({
    token: signAuthToken(nextAuthUser),
    user: { ...nextAuthUser, mustChangePassword: updatedUser.mustChangePassword },
  });
});

authRouter.get("/me", requireAuth, (req, res) => {
  const authUser = (req as AuthenticatedRequest).authUser;
  res.json({ user: authUser });
});

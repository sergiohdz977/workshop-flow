import type { NextFunction, Request, Response } from "express";
import type { Role } from "../generated/prisma/enums";
import { verifyAuthToken, type AuthenticatedUser } from "../lib/auth";
import { prisma } from "../lib/prisma";

export type AuthenticatedRequest = Request & { authUser: AuthenticatedUser };

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;

  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ error: "UNAUTHORIZED", message: "Debes iniciar sesión." });
    return;
  }

  try {
    const payload = verifyAuthToken(header.slice(7));
    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      select: {
        id: true,
        username: true,
        role: true,
        isActive: true,
        mustChangePassword: true,
      },
    });

    if (!user || !user.isActive) {
      res.status(401).json({ error: "UNAUTHORIZED", message: "Debes iniciar sesión." });
      return;
    }

    (req as AuthenticatedRequest).authUser = {
      id: user.id,
      username: user.username,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
    };

    next();
  } catch {
    res.status(401).json({ error: "UNAUTHORIZED", message: "Debes iniciar sesión." });
  }
}

export function requirePasswordChanged(req: Request, res: Response, next: NextFunction): void {
  const authUser = (req as AuthenticatedRequest).authUser;

  if (!authUser) {
    res.status(401).json({ error: "UNAUTHORIZED", message: "Debes iniciar sesión." });
    return;
  }

  if (authUser.mustChangePassword) {
    res.status(403).json({
      error: "PASSWORD_CHANGE_REQUIRED",
      message: "Debes cambiar tu contraseña antes de continuar.",
    });
    return;
  }

  next();
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authUser = (req as AuthenticatedRequest).authUser;

    if (!authUser || !roles.includes(authUser.role)) {
      res.status(403).json({ error: "FORBIDDEN", message: "No tienes permiso para esta acción." });
      return;
    }

    next();
  };
}

import { config as loadEnv } from "dotenv";
import jwt from "jsonwebtoken";
import type { Role } from "../generated/prisma/enums";

loadEnv();

const configuredSecret = process.env.JWT_SECRET;

if (!configuredSecret) {
  throw new Error("JWT_SECRET is not configured");
}

const secret: string = configuredSecret;

export type AuthUser = {
  id: number;
  username: string;
  role: Role;
};

export type AuthenticatedUser = AuthUser & {
  mustChangePassword: boolean;
};

export function signAuthToken(user: AuthUser): string {
  return jwt.sign(
    { sub: user.id, username: user.username, role: user.role },
    secret,
    { expiresIn: "8h" },
  );
}

export function verifyAuthToken(token: string): AuthUser {
  const payload = jwt.verify(token, secret);

  if (typeof payload === "string") {
    throw new Error("Invalid token");
  }

  const value = payload as Record<string, unknown>;

  if (
    typeof value.sub !== "number" ||
    typeof value.username !== "string" ||
    (value.role !== "ADMIN" && value.role !== "MECHANIC")
  ) {
    throw new Error("Invalid token");
  }

  return {
    id: value.sub,
    username: value.username,
    role: value.role,
  };
}

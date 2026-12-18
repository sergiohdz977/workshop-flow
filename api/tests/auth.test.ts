import assert from "node:assert/strict";
import type { Server } from "node:http";
import { after, before, test } from "node:test";
import bcrypt from "bcryptjs";
import { config as loadEnv } from "dotenv";

loadEnv();

if (!process.env.DATABASE_URL_TEST) {
  throw new Error("DATABASE_URL_TEST is not configured");
}

process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;

type AppModule = typeof import("../src/app");
type PrismaModule = typeof import("../src/lib/prisma");

let app: AppModule["app"];
let prisma: PrismaModule["prisma"];
let server: Server | undefined;
let baseUrl = "";

const jsonHeaders = { "content-type": "application/json" };
const authHeaders = (token: string) => ({ authorization: `Bearer ${token}` });
const authJsonHeaders = (token: string) => ({ ...jsonHeaders, ...authHeaders(token) });

before(async () => {
  const appModule = await import("../src/app");
  const prismaModule = await import("../src/lib/prisma");

  app = appModule.app;
  prisma = prismaModule.prisma;

  await prisma.user.deleteMany({
    where: { username: { startsWith: "tmp_admin_" } },
  });

  app.get("/_test/protected", (_req, res) => {
    res.json({ ok: true });
  });

  server = app.listen(0);
  const address = server.address();
  assert.ok(address && typeof address === "object");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  const currentServer = server;

  if (currentServer) {
    currentServer.closeAllConnections();
    await new Promise<void>((resolve) => currentServer.close(() => resolve()));
  }

  if (prisma) {
    await prisma.user.deleteMany({
      where: { username: { startsWith: "tmp_admin_" } },
    });
    await prisma.$disconnect();
  }
});

test("password change flow", async () => {
  const username = `tmp_admin_${Date.now()}`;
  const temporaryPassword = "temporal-123";
  const newPassword = "nueva-pass-123";

  const user = await prisma.user.create({
    data: {
      username,
      passwordHash: await bcrypt.hash(temporaryPassword, 10),
      role: "ADMIN",
      mustChangePassword: true,
    },
  });

  try {
    const login = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ username, password: temporaryPassword }),
    });
    assert.equal(login.status, 200);
    const loginBody = await login.json();
    assert.equal(loginBody.user.mustChangePassword, true);
    assert.equal(typeof loginBody.token, "string");
    const token = loginBody.token as string;

    const me = await fetch(`${baseUrl}/auth/me`, { headers: authHeaders(token) });
    assert.equal(me.status, 200);
    const meBody = await me.json();
    assert.equal(meBody.user.mustChangePassword, true);

    const blocked = await fetch(`${baseUrl}/_test/protected`, {
      headers: authHeaders(token),
    });
    assert.equal(blocked.status, 403);
    const blockedBody = await blocked.json();
    assert.equal(blockedBody.error, "PASSWORD_CHANGE_REQUIRED");

    const wrongCurrent = await fetch(`${baseUrl}/auth/change-password`, {
      method: "POST",
      headers: authJsonHeaders(token),
      body: JSON.stringify({ currentPassword: "wrong", newPassword }),
    });
    assert.equal(wrongCurrent.status, 401);

    const shortPassword = await fetch(`${baseUrl}/auth/change-password`, {
      method: "POST",
      headers: authJsonHeaders(token),
      body: JSON.stringify({ currentPassword: temporaryPassword, newPassword: "corta7" }),
    });
    assert.equal(shortPassword.status, 400);

    const changed = await fetch(`${baseUrl}/auth/change-password`, {
      method: "POST",
      headers: authJsonHeaders(token),
      body: JSON.stringify({ currentPassword: temporaryPassword, newPassword }),
    });
    assert.equal(changed.status, 200);
    const changedBody = await changed.json();
    assert.equal(changedBody.user.mustChangePassword, false);
    assert.equal(typeof changedBody.token, "string");
    const newToken = changedBody.token as string;

    const allowed = await fetch(`${baseUrl}/_test/protected`, {
      headers: authHeaders(newToken),
    });
    assert.equal(allowed.status, 200);

    const oldLogin = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ username, password: temporaryPassword }),
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ username, password: newPassword }),
    });
    assert.equal(newLogin.status, 200);
    const newLoginBody = await newLogin.json();
    assert.equal(newLoginBody.user.mustChangePassword, false);
  } finally {
    await prisma.user.delete({ where: { id: user.id } });
  }
});

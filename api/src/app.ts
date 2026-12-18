import express from "express";
import { requireAuth, requirePasswordChanged } from "./middlewares/auth";
import { authRouter } from "./routes/auth.routes";
import { ordersRouter } from "./routes/orders.routes";
import { usersRouter } from "./routes/users.routes";

export const app = express();

app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/auth", authRouter);

app.use(requireAuth, requirePasswordChanged);
app.use("/users", usersRouter);
app.use("/orders", ordersRouter);

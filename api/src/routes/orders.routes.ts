import { Router } from "express";
import { z } from "zod";
import { HistoryEventType, Role, WorkOrderStatus } from "../generated/prisma/enums";
import { prisma } from "../lib/prisma";
import { requireRole, type AuthenticatedRequest } from "../middlewares/auth";

export const ordersRouter = Router();

const createOrderSchema = z.object({
  customerName: z.string().trim().min(1),
  customerPhone: z.string().trim().min(1),
  vehiclePlate: z.string().trim().min(1),
  vehicleBrand: z.string().trim().min(1),
  vehicleModel: z.string().trim().min(1),
  vehicleYear: z.number().int().min(1900).max(2100).optional(),
  reportedProblem: z.string().trim().min(1),
});

const orderSelect = {
  id: true,
  orderNumber: true,
  customerName: true,
  customerPhone: true,
  vehiclePlate: true,
  vehicleBrand: true,
  vehicleModel: true,
  vehicleYear: true,
  reportedProblem: true,
  status: true,
  priority: true,
  deliveredAt: true,
  cancellationReason: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
  assignments: {
    select: {
      mechanic: { select: { id: true, username: true } },
      assignedAt: true,
    },
  },
} as const;

ordersRouter.post("/", requireRole(Role.ADMIN), async (req, res) => {
  const parsed = createOrderSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: "INVALID_BODY",
      message: "Datos inválidos para crear la orden.",
    });
    return;
  }

  const authUser = (req as AuthenticatedRequest).authUser;

  const order = await prisma.$transaction(async (tx) => {
    const created = await tx.workOrder.create({
      data: {
        orderNumber: `TMP-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        customerName: parsed.data.customerName,
        customerPhone: parsed.data.customerPhone,
        vehiclePlate: parsed.data.vehiclePlate,
        vehicleBrand: parsed.data.vehicleBrand,
        vehicleModel: parsed.data.vehicleModel,
        vehicleYear: parsed.data.vehicleYear,
        reportedProblem: parsed.data.reportedProblem,
        status: WorkOrderStatus.RECEIVED,
        createdById: authUser.id,
      },
    });

    const orderNumber = `OT-${String(created.id).padStart(6, "0")}`;

    await tx.orderHistoryEvent.create({
      data: {
        orderId: created.id,
        actorId: authUser.id,
        type: HistoryEventType.CREATED,
        detail: { orderNumber, status: WorkOrderStatus.RECEIVED },
      },
    });

    return tx.workOrder.update({
      where: { id: created.id },
      data: { orderNumber },
      select: orderSelect,
    });
  });

  res.status(201).json({ order });
});

ordersRouter.get("/", async (req, res) => {
  const authUser = (req as AuthenticatedRequest).authUser;

  const orders = await prisma.workOrder.findMany({
    where:
      authUser.role === Role.ADMIN
        ? {}
        : { assignments: { some: { mechanicId: authUser.id } } },
    select: orderSelect,
    orderBy: { createdAt: "desc" },
  });

  res.json({ orders });
});

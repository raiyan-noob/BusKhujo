import express from "express";
import { ObjectId } from "mongodb";
import { AppError } from "../../middlewares/errorHandler.js";
import { v, validateRequest } from "../../middlewares/validate.js";

function toUserLookupId(id) {
  if (typeof id === "string" && /^[a-fA-F0-9]{24}$/.test(id)) {
    return { $in: [id, new ObjectId(id)] };
  }
  return id;
}

function projectUserProfile(user) {
  return {
    id: String(user._id ?? user.id),
    name: user.name ?? user.fullName ?? "",
    email: user.email,
    phone: user.phone ?? null,
    role: user.role,
    preferredLocale: user.preferredLocale || "en",
    status: user.status || "ACTIVE",
  };
}

const updateProfileSchema = {
  body: v.object({
    name: v.string({ required: false, min: 2, max: 120 }),
    phone: v.bdPhone({ required: false }),
    preferredLocale: v.enum(["en", "bn"], { required: false }),
  }),
};

/**
 * Creates `/api/v1/users` profile routes protected by `requireAuth`.
 *
 * @param {{ db: import("mongodb").Db, requireAuth: import("express").RequestHandler }} deps
 */
export function createProfileRouter({ db, requireAuth }) {
  const router = express.Router();

  router.get("/me", requireAuth, async (req, res, next) => {
    try {
      const userDoc = await db.collection("users").findOne({
        _id: toUserLookupId(req.user.id),
      });
      if (!userDoc) {
        throw new AppError("User not found", { statusCode: 404, code: "USER_NOT_FOUND" });
      }
      res.status(200).json({ ok: true, user: projectUserProfile(userDoc) });
    } catch (err) {
      next(err);
    }
  });

  router.patch("/me", requireAuth, validateRequest(updateProfileSchema), async (req, res, next) => {
    try {
      const { name, phone, preferredLocale } = req.validated.body;
      const updates = { updatedAt: new Date() };

      if (name !== undefined) updates.name = name;
      if (phone !== undefined) updates.phone = phone;
      if (preferredLocale !== undefined) updates.preferredLocale = preferredLocale;

      if (Object.keys(updates).length === 1) {
        throw new AppError("At least one updatable field must be provided", {
          statusCode: 400,
          code: "EMPTY_UPDATE",
        });
      }

      const result = await db.collection("users").findOneAndUpdate(
        { _id: toUserLookupId(req.user.id) },
        { $set: updates },
        { returnDocument: "after" }
      );

      if (!result) {
        throw new AppError("User not found", { statusCode: 404, code: "USER_NOT_FOUND" });
      }

      res.status(200).json({ ok: true, user: projectUserProfile(result) });
    } catch (err) {
      if (err?.code === 11000) {
        return next(
          new AppError("Phone number is already registered to another account", {
            statusCode: 409,
            code: "DUPLICATE_PHONE",
          })
        );
      }
      next(err);
    }
  });

  return router;
}

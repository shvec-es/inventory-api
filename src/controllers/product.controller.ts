import type { RequestHandler } from "express";
import { ApiError } from "../api-error.js";
import type { Db } from "../db/client.js";
import {
  changeProduct,
  createProduct,
  findProduct,
  listProducts,
  newProductSchema,
  productChangesSchema,
  SkuTakenError,
  UnitLockedError,
} from "../services/product.service.js";
import { parseBody } from "./parse-body.js";
import { parseId } from "./parse-id.js";

export function getProducts(db: Db): RequestHandler {
  return (_req, res) => {
    res.status(200).json(listProducts(db));
  };
}

export function getProduct(db: Db): RequestHandler {
  return (req, res) => {
    const id = parseId(req);
    const product = findProduct(db, id);
    if (!product) {
      throw productNotFound(id);
    }
    res.status(200).json(product);
  };
}

export function postProduct(db: Db): RequestHandler {
  return (req, res) => {
    const newProduct = parseBody(newProductSchema, req);
    try {
      res.status(201).json(createProduct(db, newProduct));
    } catch (error) {
      if (error instanceof SkuTakenError) {
        throw new ApiError(409, "SKU_TAKEN", error.message);
      }
      throw error;
    }
  };
}

export function patchProduct(db: Db): RequestHandler {
  return (req, res) => {
    const id = parseId(req);
    const changes = parseBody(productChangesSchema, req);
    try {
      const product = changeProduct(db, id, changes);
      if (!product) {
        throw productNotFound(id);
      }
      res.status(200).json(product);
    } catch (error) {
      if (error instanceof SkuTakenError) {
        throw new ApiError(409, "SKU_TAKEN", error.message);
      }
      if (error instanceof UnitLockedError) {
        throw new ApiError(409, "UNIT_LOCKED", error.message);
      }
      throw error;
    }
  };
}

export function productNotFound(id: number): ApiError {
  return new ApiError(404, "PRODUCT_NOT_FOUND", `No Product has the id ${id}`);
}

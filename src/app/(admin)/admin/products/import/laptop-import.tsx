"use client";

import { useState } from "react";
import Link from "next/link";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { uploadPhoto } from "@/lib/client/photo-upload";
import { requestUploadAction, completeUploadAction } from "../../media/_actions";
import { saveBasicInfoAction, savePhotosAction, saveSeoAction, saveSpecsAction } from "../_actions";

const specSchema = z.object({
  key: z.string().min(1).max(80),
  label: z.string().min(1).max(120),
  valueText: z.string().max(300).optional(),
  valueNumber: z.number().finite().optional(),
  unit: z.string().max(20).optional(),
  group: z.string().max(60).optional(),
});

const productSchema = z.object({
  name: z.string().min(1).max(300),
  brand: z.string().min(1).max(80),
  sku: z.string().min(1).max(40),
  shortTitle: z.string().max(70),
  description: z.string().max(4000),
  metaTitle: z.string().max(70),
  metaDescription: z.string().max(200),
  specs: z.array(specSchema).max(60),
  supplierWarrantyMonths: z.number().int().min(0).max(120).nullable(),
  photoName: z.string().regex(/^[a-z0-9-]+\.webp$/i),
  photoBase64: z.string().min(1).max(2_000_000).regex(/^[A-Za-z0-9+/]+={0,2}$/),
});

const bundleSchema = z.object({
  version: z.literal(1),
  products: z.array(productSchema).min(1).max(20),
});

type Product = z.infer<typeof productSchema>;
type ImportRow = {
  product: Product;
  price: string;
  stock: string;
  warranty: string;
  message?: string;
  draftId?: string;
  complete?: boolean;
};

function makePhoto(product: Product): File {
  const bytes = Uint8Array.from(atob(product.photoBase64), (char) => char.charCodeAt(0));
  if (
    bytes.length < 12 ||
    String.fromCharCode(...bytes.slice(0, 4)) !== "RIFF" ||
    String.fromCharCode(...bytes.slice(8, 12)) !== "WEBP"
  ) {
    throw new Error("The attached photo is not a WebP image.");
  }
  return new File([bytes], product.photoName, { type: "image/webp" });
}

function commercialValues(row: ImportRow) {
  const pricePaisa = Math.round(Number(row.price) * 100);
  const stockQuantity = Number(row.stock);
  const warrantyMonths = row.warranty === "" ? undefined : Number(row.warranty);
  if (
    !/^\d+(\.\d{1,2})?$/.test(row.price) ||
    !Number.isSafeInteger(pricePaisa) ||
    pricePaisa <= 0 ||
    pricePaisa > 1_000_000_000
  ) {
    throw new Error("Enter the actual selling price in rupees.");
  }
  if (!/^\d+$/.test(row.stock) || !Number.isSafeInteger(stockQuantity) || stockQuantity > 100_000) {
    throw new Error("Enter the actual number in stock (zero is allowed).");
  }
  if (
    warrantyMonths !== undefined &&
    (!/^\d+$/.test(row.warranty) || warrantyMonths < 0 || warrantyMonths > 120)
  ) {
    throw new Error("Enter the confirmed warranty in months, or leave it blank.");
  }
  return { pricePaisa, stockQuantity, warrantyMonths };
}

interface Props {
  brands: { id: string; name: string }[];
  categoryId: string;
}

export function LaptopImport({ brands, categoryId }: Props) {
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load(file: File) {
    setError("");
    setRows([]);
    try {
      if (file.size > 12_000_000) throw new Error("The file is too large.");
      const parsed = bundleSchema.parse(JSON.parse(await file.text()));
      const codes = parsed.products.map((product) => product.sku.toUpperCase());
      if (new Set(codes).size !== codes.length) throw new Error("Repeated product codes.");
      for (const product of parsed.products) makePhoto(product);
      setRows(
        parsed.products.map((product) => ({ product, price: "", stock: "", warranty: "" })),
      );
    } catch {
      setError("That is not a valid laptop import file. Choose the original prepared JSON file.");
    }
  }

  function update(sku: string, patch: Partial<ImportRow>) {
    setRows((current) =>
      current.map((row) => (row.product.sku === sku ? { ...row, ...patch } : row)),
    );
  }

  async function importRows() {
    setError("");
    const pending = rows.filter((row) => !row.draftId);
    try {
      for (const row of pending) {
        commercialValues(row);
        if (!brands.some((brand) => brand.name.toLowerCase() === row.product.brand.toLowerCase())) {
          throw new Error(`Add the brand ${row.product.brand} before importing.`);
        }
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Check the product information.");
      return;
    }

    setBusy(true);
    try {
      for (const row of pending) {
        const { product } = row;
        const { sku } = product;
        let draftId: string | undefined;
        update(sku, { message: "Uploading photo…" });
        try {
          const brand = brands.find(
            (item) => item.name.toLowerCase() === product.brand.toLowerCase(),
          );
          if (!brand) throw new Error("Brand is missing.");
          const photo = await uploadPhoto(
            makePhoto(product),
            { requestUpload: requestUploadAction, completeUpload: completeUploadAction },
            product.name,
          );
          update(sku, { message: "Saving draft…" });
          const result = await saveBasicInfoAction({
            name: product.name,
            shortTitle: product.shortTitle,
            description: product.description,
            brandId: brand.id,
            primaryCategoryId: categoryId,
            productCode: sku,
            conditionType: "NEW",
            ...commercialValues(row),
          });
          if (!result.ok || !result.data) {
            throw new Error(result.message ?? "Could not create the draft.");
          }
          draftId = result.data.id;
          update(sku, { draftId });
          const photoResult = await savePhotosAction(draftId, {
            photos: [{ mediaId: photo.id, description: product.name + " — supplier product photo" }],
          });
          if (!photoResult.ok) throw new Error(photoResult.message ?? "Could not attach the photo.");
          const specsResult = await saveSpecsAction(draftId, { specs: product.specs });
          if (!specsResult.ok) throw new Error(specsResult.message ?? "Could not save the details.");
          const seoResult = await saveSeoAction(draftId, {
            metaTitle: product.metaTitle,
            metaDescription: product.metaDescription,
          });
          if (!seoResult.ok) throw new Error(seoResult.message ?? "Could not save search details.");
          update(sku, { complete: true, message: "Draft saved. Review and publish when ready." });
        } catch (problem) {
          const detail = problem instanceof Error ? problem.message : "Import failed.";
          update(sku, {
            draftId,
            message: draftId ? `${detail} Open the draft to finish it.` : detail,
          });
        }
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-body-sm text-on-surface-variant">
        Choose the prepared laptop file, enter your selling prices and stock, then save drafts.
        Nothing is published automatically. Check for existing products before importing.
      </p>
      <label className="flex flex-col gap-2">
        <span>Prepared laptop file (.json)</span>
        <Input
          type="file"
          accept=".json,application/json"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void load(file);
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {rows.map((row) => (
        <section
          key={row.product.sku}
          className="flex flex-col gap-3 rounded-lg border border-outline-variant p-4"
        >
          <div className="flex items-start gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- Local preview of the selected file. */}
            <img
              src={`data:image/webp;base64,${row.product.photoBase64}`}
              alt={row.product.name}
              className="w-24 shrink-0 rounded object-contain"
            />
            <div className="flex flex-col gap-1">
              <h2 className="font-medium">{row.product.name}</h2>
              <p className="text-body-sm text-on-surface-variant">{row.product.description}</p>
              <p className="text-body-sm text-on-surface-variant">
                {row.product.supplierWarrantyMonths !== null
                  ? `Supplier advertises ${row.product.supplierWarrantyMonths} months warranty. Confirm your terms.`
                  : "Warranty not specified by supplier."}
              </p>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1">
              Selling price (NPR)
              <Input
                inputMode="decimal"
                value={row.price}
                disabled={busy || Boolean(row.draftId)}
                onChange={(event) => update(row.product.sku, { price: event.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1">
              Stock quantity
              <Input
                inputMode="numeric"
                value={row.stock}
                disabled={busy || Boolean(row.draftId)}
                onChange={(event) => update(row.product.sku, { stock: event.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1">
              Warranty (months, optional)
              <Input
                inputMode="numeric"
                value={row.warranty}
                disabled={busy || Boolean(row.draftId)}
                onChange={(event) => update(row.product.sku, { warranty: event.target.value })}
              />
            </label>
          </div>
          {row.message && <p role="status">{row.message}</p>}
          {row.draftId && (
            <Link
              href={`/admin/products/${row.draftId}/edit`}
              className="text-body-sm text-primary-container underline"
            >
              {row.complete ? "Review draft" : "Finish draft"}
            </Link>
          )}
        </section>
      ))}
      {rows.some((row) => !row.draftId) && (
        <Button disabled={busy} onClick={() => void importRows()}>
          {busy ? "Importing…" : "Save laptop drafts"}
        </Button>
      )}
    </div>
  );
}

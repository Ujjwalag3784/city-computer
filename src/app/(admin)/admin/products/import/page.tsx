import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/server/auth";
import { permissionSetHas } from "@/server/auth/permissions";
import { listBrandsForAdmin } from "@/server/services/admin/brand";
import { listCategoriesForAdmin } from "@/server/services/admin/category";
import { LaptopImport } from "./laptop-import";

export const metadata: Metadata = {
  title: "Import laptops — Admin — City Computer Systems",
};

export default async function ImportLaptopsPage() {
  const session = await auth();
  if (!session?.user) redirect("/auth/login?callbackUrl=/admin/products/import");
  const permissions = session.user.permissionKeys;
  if (
    !permissionSetHas(permissions, "product:create") ||
    !permissionSetHas(permissions, "product:update") ||
    !permissionSetHas(permissions, "media:write") ||
    !permissionSetHas(permissions, "price:update") ||
    !permissionSetHas(permissions, "stock:update")
  ) {
    notFound();
  }

  const [brands, categories] = await Promise.all([listBrandsForAdmin(), listCategoriesForAdmin()]);
  const category = categories.find((item) => item.name.toLowerCase() === "laptops");

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/products" className="text-body-sm text-primary-container underline">
        Back to products
      </Link>
      <h1 className="text-headline-md text-on-surface">Import laptops</h1>
      {category ? (
        <LaptopImport
          brands={brands.map((brand) => ({ id: brand.id, name: brand.name }))}
          categoryId={category.id}
        />
      ) : (
        <p>Create a Laptops category before importing.</p>
      )}
    </div>
  );
}

# Supplier laptop import (December 2026)

Use the prepared `city-computer-seven-laptops.json` file supplied alongside this change.
It contains seven product records, the original matching WebP photographs, descriptions,
structured specifications, search titles and descriptions, and manufacturer reference URLs.
No selling prices, inventory counts, or confirmed shop warranty terms are included.

1. Deploy this change, then sign in as an administrator who can create/update products,
   edit prices and stock, and upload photos.
2. Open Products → Import laptops (or /admin/products/import).
3. Select the JSON file and confirm each product and photo. Check the existing catalogue
   for duplicates, including products with different internal product codes.
4. Enter actual selling prices in Nepalese rupees, actual stock quantities, and optional
   confirmed warranty months. The two advertised 24-month warranties are supplier claims
   to confirm before entering them.
5. Save drafts. The normal authenticated product and media actions are used; each
   image uploads directly to the configured storage. No existing products are overwritten.
6. Open each draft to check the information and publish only when ready.

The Acer Aspire Go Core Ultra 5 image does not give the complete model number.
The other family-level references do not identify every regional SKU, so confirm
the exact box label, operating system, ports, battery and warranty before publishing.
The original photos are supplier artwork, including their promotional badges.

If a draft was created but a subsequent operation fails, the import provides its edit
link. Finish it in the normal product wizard instead of creating a second draft.
A repeated product code is rejected by the existing creation service. The workflow
does not automatically publish, overwrite stock or prices, or deploy anything.

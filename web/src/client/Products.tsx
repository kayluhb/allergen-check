import { useState, type FormEvent } from "react";

import type { ProductWire } from "../../../src/sync/protocol.ts";
import { formatDate } from "./shared.ts";
import { now, type Data, type Store } from "./store.ts";

const SOURCE: Record<ProductWire["source"], string> = {
	obf: "Open Beauty Facts",
	photo: "Your label photo",
};

export function Products({ store, data }: { store: Store; data: Data }) {
	const [editing, setEditing] = useState<{ barcode: string; name: string; brand: string } | null>(null);
	const products = [...data.products.values()].sort((a, b) =>
		b.updatedAt.localeCompare(a.updatedAt),
	);

	/** Matches the app: renaming a barcode also renames its past checks. */
	const rename = (e: FormEvent) => {
		e.preventDefault();
		if (!editing) return;
		const product = data.products.get(editing.barcode);
		const productName = editing.name.trim() || null;
		const brand = editing.brand.trim() || null;
		setEditing(null);
		if (!product || (productName === product.productName && brand === product.brand)) return;
		const updatedAt = now();
		const checks = [...data.checks.values()]
			.filter((c) => c.barcode === product.barcode)
			.map((c) => ({ ...c, productName, brand, updatedAt }));
		store.save({ products: [{ ...product, productName, brand, updatedAt }], checks }).catch(() => {});
	};

	return (
		<div className="products">
			<div className="page-head">
				<h1>Products</h1>
				<p className="muted">
					Barcodes the app remembers, so the next scan uses the same ingredients without looking
					them up again.
				</p>
			</div>
			{products.length === 0 ? (
				<p className="empty">
					No saved products yet. They appear after you scan a barcode in the app.
				</p>
			) : (
				<table className="table">
					<thead>
						<tr>
							<th>Product</th>
							<th>Barcode</th>
							<th>Ingredients from</th>
							<th>Updated</th>
						</tr>
					</thead>
					<tbody>
						{products.map((p) => (
							<tr key={p.barcode}>
								<td>
									{editing?.barcode === p.barcode ? (
										<form className="rename-form inline" onSubmit={rename}>
											<input
												value={editing.name}
												onChange={(e) => setEditing({ ...editing, name: e.target.value })}
												placeholder="Unnamed product"
												autoCapitalize="words"
												autoFocus
												aria-label="Product name"
												onKeyDown={(e) => e.key === "Escape" && setEditing(null)}
											/>
											<input
												value={editing.brand}
												onChange={(e) => setEditing({ ...editing, brand: e.target.value })}
												placeholder="Brand"
												autoCapitalize="words"
												aria-label="Brand"
												onKeyDown={(e) => e.key === "Escape" && setEditing(null)}
											/>
											<button className="button primary">Save</button>
										</form>
									) : (
										<button
											className="rename"
											onClick={() =>
												setEditing({
													barcode: p.barcode,
													name: p.productName ?? "",
													brand: p.brand ?? "",
												})
											}
										>
											<span>
												{p.productName || "Unnamed product"}
												{p.brand ? <span className="muted"> {p.brand}</span> : null}
											</span>
											<span className="rename-hint">Edit</span>
										</button>
									)}
								</td>
								<td className="num">{p.barcode}</td>
								<td>{SOURCE[p.source]}</td>
								<td>{formatDate(p.updatedAt)}</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</div>
	);
}

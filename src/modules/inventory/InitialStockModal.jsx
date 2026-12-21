import { useEffect, useState } from "react";
import { Button, FormField, Modal } from "../../components/ui.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { warehouseService } from "../../services/warehouseService.js";

export default function InitialStockModal({ service, onClose, onDone }) {
  const { notify } = useToast();
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [warehouseId, setWarehouseId] = useState("");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([
      service.list("warehouses", { page: 1, limit: 100 }),
      service.list("products", { page: 1, limit: 100 }),
    ]).then(([warehouseResult, productResult]) => {
      if (!active) return;
      setWarehouses(warehouseResult.items);
      setProducts(productResult.items);
      setWarehouseId(warehouseResult.items[0]?._id || "");
    }).catch((error) => {
      if (!active) return;
      setError(error.message || "Could not load opening stock choices.");
      notify(error.message || "Could not load opening stock choices.", "error");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [notify, service, reload]);

  const submit = async (event) => {
    event.preventDefault();
    const parsedQuantity = Number(quantity);
    if (!warehouseId || !productId || !(parsedQuantity > 0) || reason.trim().length < 3) {
      notify("Select a warehouse and product, enter a quantity above 0, and provide a reason of at least 3 characters.", "error");
      return;
    }
    setBusy(true);
    try {
      await warehouseService.createOpeningStock({
        warehouseId,
        productId,
        quantity: parsedQuantity,
        reason: reason.trim(),
      });
      notify("Initial stock recorded.");
      onDone();
    } catch (error) {
      notify(error.message || "Initial stock could not be recorded.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title="Register initial stock" description="Record the physical quantity for one product in one warehouse." onClose={onClose}
      footer={<><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="initial-stock-form" disabled={busy || loading || !warehouses.length || !products.length}>{busy ? "Saving…" : "Register stock"}</Button></>}>
      {loading
        ? <div className="loading-page"><span className="loading-spinner" />Loading products and warehouses…</div>
        : error
          ? <div className="empty-state"><strong>Opening stock choices could not be loaded</strong><span>{error}</span><Button variant="secondary" size="sm" onClick={() => setReload((value) => value + 1)}>Retry</Button></div>
          : !warehouses.length || !products.length
            ? <div className="empty-state"><strong>{!warehouses.length ? "No active warehouses are available." : "No active products are available."}</strong><span>Create or assign the required records before registering stock.</span></div>
            : <form id="initial-stock-form" className="resource-form" onSubmit={submit}>
          <div className="form-grid">
            <FormField field={{ name: "warehouseId", label: "Warehouse", type: "select", options: warehouses.map((item) => ({ value: item._id, label: item.name })) }} value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)} />
            <FormField field={{ name: "productId", label: "Product", type: "select", options: products.map((item) => ({ value: item._id, label: `${item.name} (${item.sku})` })) }} value={productId} onChange={(event) => setProductId(event.target.value)} />
            <FormField field={{ name: "quantity", label: "Physical quantity", type: "number" }} value={quantity} onChange={(event) => setQuantity(event.target.value)} />
            <FormField field={{ name: "reason", label: "Reason", type: "text", required: true }} value={reason} onChange={(event) => setReason(event.target.value)} />
          </div>
        </form>}
    </Modal>
  );
}

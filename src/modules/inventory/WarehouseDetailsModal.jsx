import { useEffect, useState } from "react";
import { Button, DataTable, Modal, StatusBadge } from "../../components/ui.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { managerService } from "../../services/managerService.js";

const TABS = ["Overview", "Assigned Employees", "Inventory", "Stock Movements"];

export default function WarehouseDetailsModal({ warehouse, onClose }) {
  const { notify } = useToast();
  const [tab, setTab] = useState(TABS[0]);
  const [employees, setEmployees] = useState([]);
  const [availableEmployees, setAvailableEmployees] = useState([]);
  const [selectedEmployees, setSelectedEmployees] = useState([]);
  const [showAssignment, setShowAssignment] = useState(false);
  const [inventory, setInventory] = useState([]);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadEmployees = async () => {
    const [assigned, available] = await Promise.all([
      managerService.list("users", { page: 1, limit: 100, warehouseId: warehouse._id }),
      managerService.list("users", { page: 1, limit: 100, role: "Warehouse", active: "true" }),
    ]);
    setEmployees(assigned.items);
    setAvailableEmployees(available.items.filter((user) => !user.warehouseIds.includes(warehouse._id)));
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const load = async () => {
      try {
        if (tab === "Assigned Employees") await loadEmployees();
        if (tab === "Inventory") {
          const result = await managerService.list("stock", { page: 1, limit: 100, warehouseId: warehouse._id });
          if (active) setInventory(result.items);
        }
        if (tab === "Stock Movements") {
          const result = await managerService.list("stockMovements", { page: 1, limit: 100, warehouseId: warehouse._id });
          if (active) setMovements(result.items);
        }
      } catch (requestError) {
        if (active) {
          setError(requestError.message || "Could not load warehouse details.");
          notify(requestError.message || "Could not load warehouse details.", "error");
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [tab, warehouse._id, notify]);

  const assignSelected = async () => {
    const selected = availableEmployees.filter((employee) => selectedEmployees.includes(employee._id));
    if (!selected.length) return;
    setBusy(true);
    try {
      await managerService.setWarehouseEmployees(warehouse._id, selected.map((employee) => employee._id), true);
      setSelectedEmployees([]);
      setShowAssignment(false);
    } catch (requestError) {
      try {
        await loadEmployees();
      } catch (refreshError) {
        notify(refreshError.message || "The employee list could not be refreshed.", "error");
      }
      notify(requestError.message || "Employee assignments could not be completed.", "error");
      setBusy(false);
      return;
    }
    try {
      await loadEmployees();
      notify(`${selected.length} employee(s) assigned to ${warehouse.name}.`);
    } catch (refreshError) {
      setError(refreshError.message || "The employee list could not be refreshed.");
      notify("Assignment succeeded, but the employee list could not be refreshed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const removeAssignment = async (employee) => {
    setBusy(true);
    try {
      await managerService.setWarehouseEmployees(warehouse._id, [employee._id], false);
    } catch (requestError) {
      notify(requestError.message || "The assignment could not be removed.", "error");
      setBusy(false);
      return;
    }
    try {
      await loadEmployees();
      notify(`${employee.name} was removed from ${warehouse.name}.`);
    } catch (refreshError) {
      setError(refreshError.message || "The employee list could not be refreshed.");
      notify("Assignment was removed, but the employee list could not be refreshed.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title={warehouse.name} description={`${warehouse.code || "No code"} · ${warehouse.city || "No city"}`} onClose={onClose} className="warehouse-details-modal">
      <nav className="warehouse-detail-tabs" aria-label="Warehouse details">
        {TABS.map((item) => (
          <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item}</button>
        ))}
      </nav>
      {loading
        ? <div className="loading-page"><span className="loading-spinner" />Loading…</div>
        : error
          ? <div className="empty-state"><strong>Details could not be loaded</strong><span>{error}</span></div>
          : tab === "Overview"
            ? <div className="warehouse-overview">
              <div><span>Warehouse name</span><strong>{warehouse.name}</strong></div>
              <div><span>Code</span><strong>{warehouse.code || "—"}</strong></div>
              <div><span>City</span><strong>{warehouse.city || "—"}</strong></div>
              <div><span>Manager</span><strong>{warehouse.manager || "—"}</strong></div>
              <div><span>Capacity</span><strong>{warehouse.capacity ?? "—"}</strong></div>
              <div><span>Status</span><StatusBadge value={warehouse.active ? "active" : "inactive"} /></div>
            </div>
            : tab === "Assigned Employees"
              ? <>
                <div className="warehouse-detail-toolbar">
                  <strong>Assigned Employees</strong>
                  <Button size="sm" disabled={!warehouse.active} onClick={() => setShowAssignment((visible) => !visible)}><span>Assign Employee</span></Button>
                </div>
                {showAssignment && <section className="assignment-picker">
                  <strong>Available Warehouse Staff</strong>
                  {availableEmployees.length
                    ? <div className="assignment-options">
                      {availableEmployees.map((employee) => (
                        <label key={employee._id}>
                          <input
                            type="checkbox"
                            checked={selectedEmployees.includes(employee._id)}
                            onChange={(event) => setSelectedEmployees((current) => event.target.checked
                              ? [...current, employee._id]
                              : current.filter((id) => id !== employee._id))}
                          />
                          <span><b>{employee.name}</b><small>{employee.email}</small></span>
                        </label>
                      ))}
                    </div>
                    : <span className="muted-copy">No active Warehouse Staff are available to assign.</span>}
                  <div className="form-actions">
                    <Button variant="secondary" onClick={() => { setShowAssignment(false); setSelectedEmployees([]); }}>Cancel</Button>
                    <Button disabled={busy || !selectedEmployees.length} onClick={assignSelected}>{busy ? "Assigning…" : "Assign selected"}</Button>
                  </div>
                </section>}
                <DataTable
                  columns={[["name", "Full name"], ["email", "Email"], ["role", "Role"], ["status", "Status", "status"]]}
                  rows={employees}
                  rowActions={(employee) => <button className="text-action text-danger" disabled={busy} onClick={() => removeAssignment(employee)}>Remove</button>}
                />
              </>
              : tab === "Inventory"
                ? <DataTable
                  columns={[
                    ["product", "Product"], ["sku", "SKU"], ["category", "Category"], ["onHand", "Physical Stock"],
                    ["reserved", "Reserved Stock"], ["available", "Available Stock"], ["minimum", "Minimum Stock"], ["status", "Status", "status"],
                  ]}
                  rows={inventory}
                />
                : <DataTable
                  columns={[["reference", "Reference"], ["date", "Date", "date"], ["type", "Type"], ["product", "Product"], ["quantity", "Quantity"], ["responsible", "By"]]}
                  rows={movements}
                />}
    </Modal>
  );
}

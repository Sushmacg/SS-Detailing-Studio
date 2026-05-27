import React, { useState } from "react";
import { InventoryItem, InventoryCategory } from "../types";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { collection, addDoc, doc, updateDoc, deleteDoc, setDoc } from "firebase/firestore";
import { 
  Package, AlertTriangle, ChevronUp, ChevronDown, Plus, X, 
  Sparkles, Layers, DollarSign, Activity, Settings, EyeOff, Loader2
} from "lucide-react";

interface InventoryManagerProps {
  userRole: "admin" | "customer";
  inventory: InventoryItem[];
  loading: boolean;
  onRefresh: () => void;
}

export default function InventoryManager({ userRole, inventory, loading, onRefresh }: InventoryManagerProps) {
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<InventoryCategory>("PPF");
  const [quantity, setQuantity] = useState(5);
  const [minQuantity, setMinQuantity] = useState(2);
  const [unit, setUnit] = useState("rolls");
  const [pricePerUnit, setPricePerUnit] = useState(150);
  const [formError, setFormError] = useState<string | null>(null);
  const [addLoading, setAddLoading] = useState(false);

  // Guard customer view
  if (userRole !== "admin") {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-[#262626] bg-[#0E0E0E] p-12 text-center text-zinc-400">
        <EyeOff className="mb-3 h-10 w-10 text-zinc-700" />
        <h3 className="text-sm font-serif font-bold text-white uppercase tracking-wider">Confidential Detailing Stocks</h3>
        <p className="max-w-xs mt-1.5 text-xs text-zinc-400">Only authorized SS Detailing studio staff can audit active shop inventory levels.</p>
      </div>
    );
  }

  // Stock counters adjustment
  const updateQuantity = async (itemId: string, increment: number) => {
    const item = inventory.find((i) => i.id === itemId);
    if (!item) return;

    const newQuantity = Math.max(0, item.quantity + increment);
    try {
      const itemRef = doc(db, "inventory", itemId);
      await updateDoc(itemRef, {
        quantity: newQuantity,
        updatedAt: new Date().toISOString(),
      });

      // If new stock drops below target, write alert to notifications
      if (newQuantity <= item.minQuantity && increment < 0) {
        const notifId = `noti_inv_low_${Math.random().toString(36).substring(2, 8)}`;
        await setDoc(doc(db, "notifications", notifId), {
          id: notifId,
          message: `Critical Warning: ${item.name} is low on stock (${newQuantity} ${item.unit} remaining)`,
          type: "inventory",
          read: false,
          createdAt: new Date().toISOString()
        });
      }

      onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `inventory/${itemId}`);
    }
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name || !unit || pricePerUnit <= 0) {
      setFormError("All properties must have valid inputs.");
      return;
    }

    setAddLoading(true);
    const itemId = `inv_${Math.random().toString(36).substring(2, 9)}`;

    const newItem: InventoryItem = {
      id: itemId,
      name,
      category,
      quantity,
      minQuantity,
      unit,
      pricePerUnit,
      lastRestockedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      await setDoc(doc(db, "inventory", itemId), newItem);
      setShowAddModal(false);
      resetForm();
      onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `inventory/${itemId}`);
    } finally {
      setAddLoading(false);
    }
  };

  const resetForm = () => {
    setName("");
    setCategory("PPF");
    setQuantity(5);
    setMinQuantity(2);
    setUnit("rolls");
    setPricePerUnit(150);
    setFormError(null);
  };

  const deleteItem = async (itemId: string) => {
    if (!confirm("Are you sure you want to delete this inventory field?")) return;
    try {
      await deleteDoc(doc(db, "inventory", itemId));
      onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `inventory/${itemId}`);
    }
  };

  return (
    <div className="space-y-6 text-[#F5F5F5]">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-amber-500" />
          <h2 className="text-sm font-serif font-black uppercase tracking-wider text-white">Materials & Supply Stock</h2>
        </div>
        <button
          onClick={() => {
            resetForm();
            setShowAddModal(true);
          }}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2.5 text-xs font-bold text-black transition-all shadow-lg shadow-amber-500/10 uppercase tracking-tighter"
        >
          <Plus className="h-4.5 w-4.5 text-black" />
          Register Supply Line
        </button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-zinc-500 font-mono text-xs">
          Querying supply lockers...
        </div>
      ) : inventory.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#262626] bg-[#0E0E0E]/40 p-12 text-center text-zinc-400">
          <Package className="mb-3 h-10 w-10 text-zinc-700" />
          <p className="text-sm font-medium">No supplies registered in database.</p>
        </div>
      ) : (
        /* Inventory grid */
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
          {inventory.map((item) => {
            const isLow = item.quantity <= item.minQuantity;
            return (
              <div
                key={item.id}
                className={`relative rounded-2xl border bg-[#0E0E0E] p-6 shadow-sm transition-all ${
                  isLow 
                    ? "border-amber-500/30 bg-amber-500/5" 
                    : "border-[#262626]"
                }`}
              >
                {/* Low Stock Indicator */}
                {isLow && (
                  <div className="absolute top-5 right-5 flex items-center gap-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-400">
                    <AlertTriangle className="h-3 w-3" />
                    Low Stock
                  </div>
                )}

                <span className="text-[9px] font-bold uppercase tracking-widest text-[#D97706]/80 font-mono">
                  {item.category}
                </span>
                <h3 className="mt-2 text-sm font-bold text-white line-clamp-1 tracking-wide">{item.name}</h3>

                <div className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-3xl font-serif font-black text-amber-500">{item.quantity}</span>
                  <span className="text-xs text-zinc-400 font-medium">{item.unit}</span>
                </div>

                <div className="mt-3.5 flex justify-between items-center text-[10px] text-[#A3A3A3] font-medium">
                  <span>Safety Threshold: <strong className="text-zinc-200">{item.minQuantity} {item.unit}</strong></span>
                  <span className="font-mono text-zinc-300">Cost: ${item.pricePerUnit}/{item.unit.replace(/s$/, "")}</span>
                </div>

                <hr className="my-4 border-[#262626]" />

                {/* Counter controls */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => updateQuantity(item.id, -1)}
                      className="rounded-lg bg-[#141414] border border-[#262626] p-1.5 text-zinc-400 hover:bg-zinc-850 hover:text-white transition-all"
                      title="Decrease Stock"
                    >
                      <ChevronDown className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => updateQuantity(item.id, 1)}
                      className="rounded-lg bg-[#141414] border border-[#262626] p-1.5 text-zinc-400 hover:bg-zinc-850 hover:text-white transition-all"
                      title="Restock Item"
                    >
                      <ChevronUp className="h-4 w-4" />
                    </button>
                  </div>

                  <button
                    onClick={() => deleteItem(item.id)}
                    className="rounded-lg p-1 text-[10px] uppercase font-bold text-zinc-505 hover:text-red-400 transition-colors"
                  >
                    Delete Asset
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Register Material Modal Form */}
      {showAddModal && (
        <div id="inventory-modal-overlay" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div id="inventory-modal-card" className="w-full max-w-sm rounded-2xl border border-[#262626] bg-[#0D0D0D] p-6 text-zinc-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#262626] pb-3">
              <h3 className="text-base font-serif font-bold text-white uppercase tracking-wider">Register Shop Supplies</h3>
              <button onClick={() => setShowAddModal(false)} className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-850 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mt-3.5 flex gap-2 rounded-lg border border-red-950/40 bg-red-950/20 p-3 text-xs text-red-400">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-500" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleCreateItem} className="mt-4 space-y-4">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-550 mb-1">Item Title / Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Meguiars M205 Mirror Glaze (1 Gal)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[#262626] bg-[#050505] px-3.5 py-2 text-xs text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-550 mb-1">Stock Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as InventoryCategory)}
                    className="w-full rounded-xl border border-[#262626] bg-[#050505] px-3 py-2 text-xs text-zinc-300 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  >
                    <option value="PPF">Paint Protection Wraps</option>
                    <option value="Chemicals">Compounds / Chemicals</option>
                    <option value="Microfibers">Microfiber Detailing Wipes</option>
                    <option value="Equipment">Dual-Action Machines</option>
                    <option value="Accessories">Other Attachments</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-550 mb-1">Measurement Unit</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. rolls, cans, units"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full rounded-xl border border-[#262626] bg-[#050505] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-550 mb-1">Init Quantity</label>
                  <input
                    type="number"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(parseInt(e.target.value) || 0)}
                    className="w-full rounded-xl border border-[#262626] bg-[#050505] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-550 mb-1">Safety Min</label>
                  <input
                    type="number"
                    required
                    value={minQuantity}
                    onChange={(e) => setMinQuantity(parseInt(e.target.value) || 0)}
                    className="w-full rounded-xl border border-[#262626] bg-[#050505] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-550 mb-1">Price Unit ($)</label>
                  <input
                    type="number"
                    required
                    value={pricePerUnit}
                    onChange={(e) => setPricePerUnit(parseInt(e.target.value) || 0)}
                    className="w-full rounded-xl border border-[#262626] bg-[#050505] px-3 py-2 text-xs text-white font-mono focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="flex gap-2.5 pt-3 justify-end border-t border-[#262626]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-xl border border-[#262626] bg-[#141414] px-4 py-2 text-xs font-bold text-zinc-400 hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addLoading}
                  className="flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-5 py-2.5 text-xs font-bold text-black shadow-md disabled:opacity-50 transition-all"
                >
                  {addLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-black" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Package className="h-4 w-4 text-black" />
                      Add to Stock
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

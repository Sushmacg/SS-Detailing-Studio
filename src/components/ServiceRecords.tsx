import React, { useState } from "react";
import { ServiceRecord } from "../types";
import { Search, Eye, FileText, ClipboardList, Calendar, Sparkles, Filter, ShieldCheck } from "lucide-react";
import InvoiceModal from "./InvoiceModal";

interface ServiceRecordsProps {
  userRole: "admin" | "customer";
  records: ServiceRecord[];
  loading: boolean;
}

export default function ServiceRecords({ userRole, records, loading }: ServiceRecordsProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedRecord, setSelectedRecord] = useState<ServiceRecord | null>(null);
  const [showInvoice, setShowInvoice] = useState(false);
  const [filterType, setFilterType] = useState<string>("all");

  // Filter records based on role AND search input
  const filteredRecords = records.filter((rec) => {
    // Search constraints
    const searchString = `${rec.customerName} ${rec.carMake} ${rec.carModel} ${rec.licensePlate} ${rec.serviceType} ${rec.technician || ""}`.toLowerCase();
    const matchesSearch = searchString.includes(searchTerm.toLowerCase());
    
    // Type dropdown filters
    const matchesType = filterType === "all" || rec.serviceType === filterType;

    return matchesSearch && matchesType;
  });

  return (
    <div className="space-y-5 text-[#F5F5F5]">
      {/* Search Header and filters */}
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <input
            type="text"
            placeholder="Search service records by plate number, car model, customer name, or technician..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-xl border border-[#262626] bg-[#0E0E0E] px-4 py-2.5 pl-10 text-xs text-[#F5F5F5] placeholder-zinc-650 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
          <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-zinc-500" />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-zinc-400 font-mono flex items-center gap-1.5 uppercase tracking-wide">
            <Filter className="h-4 w-4 text-amber-500" /> Category:
          </span>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="rounded-xl border border-[#262626] bg-[#0E0E0E] px-3.5 py-2 text-xs text-zinc-300 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
          >
            <option value="all">All Services</option>
            <option value="PPF">Paint Protection (PPF)</option>
            <option value="Car Wash">Car Wash</option>
            <option value="Detailing">Detailing</option>
            <option value="Ceramic Coating">Ceramic Coating</option>
            <option value="Window Tinting">Window Tinting</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-zinc-500 font-mono text-xs">
          Querying vehicle database logs...
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#262626] bg-[#0E0E0E]/40 p-12 text-center text-zinc-400">
          <ClipboardList className="mb-3 h-10 w-10 text-zinc-700" />
          <p className="text-sm">No historical logs found matching the search criteria.</p>
        </div>
      ) : (
        /* Records Table */
        <div className="overflow-x-auto rounded-2xl border border-[#262626] bg-[#0E0E0E] shadow-xl">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead>
              <tr className="border-b border-[#262626] bg-[#141414] font-bold uppercase tracking-wider text-zinc-400 text-[10px]">
                <th className="px-5 py-4">Plate / Vehicle</th>
                <th className="px-5 py-4">Customer Name</th>
                <th className="px-5 py-4">Detailing Service</th>
                <th className="px-5 py-4">Completed Date</th>
                <th className="px-5 py-4 text-right">Price Paid</th>
                <th className="px-5 py-4 text-right">Invoice</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262626]/60 font-medium">
              {filteredRecords.map((rec) => (
                <tr key={rec.id} className="hover:bg-[#141414]/50 transition-colors">
                  <td className="px-5 py-4">
                    <span className="font-mono font-bold text-white tracking-wide border border-zinc-850 bg-zinc-900 px-2 py-0.5 rounded text-[11px]">{rec.licensePlate}</span>
                    <div className="mt-2 text-[10px] text-zinc-400 font-mono">
                      {rec.carYear} {rec.carMake} {rec.carModel}
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <p className="font-bold text-slate-200">{rec.customerName}</p>
                    <p className="text-[10px] text-zinc-450 mt-0.5">{rec.customerPhone}</p>
                  </td>
                  <td className="px-5 py-4">
                    <span className="inline-block rounded bg-amber-500/10 border border-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-500">
                      {rec.serviceType}
                    </span>
                    <div className="mt-1.5 text-[10px] text-zinc-550 truncate max-w-xs">{rec.notes}</div>
                  </td>
                  <td className="px-5 py-4 text-zinc-400 font-mono">
                    {new Date(rec.completedDate).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}
                  </td>
                  <td className="px-5 py-4 text-right font-serif font-black text-amber-500 text-sm">
                    ${rec.price.toFixed(2)}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <button
                      onClick={() => {
                        setSelectedRecord(rec);
                        setShowInvoice(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#262626] bg-[#141414] px-2.5 py-1.5 text-[11px] font-bold text-zinc-300 transition-all hover:bg-zinc-800 hover:text-amber-500"
                    >
                      <FileText className="h-3.5 w-3.5 text-amber-500" />
                      Invoice
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Invoice Modal Overlay */}
      {showInvoice && selectedRecord && (
        <InvoiceModal
          isOpen={showInvoice}
          onClose={() => {
            setShowInvoice(false);
            setSelectedRecord(null);
          }}
          record={selectedRecord}
        />
      )}
    </div>
  );
}

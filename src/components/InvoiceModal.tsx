import React from "react";
import { Printer, X, Shield, Sparkles } from "lucide-react";
import { ServiceRecord, Appointment } from "../types";

interface InvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  record?: ServiceRecord | null;
  appointment?: Appointment | null;
}

export default function InvoiceModal({ isOpen, onClose, record, appointment }: InvoiceModalProps) {
  if (!isOpen || (!record && !appointment)) return null;

  // Derive display values from record or appointment
  const invoiceId = record?.id || appointment?.id || "INV-000000";
  const dateStr = record ? new Date(record.completedDate).toLocaleDateString() : appointment ? new Date(appointment.appointmentDate).toLocaleDateString() : new Date().toLocaleDateString();
  const customerName = record?.customerName || appointment?.customerName || "Customer Name";
  const customerEmail = record?.customerEmail || appointment?.customerEmail || "N/A";
  const customerPhone = record?.customerPhone || appointment?.customerPhone || "N/A";
  
  const carMake = record?.carMake || appointment?.carMake || "N/A";
  const carModel = record?.carModel || appointment?.carModel || "N/A";
  const carYear = record?.carYear || appointment?.carYear || 2026;
  const licensePlate = record?.licensePlate || appointment?.licensePlate || "N/A";

  const serviceType = record?.serviceType || appointment?.serviceType || "Detailing";
  const basePrice = record?.price || appointment?.price || 0;
  
  // Tax and total computations
  const taxRate = 0.0825; // 8.25% State Tax
  const taxAmount = basePrice * taxRate;
  const grandTotal = basePrice + taxAmount;

  const paymentStatus = record?.paymentStatus || appointment?.paymentStatus || "unpaid";
  const notesText = record?.notes || appointment?.notes || "Clean work, customer verified.";
  const technician = record?.technician || "Leo Santos";

  const handlePrint = () => {
    window.print();
  };

  return (
    <div id="invoice-modal-overlay" className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md print:bg-white print:p-0">
      <div 
        id="invoice-document-card" 
        className="relative flex w-full max-w-2xl flex-col rounded-2xl border border-slate-700 bg-slate-900 p-8 text-slate-100 shadow-2xl print:border-0 print:bg-white print:text-black print:shadow-none"
      >
        {/* Hide header and controls during browser print */}
        <div id="invoice-modal-header" className="mb-6 flex items-center justify-between border-b border-slate-800 pb-4 print:hidden">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-cyan-400" />
            <h2 className="text-xl font-bold">Printable Studio Invoice</h2>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-1.5 text-xs font-bold text-white transition-all hover:bg-cyan-500"
            >
              <Printer className="h-4 w-4" />
              Print Receipt
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Printable Area */}
        <div className="flex flex-col space-y-6 print:m-0 print:p-0">
          {/* Studio Header */}
          <div className="flex justify-between items-start">
            <div>
              <h1 className="text-2xl font-black tracking-tight text-white print:text-black">SS Detailing Studio</h1>
              <p className="text-xs text-slate-400 print:text-slate-600 font-mono">100 Premium Detailing Lane, Austin TX</p>
              <p className="text-xs text-slate-400 print:text-slate-600 font-mono">support@ss-detailing.com | (555) 777-8888</p>
            </div>
            <div className="text-right">
              <span className={`inline-block rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-wider print:border print:px-2 ${
                paymentStatus === "paid" 
                  ? "bg-green-500/10 text-green-400 border-green-500 print:border-green-600 print:text-green-600" 
                  : "bg-amber-500/10 text-amber-400 border-amber-500 print:border-amber-600 print:text-amber-600"
              }`}>
                {paymentStatus}
              </span>
              <p className="mt-2 text-xs font-semibold text-slate-400 print:text-slate-600">Invoice: <span className="font-mono text-white print:text-black font-bold">{invoiceId}</span></p>
              <p className="text-xs text-slate-400 print:text-slate-600">Date: {dateStr}</p>
            </div>
          </div>

          <hr className="border-slate-800 print:border-slate-300" />

          {/* Client & Car info section */}
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <h3 className="mb-2 font-black uppercase tracking-wider text-slate-400 print:text-slate-600 text-[10px]">Bill To:</h3>
              <p className="font-bold text-slate-100 print:text-black">{customerName}</p>
              <p className="text-slate-400 print:text-slate-600">{customerEmail}</p>
              <p className="text-slate-400 print:text-slate-600">{customerPhone}</p>
            </div>
            <div>
              <h3 className="mb-2 font-black uppercase tracking-wider text-slate-400 print:text-slate-600 text-[10px]">Vehicle Profile:</h3>
              <p className="font-bold text-slate-100 print:text-black font-mono">
                {carYear} {carMake} {carModel}
              </p>
              <p className="text-slate-400 print:text-slate-600 font-mono">License: {licensePlate}</p>
              <p className="text-slate-400 print:text-slate-600">Technician: {technician}</p>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="mt-4">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-400 print:border-slate-300 print:text-slate-600">
                  <th className="py-2">Service Description</th>
                  <th className="py-2 text-center">Qty</th>
                  <th className="py-2 text-right">Unit Price</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-slate-800/50 text-slate-300 print:border-slate-200 print:text-black">
                  <td className="py-3 pr-4">
                    <span className="font-bold text-white print:text-black">{serviceType}</span>
                    <p className="mt-0.5 text-[10px] text-slate-400 print:text-slate-600 leading-relaxed">{notesText}</p>
                  </td>
                  <td className="py-3 text-center font-mono">1</td>
                  <td className="py-3 text-right font-mono">${basePrice.toFixed(2)}</td>
                  <td className="py-3 text-right font-mono">${basePrice.toFixed(2)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Aggregated totals */}
          <div className="flex justify-end pt-4">
            <div className="w-64 space-y-1.5 text-xs text-right text-slate-400 print:text-slate-700">
              <div className="flex justify-between">
                <span>Subtotal:</span>
                <span className="font-mono text-slate-200 print:text-black">${basePrice.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span>Sales Tax (8.25%):</span>
                <span className="font-mono text-slate-200 print:text-black">${taxAmount.toFixed(2)}</span>
              </div>
              <hr className="border-slate-800 print:border-slate-300 my-1" />
              <div className="flex justify-between text-sm font-bold text-white print:text-black">
                <span>Grand Total:</span>
                <span className="font-mono text-cyan-400 print:text-black">${grandTotal.toFixed(2)}</span>
              </div>
            </div>
          </div>

          <div className="mt-8 border-t border-slate-800 pt-6 text-center text-[10px] text-slate-500 print:border-slate-300 print:text-slate-600 leading-relaxed">
            <p className="font-bold">SS Detailing Studio - Integrity. Quality. Longevity.</p>
            <p className="mt-1">All PPF installations include a 5-year warranty against lifting, yellowing, or cracking. For booking records, present this invoice.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

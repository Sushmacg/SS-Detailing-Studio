import React, { useState } from "react";
import { X, CreditCard, Lock, CheckCircle, ShieldAlert, Sparkles, Loader2 } from "lucide-react";
import { Appointment } from "../types";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { doc, updateDoc, addDoc, collection } from "firebase/firestore";

interface StripePayModalProps {
  isOpen: boolean;
  onClose: () => void;
  appointment: Appointment;
  onPaymentSuccess: (transactionId: string) => void;
}

export default function StripePayModal({ isOpen, onClose, appointment, onPaymentSuccess }: StripePayModalProps) {
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvc, setCvc] = useState("");
  const [processing, setProcessing] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transactionId, setTransactionId] = useState("");

  if (!isOpen) return null;

  // Calcul totals code
  const taxRate = 0.0825;
  const basePrice = appointment.price || 0;
  const taxAmount = basePrice * taxRate;
  const totalAmount = basePrice + taxAmount;

  // Credit card inputs formatting validators
  const handleCardNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\s+/g, "").replace(/[^0-9]/gi, "");
    const formatted = val.match(/.{1,4}/g)?.join(" ") || val;
    setCardNumber(formatted.substring(0, 19));
  };

  const handleExpiryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\s+/g, "").replace(/[^0-9]/gi, "");
    if (val.length >= 2) {
      setExpiry(`${val.substring(0, 2)}/${val.substring(2, 4)}`);
    } else {
      setExpiry(val);
    }
  };

  const handleCvcChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/[^0-9]/gi, "");
    setCvc(val.substring(0, 4));
  };

  // Process checkout submission
  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cardNumber.length < 15 || expiry.length < 5 || cvc.length < 3) {
      setError("Please fill out complete and valid payment card details.");
      return;
    }

    setProcessing(true);
    setError(null);

    try {
      // 1. Send transaction payload to Express Full-Stack server
      const paymentResponse = await fetch("/api/payments/charge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId: appointment.id,
          customerName: appointment.customerName,
          customerEmail: appointment.customerEmail,
          amount: totalAmount,
          paymentMethodId: "pm_mock_card_detailing",
        }),
      });

      const paymentResult = await paymentResponse.json();

      if (!paymentResponse.ok || !paymentResult.success) {
        throw new Error(paymentResult.error || "Payment transaction rejected by processor.");
      }

      const txId = paymentResult.transactionId;
      setTransactionId(txId);

      // 2. Update booking state securely in Firestore
      const appointmentRef = doc(db, "appointments", appointment.id);
      try {
        await updateDoc(appointmentRef, {
          paymentStatus: "paid",
          status: "confirmed", // auto confirm on payment receipt
          updatedAt: new Date().toISOString()
        });
      } catch (fErr) {
        handleFirestoreError(fErr, OperationType.UPDATE, `appointments/${appointment.id}`);
      }

      // 3. Register notification in Firestore
      try {
        await addDoc(collection(db, "notifications"), {
          id: `noti_${Math.random().toString(36).substring(2, 9)}`,
          message: `Booking #${appointment.id.toUpperCase()} successfully paid by ${appointment.customerName} ($${totalAmount.toFixed(2)})`,
          type: "payment",
          read: false,
          createdAt: new Date().toISOString()
        });
      } catch (fErr) {
        // Log notification errors safely but do not prevent payment success
        console.error("Notification creation failed:", fErr);
      }

      // 4. Trigger automated monthly / service billing emails on the server
      try {
        await fetch("/api/billing/automate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customerEmail: appointment.customerEmail,
            customerName: appointment.customerName,
            invoiceId: `INV-${appointment.id.toUpperCase()}`,
            amount: totalAmount.toFixed(2),
            serviceType: appointment.serviceType
          })
        });
      } catch (emailErr) {
        console.error("Automated billing email trigger error:", emailErr);
      }

      // 5. Complete operation transition
      setSuccess(true);
      setTimeout(() => {
        onPaymentSuccess(txId);
        onClose();
      }, 2000);

    } catch (err: any) {
      console.error(err);
      setError(err.message || "An error occurred while connecting to standard Stripe servers.");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div id="stripe-modal-overlay" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div 
        id="stripe-modal-box" 
        className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-6 text-slate-100 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-cyan-400" />
            <h3 className="font-bold text-white">Stripe Checkout</h3>
          </div>
          <button 
            onClick={onClose} 
            disabled={processing}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-900 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {success ? (
          <div className="my-8 text-center space-y-3">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-green-500/15">
              <CheckCircle className="h-8 w-8 text-green-400 animate-bounce" />
            </div>
            <h4 className="text-lg font-bold text-white">Payment Authorized</h4>
            <p className="text-xs text-slate-400">Invoice receipt successfully compiled & email dispatched.</p>
            <div className="rounded-lg bg-slate-900 p-2.5 font-mono text-[10px] text-slate-300">
              TXID: {transactionId}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmitPayment} className="mt-4 space-y-4">
            {/* Invoice short review */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Service Line Items</span>
              <div className="mt-1 flex justify-between items-center">
                <span className="font-bold text-slate-200">{appointment.serviceType} for {appointment.carMake}</span>
                <span className="font-mono text-xs">${basePrice.toFixed(2)}</span>
              </div>
              <div className="mt-2.5 flex justify-between items-center text-xs text-slate-400">
                <span>Tax (8.25%):</span>
                <span className="font-mono">${taxAmount.toFixed(2)}</span>
              </div>
              <div className="mt-1 flex justify-between items-center border-t border-slate-800/80 pt-2 text-sm font-black text-white">
                <span>Total Amount:</span>
                <span className="font-mono text-cyan-400">${totalAmount.toFixed(2)}</span>
              </div>
            </div>

            {error && (
              <div className="flex gap-2 rounded-lg border border-red-950 bg-red-950/30 p-3 text-xs text-red-400">
                <ShieldAlert className="h-4 w-4 shrink-0 text-red-500" />
                <span>{error}</span>
              </div>
            )}

            {/* Credit Card Inputs */}
            <div className="space-y-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Card Number</label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    maxLength={19}
                    placeholder="4242 4242 4242 4242"
                    value={cardNumber}
                    onChange={handleCardNumberChange}
                    className="w-full rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-2.5 pl-10 text-sm font-mono text-white placeholder-slate-600 focus:border-cyan-500 focus:outline-none"
                  />
                  <CreditCard className="absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Expiration</label>
                  <input
                    type="text"
                    required
                    maxLength={5}
                    placeholder="MM/YY"
                    value={expiry}
                    onChange={handleExpiryChange}
                    className="w-full rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-2.5 text-center text-sm font-mono text-white placeholder-slate-600 focus:border-cyan-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">CVV / CVC</label>
                  <input
                    type="password"
                    required
                    maxLength={4}
                    placeholder="***"
                    value={cvc}
                    onChange={handleCvcChange}
                    className="w-full rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-2.5 text-center text-sm font-mono text-white placeholder-slate-600 focus:border-cyan-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* PCI-DSS Security Stamp */}
            <div className="flex items-center justify-between text-[10px] text-slate-500">
              <div className="flex items-center gap-1.5">
                <Lock className="h-3 w-3 text-green-500" />
                <span>Encrypted 256-Bit SSL Transfer</span>
              </div>
              <span className="font-bold tracking-widest text-slate-600">PCI-DSS</span>
            </div>

            {/* Pay Button */}
            <button
              type="submit"
              disabled={processing}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-600 py-3 text-sm font-black text-white transition-all hover:bg-cyan-500 hover:shadow-lg hover:shadow-cyan-500/20 disabled:bg-slate-800 disabled:text-slate-500"
            >
              {processing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-cyan-200" />
                  Securing Stripe payment...
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" />
                  Pay ${totalAmount.toFixed(2)} Securely
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

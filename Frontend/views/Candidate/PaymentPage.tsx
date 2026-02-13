import React, { useState, useEffect, useRef } from 'react';
import { DollarSign, CreditCard, Upload, Loader2, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { Language, User } from '../../types';
import { UI_STRINGS } from '../../App';
import * as tariffsService from '../../services/tariffsService';
import * as paymentService from '../../services/paymentService';
import type { Tariff } from '../../types';

interface PaymentPageProps {
  language: Language;
  user: User;
  onPaymentSuccess?: () => void;
}

const PaymentPage: React.FC<PaymentPageProps> = ({ language, user, onPaymentSuccess }) => {
  const t = UI_STRINGS[language].candidate || {};
  const [tariffs, setTariffs] = useState<Tariff[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTariff, setSelectedTariff] = useState<Tariff | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'click' | 'manual'>('click'); // New: payment method selector
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadTariffs();
  }, []);

  const loadTariffs = async () => {
    try {
      setLoading(true);
      const data = await tariffsService.getActiveTariffs();
      setTariffs(data);
    } catch (error) {
      console.error('Error loading tariffs:', error);
      setError('Tariflarni yuklashda xatolik');
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
      setError('Faqat rasm (JPG, PNG) yoki PDF fayllar qabul qilinadi');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Fayl hajmi 5MB dan katta bo\'lmasligi kerak');
      return;
    }

    setReceiptFile(file);
    setError('');

    // Preview yaratish
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setReceiptPreview(e.target?.result as string);
      };
      reader.readAsDataURL(file);
    } else {
      setReceiptPreview(null);
    }
  };

  // Manual payment submission (existing)
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTariff || !receiptFile) {
      setError('Tarif va chek tanlanishi shart');
      return;
    }

    try {
      setUploading(true);
      setError('');
      await paymentService.createPayment(
        {
          tariffId: selectedTariff.id,
          amount: selectedTariff.price,
        },
        receiptFile
      );
      setSuccess(true);
      setReceiptFile(null);
      setReceiptPreview(null);
      setSelectedTariff(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      if (onPaymentSuccess) {
        setTimeout(() => {
          onPaymentSuccess();
        }, 3000);
      }
    } catch (error: any) {
      setError(error.message || 'To\'lov yuborishda xatolik');
    } finally {
      setUploading(false);
    }
  };

  // New: Click payment handler
  const handleClickPayment = async () => {
    if (!selectedTariff) {
      setError('Tarif tanlanishi shart');
      return;
    }

    try {
      setUploading(true);
      setError('');
      const response = await paymentService.initiateClickPayment({
        tariffId: selectedTariff.id,
        amount: selectedTariff.price,
      });

      // Redirect to Click payment page
      window.location.href = response.paymentUrl;
    } catch (error: any) {
      setError(error.message || 'Click to\'lov boshlanishida xatolik');
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Loader2 className="animate-spin text-indigo-600" size={32} />
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div>
        <h2 className="text-4xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
          <CreditCard className="text-indigo-600 dark:text-indigo-400" />
          Suhbatlar sotib olish
        </h2>
        <p className="text-slate-500 dark:text-slate-400 font-medium mt-2">
          Suhbatlar sotib oling
        </p>
      </div>

      {success && (
        <div className="p-6 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-2xl">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="text-emerald-600 dark:text-emerald-400" size={24} />
            <div>
              <p className="font-black text-emerald-900 dark:text-emerald-100">
                To'lov muvaffaqiyatli yuborildi!
              </p>
              <p className="text-sm text-emerald-700 dark:text-emerald-300 mt-1">
                Admin tekshirgandan keyin suhbatlar hisobingizga qo'shiladi.
              </p>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="p-6 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-2xl">
          <div className="flex items-center gap-3">
            <AlertCircle className="text-red-600 dark:text-red-400" size={24} />
            <p className="font-bold text-red-900 dark:text-red-100">{error}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Tariflar ro'yxati */}
        <div className="lg:col-span-2 space-y-4">
          <h3 className="text-2xl font-black text-slate-900 dark:text-white">
            Mavjud tariflar
          </h3>
          {tariffs.length === 0 ? (
            <div className="p-8 bg-slate-50 dark:bg-slate-800 rounded-2xl text-center">
              <p className="text-slate-500 dark:text-slate-400">
                Hozircha tariflar mavjud emas
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {tariffs.map((tariff) => (
                <div
                  key={tariff.id}
                  onClick={() => setSelectedTariff(tariff)}
                  className={`p-6 rounded-2xl border-2 cursor-pointer transition-all ${selectedTariff?.id === tariff.id
                    ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-900/20'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-700'
                    }`}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="text-xl font-black text-slate-900 dark:text-white mb-2">
                        {tariff.name}
                      </h4>
                      {tariff.description && (
                        <p className="text-slate-600 dark:text-slate-400 mb-4">
                          {tariff.description}
                        </p>
                      )}
                      <div className="flex gap-6">
                        <div>
                          <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1">
                            Narx
                          </p>
                          <p className="text-2xl font-black text-slate-900 dark:text-white">
                            {tariff.price.toLocaleString()} so'm
                          </p>
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1">
                            Suhbatlar
                          </p>
                          <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400">
                            {tariff.interviews} ta
                          </p>
                        </div>
                      </div>
                    </div>
                    {selectedTariff?.id === tariff.id && (
                      <div className="w-6 h-6 rounded-full bg-indigo-600 flex items-center justify-center">
                        <CheckCircle2 className="text-white" size={16} />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* To'lov formasi */}
        <div className="lg:col-span-1">
          <div className="bg-white dark:bg-slate-900 p-8 rounded-[3rem] border border-slate-100 dark:border-slate-800 shadow-sm sticky top-8">
            <h3 className="text-2xl font-black text-slate-900 dark:text-white mb-6">
              To'lov qilish
            </h3>

            {selectedTariff ? (
              <div className="space-y-6">
                {/* Selected Tariff Info */}
                <div className="p-4 bg-indigo-50 dark:bg-indigo-900/20 rounded-xl">
                  <p className="text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">
                    Tanlangan tarif:
                  </p>
                  <p className="text-lg font-black text-slate-900 dark:text-white">
                    {selectedTariff.name}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    {selectedTariff.price.toLocaleString()} so'm • {selectedTariff.interviews} suhbat
                  </p>
                </div>

                {/* Payment Method Selector */}
                <div>
                  <label className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-3 block">
                    To'lov usuli
                  </label>
                  <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('click')}
                      className={`px-4 py-3 rounded-lg font-bold transition-all ${paymentMethod === 'click'
                          ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                    >
                      💳 Click
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('manual')}
                      className={`px-4 py-3 rounded-lg font-bold transition-all ${paymentMethod === 'manual'
                          ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                    >
                      📄 Qo'lda
                    </button>
                  </div>
                </div>

                {/* Click Payment */}
                {paymentMethod === 'click' && (
                  <div className="space-y-4">
                    <div className="p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl">
                      <p className="text-xs font-bold text-blue-800 dark:text-blue-300">
                        ℹ️ Click orqali xavfsiz to'lov. Kartangiz ma'lumotlari himoyalangan.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleClickPayment}
                      disabled={!selectedTariff || uploading}
                      className="w-full px-6 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl font-black hover:from-blue-700 hover:to-indigo-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {uploading ? (
                        <>
                          <Loader2 className="animate-spin" size={20} />
                          Yuklanmoqda...
                        </>
                      ) : (
                        <>
                          <CreditCard size={20} />
                          Click orqali to'lash
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* Manual Payment */}
                {paymentMethod === 'manual' && (
                  <form onSubmit={handleSubmit} className="space-y-6">
                    <div>
                      <label className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 block">
                        To'lov cheki (screenshot) *
                      </label>
                      <div
                        onClick={() => fileInputRef.current?.click()}
                        className="border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl p-8 text-center cursor-pointer hover:border-indigo-500 dark:hover:border-indigo-500 transition-all"
                      >
                        {receiptPreview ? (
                          <div className="space-y-4">
                            <img
                              src={receiptPreview}
                              alt="Receipt preview"
                              className="max-h-48 mx-auto rounded-lg"
                            />
                            <p className="text-sm text-slate-600 dark:text-slate-400">
                              {receiptFile?.name}
                            </p>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setReceiptFile(null);
                                setReceiptPreview(null);
                                if (fileInputRef.current) {
                                  fileInputRef.current.value = '';
                                }
                              }}
                              className="text-red-600 dark:text-red-400 text-sm font-bold"
                            >
                              O'chirish
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <Upload className="mx-auto text-slate-400" size={32} />
                            <p className="text-sm font-bold text-slate-600 dark:text-slate-400">
                              Rasm yoki PDF yuklash
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-500">
                              Maksimal 5MB
                            </p>
                          </div>
                        )}
                      </div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*,.pdf"
                        onChange={handleFileSelect}
                        className="hidden"
                      />
                    </div>

                    <div className="p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-xl">
                      <p className="text-xs font-bold text-yellow-800 dark:text-yellow-300">
                        ⚠️ To'lov qilgandan keyin chekni yuboring. Admin tekshirgandan keyin suhbatlar hisobingizga qo'shiladi.
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={!selectedTariff || !receiptFile || uploading}
                      className="w-full px-6 py-4 bg-indigo-600 text-white rounded-xl font-black hover:bg-indigo-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {uploading ? (
                        <>
                          <Loader2 className="animate-spin" size={20} />
                          Yuborilmoqda...
                        </>
                      ) : (
                        <>
                          <CreditCard size={20} />
                          To'lovni yuborish
                        </>
                      )}
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <div className="text-center py-8">
                <DollarSign className="mx-auto text-slate-400 mb-4" size={48} />
                <p className="text-slate-500 dark:text-slate-400">
                  Tarif tanlang
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PaymentPage;

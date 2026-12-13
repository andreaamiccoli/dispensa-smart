import React, { useState } from 'react';
import {
  X,
  Sparkles,
  Upload,
  Download,
  Image as ImageIcon,
  Copy,
  Check,
  Share2,
  Loader2,
  KeyRound,
  AlertCircle,
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, addShoppingItem } from '../../db/database';
import { useCategories } from '../../hooks/useCategories';
import {
  getGeminiApiKey,
  saveGeminiApiKey,
  parseShoppingListWithAI,
  exportShoppingListWithAI,
} from '../../services/aiShoppingService';
import { UNIT_CONFIG } from '../../utils/unitHelpers';

export default function AIShoppingModal({ activeItems, onClose }) {
  const [tab, setTab] = useState('import'); // 'import' | 'export'
  const [hasKey, setHasKey] = useState(() => Boolean(getGeminiApiKey()));
  const [inlineKey, setInlineKey] = useState('');

  // Import state
  const [importText, setImportText] = useState('');
  const [imagePreview, setImagePreview] = useState(null);
  const [imageBase64, setImageBase64] = useState(null);
  const [imageMimeType, setImageMimeType] = useState('image/jpeg');
  const [parsedItems, setParsedItems] = useState([]);
  const [isImporting, setIsImporting] = useState(false);

  // Export state
  const [exportMode, setExportMode] = useState('whatsapp');
  const [exportedText, setExportedText] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [copied, setCopied] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');

  const { categories } = useCategories();
  const pantryItems = useLiveQuery(() => db.pantryItems.toArray()) || [];

  const handleSaveInlineKey = (e) => {
    e.preventDefault();
    const saved = saveGeminiApiKey(inlineKey);
    if (saved) {
      setHasKey(true);
      setInlineKey('');
      setErrorMsg('');
    }
  };

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      if (commaIdx !== -1) {
        setImagePreview(result);
        setImageBase64(result.slice(commaIdx + 1));
        setImageMimeType(file.type || 'image/jpeg');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleClearImage = () => {
    setImagePreview(null);
    setImageBase64(null);
  };

  const handleAnalyzeImport = async () => {
    setErrorMsg('');
    setIsImporting(true);
    try {
      const items = await parseShoppingListWithAI({
        text: importText,
        imageBase64,
        imageMimeType,
        categories,
        pantryItems,
      });
      setParsedItems(items);
      if (items.length === 0) {
        setErrorMsg('Nessun prodotto riconosciuto. Prova a essere più specifico.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Errore durante l’analisi AI.');
    } finally {
      setIsImporting(false);
    }
  };

  const updateParsedItem = (idx, patch) => {
    setParsedItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const handleConfirmImport = async () => {
    const toAdd = parsedItems.filter((i) => i.selected && i.name.trim());
    if (toAdd.length === 0) return;

    for (const item of toAdd) {
      await addShoppingItem({
        name: item.name.trim(),
        quantity: Math.max(1, Number(item.quantity) || 1),
        unitType: item.unitType || 'unit',
        category: item.category || 'Altro',
        pantryItemId: item.pantryItemId || null,
        source: 'manual',
      });
    }
    onClose();
  };

  const handleGenerateExport = async () => {
    setErrorMsg('');
    setIsExporting(true);
    try {
      const text = await exportShoppingListWithAI({
        items: activeItems,
        mode: exportMode,
      });
      setExportedText(text);
    } catch (err) {
      setErrorMsg(err.message || 'Errore durante la generazione AI.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopyExport = async () => {
    if (!exportedText) return;
    await navigator.clipboard.writeText(exportedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleShareExport = async () => {
    if (!exportedText || !navigator.share) return;
    try {
      await navigator.share({
        title: 'Lista della Spesa',
        text: exportedText,
      });
    } catch {
      // Utente ha annullato la condivisione
    }
  };

  const selectedCount = parsedItems.filter((i) => i.selected).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-gray-900 rounded-t-3xl sm:rounded-3xl border border-gray-200 dark:border-gray-800 shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-gray-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-950/70 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-black text-gray-900 dark:text-white leading-tight">
                Lista Spesa AI
              </h2>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Importa o esporta con Gemini
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800"
            aria-label="Chiudi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 gap-2 px-5 pt-3">
          <button
            type="button"
            onClick={() => {
              setTab('import');
              setErrorMsg('');
            }}
            className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
              tab === 'import'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
            }`}
          >
            <Upload className="w-3.5 h-3.5" /> Importa
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('export');
              setErrorMsg('');
            }}
            className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
              tab === 'export'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
            }`}
          >
            <Download className="w-3.5 h-3.5" /> Esporta
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {!hasKey && (
            <form
              onSubmit={handleSaveInlineKey}
              className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-2"
            >
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 text-xs font-bold">
                <KeyRound className="w-4 h-4 shrink-0" />
                <span>Inserisci la tua Gemini API Key per iniziare</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={inlineKey}
                  onChange={(e) => setInlineKey(e.target.value)}
                  placeholder="AIza..."
                  className="flex-1 px-3 py-2 bg-white dark:bg-gray-900 border border-amber-300 dark:border-amber-700 rounded-xl text-xs font-mono text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
                <button
                  type="submit"
                  className="px-3 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl shrink-0"
                >
                  Salva
                </button>
              </div>
              <p className="text-[10px] text-amber-700 dark:text-amber-400">
                Viene salvata solo in locale sul dispositivo (modificabile anche in Impostazioni).
              </p>
            </form>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {tab === 'import' ? (
            <div className="space-y-3">
              <textarea
                rows={4}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="Incolla qui un messaggio, una nota o una lista (es. '2 litri di latte, 500g macinato, pasta barilla e detersivo piatti')..."
                className="w-full p-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-sm text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
              />

              {/* Allega immagine opzionale */}
              <div className="flex items-center gap-2">
                <label className="flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-dashed border-gray-300 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer transition-colors">
                  <ImageIcon className="w-4 h-4 text-purple-500" />
                  <span>{imagePreview ? 'Cambia foto lista' : 'Carica foto foglietto (opzionale)'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageSelect}
                    className="hidden"
                  />
                </label>
                {imagePreview && (
                  <button
                    type="button"
                    onClick={handleClearImage}
                    className="py-2 px-3 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40"
                  >
                    Rimuovi
                  </button>
                )}
              </div>

              {imagePreview && (
                <img
                  src={imagePreview}
                  alt="Anteprima lista"
                  className="w-full max-h-36 object-contain rounded-xl border border-gray-200 dark:border-gray-700 bg-black/5"
                />
              )}

              <button
                type="button"
                onClick={handleAnalyzeImport}
                disabled={isImporting || !hasKey || (!importText.trim() && !imageBase64)}
                className="w-full py-3 px-4 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-2xl text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                {isImporting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Analisi in corso...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Analizza con AI</span>
                  </>
                )}
              </button>

              {/* Anteprima articoli estratti */}
              {parsedItems.length > 0 && (
                <div className="pt-2 space-y-2.5 border-t border-gray-200 dark:border-gray-800">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      Anteprima ({selectedCount}/{parsedItems.length})
                    </span>
                  </div>

                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {parsedItems.map((item, idx) => (
                      <div
                        key={idx}
                        className={`p-2.5 rounded-xl border transition-opacity ${
                          item.selected
                            ? 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700'
                            : 'bg-gray-50/40 dark:bg-gray-800/30 border-gray-200/50 dark:border-gray-800 opacity-50'
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-2">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={(e) => updateParsedItem(idx, { selected: e.target.checked })}
                            className="w-4 h-4 accent-purple-600 rounded shrink-0"
                          />
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) => updateParsedItem(idx, { name: e.target.value })}
                            className="flex-1 min-w-0 px-2 py-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-bold text-gray-900 dark:text-white"
                          />
                        </div>

                        <div className="flex items-center gap-1.5 pl-6">
                          <input
                            type="number"
                            min="1"
                            value={item.quantity}
                            onChange={(e) =>
                              updateParsedItem(idx, { quantity: Math.max(1, Number(e.target.value) || 1) })
                            }
                            className="w-16 px-2 py-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-bold text-center text-gray-900 dark:text-white"
                          />
                          <select
                            value={item.unitType}
                            onChange={(e) => updateParsedItem(idx, { unitType: e.target.value })}
                            className="px-2 py-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-xs text-gray-700 dark:text-gray-200"
                          >
                            {Object.entries(UNIT_CONFIG).map(([key, conf]) => (
                              <option key={key} value={key}>
                                {conf.shortLabel}
                              </option>
                            ))}
                          </select>
                          <select
                            value={item.category}
                            onChange={(e) => updateParsedItem(idx, { category: e.target.value })}
                            className="flex-1 min-w-0 px-2 py-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-xs text-gray-700 dark:text-gray-200"
                          >
                            {categories.map((cat) => (
                              <option key={cat.id} value={cat.name}>
                                {cat.name}
                              </option>
                            ))}
                            {!categories.some((c) => c.name === 'Altro') && (
                              <option value="Altro">Altro</option>
                            )}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleConfirmImport}
                    disabled={selectedCount === 0}
                    className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-2xl text-sm transition-colors shadow-sm"
                  >
                    Aggiungi {selectedCount} {selectedCount === 1 ? 'articolo' : 'articoli'} alla lista
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setExportMode('whatsapp')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                    exportMode === 'whatsapp'
                      ? 'bg-purple-50 dark:bg-purple-950/50 border-purple-500 text-purple-700 dark:text-purple-300'
                      : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400'
                  }`}
                >
                  WhatsApp (per corsie)
                </button>
                <button
                  type="button"
                  onClick={() => setExportMode('compact')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                    exportMode === 'compact'
                      ? 'bg-purple-50 dark:bg-purple-950/50 border-purple-500 text-purple-700 dark:text-purple-300'
                      : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400'
                  }`}
                >
                  Checklist compatta
                </button>
              </div>

              <button
                type="button"
                onClick={handleGenerateExport}
                disabled={isExporting || !hasKey || activeItems.length === 0}
                className="w-full py-3 px-4 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-2xl text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                {isExporting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generazione in corso...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Genera lista ({activeItems.length} articoli)</span>
                  </>
                )}
              </button>

              {exportedText && (
                <div className="space-y-2.5 pt-1">
                  <textarea
                    rows={8}
                    value={exportedText}
                    onChange={(e) => setExportedText(e.target.value)}
                    className="w-full p-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-xs leading-relaxed text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleCopyExport}
                      className="flex-1 py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors"
                    >
                      {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      <span>{copied ? 'Copiata!' : 'Copia testo'}</span>
                    </button>

                    {typeof navigator !== 'undefined' && navigator.share && (
                      <button
                        type="button"
                        onClick={handleShareExport}
                        className="py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Share2 className="w-4 h-4" />
                        <span>Condividi</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useState, useRef, useEffect } from 'react';
import { AlertTriangle, Edit2, Trash2, FolderInput, ShoppingCart, Check } from 'lucide-react';
import UnitStepper from '../shared/UnitStepper';
import { updatePantryStock, deletePantryItem, addShoppingItem } from '../../db/database';

export default function PantryCard({ item, categoryColor, onEdit, onMove }) {
  const [touchStartX, setTouchStartX] = useState(null);
  const [swipingLeft, setSwipingLeft] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const feedbackTimeoutRef = useRef(null);

  useEffect(() => {
    return () => {
      if (feedbackTimeoutRef.current) {
        clearTimeout(feedbackTimeoutRef.current);
      }
    };
  }, []);

  const isLowStock = item.currentStock <= item.minThreshold;

  const handleStockChange = async (newVal) => {
    await updatePantryStock(item.id, newVal);
  };

  const handleDelete = async (e) => {
    e.stopPropagation();
    if (confirm(`Eliminare "${item.name}" dalla dispensa?`)) {
      await deletePantryItem(item.id);
    }
  };

  const handleQuickAddShopping = async (e) => {
    e.stopPropagation();
    await addShoppingItem({
      pantryItemId: item.id,
      name: item.name,
      category: item.category,
      unitType: item.unitType,
      quantity: 1,
      source: 'manual',
    });
    setAddedFeedback(true);
    if (feedbackTimeoutRef.current) {
      clearTimeout(feedbackTimeoutRef.current);
    }
    feedbackTimeoutRef.current = setTimeout(() => {
      setAddedFeedback(false);
    }, 1200);
  };

  // Touch gesture support for swipe-left decrement
  const handleTouchStart = (e) => {
    setTouchStartX(e.touches[0].clientX);
  };

  const handleTouchMove = (e) => {
    if (touchStartX === null) return;
    const currentX = e.touches[0].clientX;
    const diff = touchStartX - currentX;
    if (diff > 50) {
      setSwipingLeft(true);
    } else {
      setSwipingLeft(false);
    }
  };

  const handleTouchEnd = () => {
    if (touchStartX !== null && swipingLeft) {
      const nextVal = Math.max(0, item.currentStock - item.step);
      updatePantryStock(item.id, nextVal);
    }
    setTouchStartX(null);
    setSwipingLeft(false);
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={`relative flex flex-col justify-between bg-white dark:bg-gray-800 rounded-2xl p-3 border transition-all duration-200 shadow-xs hover:shadow-md ${
        isLowStock
          ? 'border-amber-400 dark:border-amber-500/60 bg-amber-50/30 dark:bg-amber-950/20'
          : 'border-gray-200 dark:border-gray-700'
      } ${swipingLeft ? '-translate-x-2 bg-red-50 dark:bg-red-950/20' : ''}`}
    >
      {/* Top row: Indicator color tag + action buttons */}
      <div className="flex items-center justify-between gap-1 mb-1.5">
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: categoryColor }}
          title={item.category}
        />

        <div className="flex items-center gap-0.5">
          {onMove && (
            <button
              type="button"
              onClick={() => onMove(item)}
              className="p-1.5 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              title="Sposta in un'altra cartella"
            >
              <FolderInput className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onEdit(item)}
            className="p-1.5 text-gray-400 hover:text-emerald-600 dark:hover:text-emerald-400 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            title="Modifica prodotto"
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="p-1.5 text-gray-400 hover:text-red-600 dark:hover:text-red-400 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            title="Elimina prodotto"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main product info */}
      <div className="mb-3">
        <h3 className="font-bold text-gray-900 dark:text-white text-sm line-clamp-2 leading-tight mb-1" title={item.name}>
          {item.name}
        </h3>

        {isLowStock && (
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-900/60 px-1.5 py-0.5 rounded-md border border-amber-300 dark:border-amber-700">
            <AlertTriangle className="w-2.5 h-2.5" /> Sotto soglia
          </span>
        )}
      </div>

      {/* Stepper +/- visibile e compatto + tasto rapido +1 Spesa */}
      <div className="pt-2 border-t border-gray-100 dark:border-gray-750 flex flex-col items-center gap-2">
        <UnitStepper
          value={item.currentStock}
          step={item.step}
          unitType={item.unitType}
          onChange={handleStockChange}
          compact={true}
        />

        <button
          type="button"
          onClick={handleQuickAddShopping}
          aria-label={`Aggiungi 1 ${item.name} alla lista della spesa`}
          title="Aggiungi 1 alla lista della spesa"
          className={`w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-xs font-bold transition-all active:scale-95 ${
            addedFeedback
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
          }`}
        >
          {addedFeedback ? (
            <>
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Aggiunto +1</span>
            </>
          ) : (
            <>
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>+1 Spesa</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

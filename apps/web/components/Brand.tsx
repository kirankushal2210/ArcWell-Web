"use client";

import { useEffect, useState } from "react";
import { BRAND_KEY, EMPTY_BRAND, brandIsSet, brandName, brandVars, parseBrand, type Brand } from "@/lib/brand";
import { BrandMark } from "./BrandMark";

const BRAND_EVENT = "arcwell:brand-saved";

/** The coach's saved brand from this browser, and a way to save a new one. Updates across tabs. */
export function useBrand(): [Brand, (b: Brand) => void, boolean] {
  const [brand, setBrand] = useState<Brand>(EMPTY_BRAND);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const read = (raw: string | null) => setBrand(parseBrand(raw) ?? EMPTY_BRAND);
    try {
      read(window.localStorage.getItem(BRAND_KEY));
    } catch {
      // Without storage the Arcwell brand stands.
    }
    setReady(true);
    const onStorage = (e: StorageEvent) => e.key === BRAND_KEY && read(e.newValue);
    // Storage events only reach other tabs; a save in this tab announces itself.
    const onSave = (e: Event) => setBrand((e as CustomEvent<Brand>).detail);
    window.addEventListener("storage", onStorage);
    window.addEventListener(BRAND_EVENT, onSave);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(BRAND_EVENT, onSave);
    };
  }, []);
  const save = (b: Brand) => {
    setBrand(b);
    try {
      window.localStorage.setItem(BRAND_KEY, JSON.stringify(b));
    } catch {
      // Too large or blocked: the brand holds on this page only.
    }
    window.dispatchEvent(new CustomEvent<Brand>(BRAND_EVENT, { detail: b }));
  };
  return [brand, save, ready];
}

/**
 * Applies the coach's colours to the whole workspace when white-label is on their plan
 * (Business, Elite). Otherwise, and until a brand is saved, the Arcwell colours stay.
 */
export function BrandStyle({ enabled }: { enabled: boolean }) {
  const [brand] = useBrand();
  useEffect(() => {
    if (!enabled || !brandIsSet(brand)) return;
    const root = document.documentElement;
    const vars = brandVars(brand);
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
    return () => {
      for (const k of Object.keys(vars)) root.style.removeProperty(k);
    };
  }, [enabled, brand]);
  return null;
}

/** The logo and name in a header: the coach's when white-label is on, otherwise Arcwell's. */
export function WorkspaceMark({ enabled, size = 24, nameClass = "text-md font-semibold" }: { enabled: boolean; size?: number; nameClass?: string }) {
  const [brand] = useBrand();
  const on = enabled && brandIsSet(brand);
  return (
    <span className="print-exact inline-flex items-center gap-2">
      {on && brand.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={brand.logo} alt="" width={size} height={size} className="shrink-0 rounded-md object-contain" style={{ width: size, height: size }} />
      ) : (
        <BrandMark size={size} />
      )}
      <span className={nameClass}>{on ? brandName(brand) : "Arcwell"}</span>
    </span>
  );
}

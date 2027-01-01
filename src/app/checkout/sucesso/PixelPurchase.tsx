"use client";

import { useEffect } from "react";
import { pixelPurchase } from "@/lib/pixel";

export default function PixelPurchase() {
  useEffect(() => pixelPurchase(new URLSearchParams(window.location.search)), []);

  return null;
}

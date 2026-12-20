import { useState } from "react";
import { product } from "../lib/product";

export function ProductLogo({ className }: { className: string }) {
  const [failed, setFailed] = useState(false);
  if (!product.logo || failed) return null;
  return <img src={product.logo} alt="" className={className} onError={() => setFailed(true)} />;
}

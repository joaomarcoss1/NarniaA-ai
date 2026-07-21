"use client";

import { useState } from "react";
import { LocationManager } from "./LocationManager";
import { StockTable } from "./StockTable";

export function StockWorkspace({ isAdmin = false }: { isAdmin?: boolean }) {
  const [revision, setRevision] = useState(0);
  return (
    <div className="space-y-6">
      <LocationManager onChanged={() => setRevision((value) => value + 1)} />
      <StockTable revision={revision} isAdmin={isAdmin} />
    </div>
  );
}
